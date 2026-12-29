"""Replace the two paused photo ad creatives with the user-approved caption.

Default is dry-run; --execute makes narrowly scoped, journaled Meta API writes.
This script never activates ads, ad sets, or the campaign. If either ad swap
fails, it attempts to restore the original creatives and records the outcome.
"""
import argparse
import json
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from meta_settings import number, budget_label, permit_write

parser = argparse.ArgumentParser()
parser.add_argument('--execute', action='store_true')
args = parser.parse_args()
if args.execute:
    permit_write()

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
CAMPAIGN = number("campaign_id")
ACCOUNT = "act_" + number("expected_ad_account_id")
PIXEL = number("pixel_id")
PHOTO_KEYS = ('facebook_photo', 'instagram_photo')
ORIGINAL_OPENING = 'Tired of muscle and joint pain? Put Optimum Relief to work.'
NEW_OPENING = 'Tired of muscle and joint pain? Get temporary relief with Optimum Relief.'
plan = json.loads((HERE / 'tracking-plan.json').read_text())
assets = json.loads((HERE / 'assets.json').read_text())
sets = json.loads((HERE / 'paused_adsets.json').read_text())['created']
journal_path = HERE / 'created-paused-ads.json'
journal = json.loads(journal_path.read_text())
swap_path = HERE / 'photo-caption-swap.json'
old_caption = plan['caption']
assert old_caption.startswith(ORIGINAL_OPENING)
new_caption = NEW_OPENING + old_caption[len(ORIGINAL_OPENING):]


if not args.execute:
    print(json.dumps({'mode': 'DRY_RUN', 'photo_caption': new_caption, 'ads': {k: journal['ads'][k] for k in PHOTO_KEYS}, 'network': False}, indent=2))
    raise SystemExit(0)
if swap_path.exists():
    raise RuntimeError('Prior swap journal exists; inspect Meta and the journal before retrying')
if journal.get('campaign_id') != CAMPAIGN or journal.get('status') != 'PAUSED_ONLY':
    raise RuntimeError('Unexpected campaign journal')

