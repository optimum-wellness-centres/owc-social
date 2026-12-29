"""Build and verify four PAUSED Meta ads. Nothing here can activate a campaign.

Default execution only prints a plan. --execute-paused performs real API writes;
run it only after the OMMC Marketing app is live and the user-authorized account
and assets are confirmed. This script never changes the provisional schedule.
"""
import argparse
import json
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from meta_settings import number, budget_label, permit_write

parser = argparse.ArgumentParser()
parser.add_argument('--execute-paused', action='store_true')
args = parser.parse_args()
if args.execute_paused:
    permit_write()

here = Path(__file__).parent
root = Path(__file__).resolve().parents[2]
plan = json.loads((here / 'tracking-plan.json').read_text())
assets = json.loads((here / 'assets.json').read_text())
campaign = json.loads((here / 'campaign.json').read_text())['id']
sets = json.loads((here / 'paused_adsets.json').read_text())['created']
assert campaign == number("campaign_id")

# Explicitly disable published Meta feature flags that can rewrite text, alter
# media, add catalog-derived material, or introduce other content. Meta may add
# more default-on fields; read-back and placement previews are still mandatory.
# Do not include the old deprecated standard_enhancements bundle.
feature_names = [
    'adapt_to_placement', 'add_text_overlay', 'creative_stickers',
    'description_automation', 'image_animation', 'image_background_gen',
    'image_templates', 'image_touchups', 'inline_comment',
    'media_type_automation', 'multi_photo_to_video', 'music_generation',
    'product_extensions', 'replace_media_text', 'reveal_details_over_time',
    'show_destination_blurbs', 'show_summary', 'site_extensions',
    'text_extraction_for_headline', 'text_extraction_for_tap_target',
    'text_optimizations', 'text_overlay_translation', 'text_translation',
    'translate_voiceover', 'video_highlights', 'video_to_image',
]
features = {k: {'enroll_status': 'OPT_OUT'} for k in feature_names}
keys = ['facebook_photo', 'facebook_video', 'instagram_photo', 'instagram_video']
assert len(sets) == len(keys) == 4
expected = {f'Optimum Relief - {platform.title()} - {style.title()} - ${budget_label()} - PROVISIONAL': f'{platform}_{style}' for platform in ('facebook', 'instagram') for style in ('photo', 'video')}
assert {s['name'] for s in sets} == set(expected)
caption = plan['caption']
assert '\n\n' in caption and 'temporarily' in caption and 'Amazon.ca' in caption
for key in keys:
    assert plan['destinations'][key].startswith(plan['product_url'] + '?utm_source=')


if not args.execute_paused:
    print(json.dumps({'campaign': campaign, 'ad_sets': [{**s, 'key': expected[s['name']], 'destination': plan['destinations'][expected[s['name']]]} for s in sets], 'caption': caption, 'opt_out_features': feature_names, 'status': 'DRY_RUN_NO_NETWORK_OR_CHANGES', 'activation': 'NOT IMPLEMENTED'}, indent=2))
    raise SystemExit(0)