env = {}
for line in (ROOT / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        k, _, v = line.partition('=')
        env[k.strip()] = v.strip().strip('"\'')
if env.get('OMMC_AD_ACCOUNT_ID') != ACCOUNT:
    raise RuntimeError('Unexpected account')
token = env['OMMC_SYSTEM_USER_TOKEN']
base = f"https://graph.facebook.com/{env.get('META_GRAPH_API_VERSION', 'v26.0')}"

def call(path, params=None, post=False):
    encoded = urlencode(params or {})
    request = Request(f'{base}/{path}' + ('' if post or not encoded else '?' + encoded), data=encoded.encode() if post else None, headers={'Authorization': 'Bearer ' + token}, method='POST' if post else 'GET')
    try:
        with urlopen(request, timeout=45) as response:
            return json.load(response)
    except HTTPError as error:
        body = error.read().decode(errors='replace').replace(token, '[REDACTED]')
        raise RuntimeError(f'Meta HTTP {error.code}: {body[:1800]}') from None

def save():
    swap_path.write_text(json.dumps(swap, indent=2) + '\n')

def validate_creative(key, cid, caption):
    data = call(cid, {'fields': 'id,name,object_story_spec,degrees_of_freedom_spec'})
    story = data.get('object_story_spec', {})
    body = story.get('link_data', {})
    features = data.get('degrees_of_freedom_spec', {}).get('creative_features_spec', {})
    if str(story.get('page_id')) != env['OMMC_PAGE_ID'] or str(story.get('instagram_user_id')) != env['OMMC_INSTAGRAM_ACCOUNT_ID']:
        raise RuntimeError(f'{key}: wrong identity')
    if body.get('image_hash') != assets['image_hash'] or body.get('message') != caption or body.get('link') != plan['destinations'][key]:
        raise RuntimeError(f'{key}: incorrect image, caption, or URL')
    if any(isinstance(v, dict) and v.get('enroll_status') == 'OPT_IN' for v in features.values()):
        raise RuntimeError(f'{key}: feature opted in')
    for feature in ('adapt_to_placement', 'description_automation', 'inline_comment', 'text_optimizations', 'show_destination_blurbs', 'product_extensions'):
        if features.get(feature, {}).get('enroll_status') != 'OPT_OUT':
            raise RuntimeError(f'{key}: critical feature not opted out: {feature}')
    return data

camp = call(CAMPAIGN, {'fields': 'id,status,objective'})
if camp.get('status') != 'PAUSED' or camp.get('objective') != 'OUTCOME_SALES':
    raise RuntimeError('Campaign is not paused Sales')
set_map = {}
for item in sets:
    for key in PHOTO_KEYS:
        platform = key.split('_')[0]
        if item['name'] == f'Optimum Relief - {platform.title()} - Photo - ${budget_label()} - PROVISIONAL':
            set_map[key] = item['id']
if set(set_map) != set(PHOTO_KEYS):
    raise RuntimeError('Photo ad set mapping incomplete')
for key in PHOTO_KEYS:
    group = call(set_map[key], {'fields': 'id,campaign_id,status,lifetime_budget,promoted_object,targeting'})
    target = group.get('targeting', {})
    platform = key.split('_')[0]
    positions = target.get('facebook_positions' if platform == 'facebook' else 'instagram_positions')
    if group.get('status') != 'PAUSED' or group.get('campaign_id') != CAMPAIGN or str(group.get('lifetime_budget')) != number("adset_budget_cents") or str(group.get('promoted_object', {}).get('pixel_id')) != PIXEL or group.get('promoted_object', {}).get('custom_event_type') != 'PURCHASE':
        raise RuntimeError(f'{key}: ad set settings differ')
    if target.get('publisher_platforms') != [platform] or positions != (['feed'] if platform == 'facebook' else ['stream']) or not any(str(x.get('key')) == number("region_id") for x in target.get('geo_locations', {}).get('regions', [])):
        raise RuntimeError(f'{key}: placement or location differs')
    ad = call(journal['ads'][key], {'fields': 'id,campaign_id,status,adset_id,creative{id}'})
    if ad.get('status') != 'PAUSED' or ad.get('campaign_id') != CAMPAIGN or ad.get('adset_id') != set_map[key] or ad.get('creative', {}).get('id') != journal['creatives'][key]:
        raise RuntimeError(f'{key}: ad is not the expected paused original')
    validate_creative(key, journal['creatives'][key], old_caption)

features_list = ['adapt_to_placement','add_text_overlay','creative_stickers','description_automation','image_animation','image_background_gen','image_templates','image_touchups','inline_comment','media_type_automation','multi_photo_to_video','music_generation','product_extensions','replace_media_text','reveal_details_over_time','show_destination_blurbs','show_summary','site_extensions','text_extraction_for_headline','text_extraction_for_tap_target','text_optimizations','text_overlay_translation','text_translation','translate_voiceover','video_highlights','video_to_image']
features = {name: {'enroll_status': 'OPT_OUT'} for name in features_list}
swap = {'campaign': CAMPAIGN, 'state': 'CREATING', 'old_creatives': {k: journal['creatives'][k] for k in PHOTO_KEYS}, 'new_creatives': {}, 'swapped': [], 'new_caption': new_caption}
save()
for key in PHOTO_KEYS:
    link = plan['destinations'][key]
    story = {'page_id': env['OMMC_PAGE_ID'], 'instagram_user_id': env['OMMC_INSTAGRAM_ACCOUNT_ID'], 'link_data': {'image_hash': assets['image_hash'], 'link': link, 'message': new_caption, 'name': 'Optimum Relief Cream', 'description': 'Temporary relief of muscle and joint aches.', 'call_to_action': {'type': 'SHOP_NOW', 'value': {'link': link}}}}
    made = call(ACCOUNT + '/adcreatives', {'name': 'Optimum Relief Launch - ' + key, 'object_story_spec': json.dumps(story), 'degrees_of_freedom_spec': json.dumps({'creative_features_spec': features})}, post=True)
    swap['new_creatives'][key] = made['id']
    save()
    validate_creative(key, made['id'], new_caption)
    print(f'Created and validated replacement {key}', flush=True)

swap['state'] = 'SWAPPING'
save()
try:
    for key in PHOTO_KEYS:
        response = call(journal['ads'][key], {'creative': json.dumps({'creative_id': swap['new_creatives'][key]})}, post=True)
        if response.get('success') is not True:
            raise RuntimeError(f'{key}: swap not confirmed')
        swap['swapped'].append(key)
        save()
        back = call(journal['ads'][key], {'fields': 'id,status,adset_id,creative{id}'})
        if back.get('status') != 'PAUSED' or back.get('adset_id') != set_map[key] or back.get('creative', {}).get('id') != swap['new_creatives'][key]:
            raise RuntimeError(f'{key}: swap readback failed')
        print(f'Updated paused ad {key}', flush=True)
except Exception as error:
    swap['state'] = 'ROLLING_BACK'
    swap['error'] = str(error)
    save()
    for key in reversed(swap['swapped']):
        try:
            response = call(journal['ads'][key], {'creative': json.dumps({'creative_id': swap['old_creatives'][key]})}, post=True)
            back = call(journal['ads'][key], {'fields': 'id,status,creative{id}'})
            if response.get('success') is not True or back.get('status') != 'PAUSED' or back.get('creative', {}).get('id') != swap['old_creatives'][key]:
                raise RuntimeError('Rollback not confirmed')
            swap.setdefault('rolled_back', []).append(key)
            save()
        except Exception as rollback_error:
            swap.setdefault('rollback_errors', {})[key] = str(rollback_error)
            save()
    raise

for key in PHOTO_KEYS:
    journal['creatives'][key] = swap['new_creatives'][key]
journal_path.write_text(json.dumps(journal, indent=2) + '\n')
swap['state'] = 'COMPLETE'
save()
print('Both photo ads updated and paused; original photo and video ads unchanged.')