env = {}
for line in (root / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        k, _, v = line.partition('=')
        env[k.strip()] = v.strip().strip('"\'')
account, token = env['OMMC_AD_ACCOUNT_ID'], env['OMMC_SYSTEM_USER_TOKEN']
assert account == "act_" + number("expected_ad_account_id")
base = f"https://graph.facebook.com/{env.get('META_GRAPH_API_VERSION', 'v26.0')}"

def call(path, params=None, post=False):
    qs = urlencode(params or {})
    req = Request(f'{base}/{path}' + ('' if post or not qs else '?' + qs), data=qs.encode() if post else None, headers={'Authorization': 'Bearer ' + token}, method='POST' if post else 'GET')
    try:
        with urlopen(req, timeout=45) as response:
            return json.load(response)
    except HTTPError as error:
        body = error.read().decode(errors='replace').replace(token, '[REDACTED]')
        raise RuntimeError(f'Meta HTTP {error.code}: {body[:2000]}') from None

current = call(campaign, {'fields': 'id,status,objective,is_adset_budget_sharing_enabled'})
if current.get('status') != 'PAUSED' or current.get('objective') != 'OUTCOME_SALES' or current.get('is_adset_budget_sharing_enabled') not in (False, 0, None):
    raise RuntimeError('Campaign is not the expected paused Sales campaign')
adsets = call(campaign + '/adsets', {'fields': 'id,name,status,lifetime_budget,promoted_object,targeting', 'limit': '100'})
if adsets.get('paging', {}).get('next'):
    raise RuntimeError('Unexpected ad set pagination')
remote = {x['id']: x for x in adsets.get('data', [])}
if set(remote) != {x['id'] for x in sets}:
    raise RuntimeError('Remote ad sets do not exactly match the local manifest')
for s in sets:
    got = remote[s['id']]
    if got['status'] != 'PAUSED' or str(got.get('lifetime_budget')) != number("adset_budget_cents") or got.get('promoted_object', {}).get('pixel_id') != number("pixel_id") or got.get('promoted_object', {}).get('custom_event_type') != 'PURCHASE':
        raise RuntimeError('Unexpected ad set budget, status or conversion target')
    platform = expected[s['name']].split('_')[0]
    if got.get('targeting', {}).get('publisher_platforms') != [platform] or not any(str(x.get('key')) == number("region_id") for x in got.get('targeting', {}).get('geo_locations', {}).get('regions', [])):
        raise RuntimeError('Unexpected platform or Alberta targeting')

# A prior UI-only ad draft might not appear in this endpoint. The operator must
# inspect and reconcile the Ads Manager draft before invoking this script.
ad_list = call(campaign + '/ads', {'fields': 'id,name,status,adset_id', 'limit': '100'})
if ad_list.get('paging', {}).get('next') or ad_list.get('data'):
    raise RuntimeError('Existing ads or pagination detected; stop and inspect before creating anything')
journal_path = here / 'created-paused-ads.json'
if journal_path.exists():
    raise RuntimeError('A previous write journal exists; inspect remote objects before retry')
existing_creatives = call(account + '/adcreatives', {'fields': 'id,name', 'limit': '100'})
if existing_creatives.get('paging', {}).get('next'):
    raise RuntimeError('Creative pagination prevents a reliable duplicate check')
prefix = 'Optimum Relief Launch - '
if any(x.get('name', '').startswith(prefix) for x in existing_creatives.get('data', [])):
    raise RuntimeError('Matching named creatives exist; inspect before retry')

journal = {'campaign_id': campaign, 'status': 'PAUSED_ONLY', 'creatives': {}, 'ads': {}}
def save():
    journal_path.write_text(json.dumps(journal, indent=2) + '\n')
save()

for s in sets:
    key = expected[s['name']]
    link = plan['destinations'][key]
    cta = {'type': 'SHOP_NOW', 'value': {'link': link}}
    story = {'page_id': env['OMMC_PAGE_ID'], 'instagram_user_id': env['OMMC_INSTAGRAM_ACCOUNT_ID']}
    if key.endswith('_photo'):
        story['link_data'] = {'image_hash': assets['image_hash'], 'link': link, 'message': caption, 'name': 'Optimum Relief Cream', 'description': 'Temporary relief of muscle and joint aches.', 'call_to_action': cta}
    else:
        story['video_data'] = {'video_id': assets['video_id'], 'image_hash': assets['image_hash'], 'message': caption, 'title': 'Optimum Relief Cream', 'link_description': 'Temporary relief of muscle and joint aches.', 'call_to_action': cta}
    payload = {'name': prefix + key, 'object_story_spec': json.dumps(story), 'degrees_of_freedom_spec': json.dumps({'creative_features_spec': features})}
    result = call(account + '/adcreatives', payload, post=True)
    cid = result['id']
    journal['creatives'][key] = cid
    save()
    back = call(cid, {'fields': 'id,name,object_story_spec,degrees_of_freedom_spec,status'})
    actual_features = back.get('degrees_of_freedom_spec', {}).get('creative_features_spec', {})
    bad = {k: v for k, v in actual_features.items() if isinstance(v, dict) and v.get('enroll_status') == 'OPT_IN'}
    critical = ['adapt_to_placement', 'description_automation', 'inline_comment', 'text_optimizations', 'show_destination_blurbs', 'product_extensions']
    missing = [k for k in critical if actual_features.get(k, {}).get('enroll_status') != 'OPT_OUT']
    if bad or missing:
        raise RuntimeError(f'Creative {key} has enabled or unverified features; inspect before continuing: {bad}, unverified: {missing}')
    returned_story = back.get('object_story_spec', {})
    body = returned_story.get('link_data') or returned_story.get('video_data') or {}
    if body.get('message') != caption:
        raise RuntimeError(f'Creative {key} caption readback mismatch; stopped before ads')
    actual_link = body.get('link') or body.get('call_to_action', {}).get('value', {}).get('link')
    if actual_link != link:
        raise RuntimeError(f'Creative {key} destination/tag readback mismatch; stopped before ads')
    print(f'Created paused-use creative {key}: {cid}; no ads created yet', flush=True)

for s in sets:
    key = expected[s['name']]
    result = call(account + '/ads', {'name': prefix + key, 'adset_id': s['id'], 'creative': json.dumps({'creative_id': journal['creatives'][key]}), 'status': 'PAUSED'}, post=True)
    aid = result['id']
    journal['ads'][key] = aid
    save()
    back = call(aid, {'fields': 'id,name,status,effective_status,adset_id,creative{id,object_story_spec,degrees_of_freedom_spec}'})
    if back.get('status') != 'PAUSED' or back.get('adset_id') != s['id']:
        raise RuntimeError(f'Unexpected status on {key}; verify immediately')
    print(f'Created PAUSED ad {key}: {aid}', flush=True)

print('All four ads are PAUSED. Manually verify destinations, preview every placement, safety text, all automation defaults, billing, and reset seven-day dates before any activation.')
