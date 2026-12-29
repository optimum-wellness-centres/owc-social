"""Check the staged campaign locally by default. --inspect reads live state.
--execute --source-reviewed schedules and activates the reviewed ads, with
the campaign last. --pause-campaign stops the campaign.
"""
import argparse
import json
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from meta_settings import number, budget_label, permit_write

parser = argparse.ArgumentParser()
action = parser.add_mutually_exclusive_group()
action.add_argument('--inspect', action='store_true')
action.add_argument('--execute', action='store_true')
action.add_argument('--pause-campaign', action='store_true')
parser.add_argument('--source-reviewed', action='store_true')
args = parser.parse_args()
if args.execute or args.pause_campaign:
    permit_write()

HERE = Path(__file__).resolve().parent
ROOT = Path(__file__).resolve().parents[2]
CAMPAIGN = number("campaign_id")
ACCOUNT = "act_" + number("expected_ad_account_id")
PIXEL = number("pixel_id")
REGION = number("region_id")
EXPECTED_KEYS = {'facebook_photo', 'facebook_video', 'instagram_photo', 'instagram_video'}
PREFIX = 'Optimum Relief Launch - '
AUDIT = HERE / 'activation-result.json'



plan = json.loads((HERE / 'tracking-plan.json').read_text())
old_opening = 'Tired of muscle and joint pain? Put Optimum Relief to work.'
new_opening = 'Tired of muscle and joint pain? Get temporary relief with Optimum Relief.'
if not plan['caption'].startswith(old_opening):
    raise RuntimeError('Unexpected approved baseline caption')
photo_caption = new_opening + plan['caption'][len(old_opening):]
photo_swap = json.loads((HERE / 'photo-caption-swap.json').read_text())
if photo_swap.get('state') != 'COMPLETE' or photo_swap.get('new_caption') != photo_caption:
    raise RuntimeError('The approved photo caption swap is not complete')
sets = json.loads((HERE / 'paused_adsets.json').read_text())['created']
journal = json.loads((HERE / 'created-paused-ads.json').read_text())
assets = json.loads((HERE / 'assets.json').read_text())
if journal.get('campaign_id') != CAMPAIGN or journal.get('status') != 'PAUSED_ONLY':
    raise RuntimeError('Unexpected campaign or journal status')
if len(sets) != 4 or len({x['id'] for x in sets}) != 4:
    raise RuntimeError('Expected four distinct ad sets')
expected_names = {f'Optimum Relief - {p.title()} - {s.title()} - ${budget_label()} - PROVISIONAL': f'{p}_{s}' for p in ('facebook', 'instagram') for s in ('photo', 'video')}
if {x['name'] for x in sets} != set(expected_names):
    raise RuntimeError('Unexpected ad set manifest')
if not args.execute and not args.inspect and not args.pause_campaign:
    print(json.dumps({'mode': 'DRY_RUN', 'campaign': CAMPAIGN, 'adsets': len(sets), 'journaled_ads': sorted(journal.get('ads', {})), 'budget_cad': len(sets) * int(number("adset_budget_cents")) / 100, 'duration_days': int(number("duration_days")), 'network': False}, indent=2))
    raise SystemExit(0)
if args.execute and not args.source_reviewed:
    raise RuntimeError('Operator must inspect the source video and photo previews before activation')
if args.execute and AUDIT.exists():
    raise RuntimeError('Activation result already exists; inspect Meta before retrying')

env = {}
for line in (ROOT / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        k, _, v = line.partition('=')
        env[k.strip()] = v.strip().strip('"\'')
if env.get('OMMC_AD_ACCOUNT_ID') != ACCOUNT:
    raise RuntimeError('Unexpected ad account')
token = env['OMMC_SYSTEM_USER_TOKEN']
base = f"https://graph.facebook.com/{env.get('META_GRAPH_API_VERSION', 'v26.0')}"

def call(path, params=None, post=False):
    encoded = urlencode(params or {})
    req = Request(f'{base}/{path}' + ('' if post or not encoded else '?' + encoded), data=encoded.encode() if post else None, headers={'Authorization': 'Bearer ' + token}, method='POST' if post else 'GET')
    try:
        with urlopen(req, timeout=45) as response:
            return json.load(response)
    except HTTPError as error:
        body = error.read().decode(errors='replace').replace(token, '[REDACTED]')
        raise RuntimeError(f'Meta HTTP {error.code}: {body[:1800]}') from None

def update(path, data):
    result = call(path, data, post=True)
    if result.get('success') is not True:
        raise RuntimeError(f'Meta did not confirm update to {path}')

if args.pause_campaign:
    update(CAMPAIGN, {'status': 'PAUSED'})
    check = call(CAMPAIGN, {'fields': 'id,status,effective_status'})
    if check.get('status') != 'PAUSED':
        raise RuntimeError('Campaign pause could not be verified')
    print(json.dumps({'campaign': CAMPAIGN, 'status': check.get('status'), 'effective_status': check.get('effective_status')}))
    raise SystemExit(0)

if set(journal.get('ads', {})) != EXPECTED_KEYS or set(journal.get('creatives', {})) != EXPECTED_KEYS:
    raise RuntimeError('All four ads and creative IDs must be journaled before launch')
if len(set(journal['ads'].values())) != 4 or len(set(journal['creatives'].values())) != 4:
    raise RuntimeError('Unexpected duplicate ad or creative ID')
camp = call(CAMPAIGN, {'fields': 'id,account_id,status,effective_status,objective,is_adset_budget_sharing_enabled'})
if camp.get('status') != 'PAUSED' or camp.get('objective') != 'OUTCOME_SALES' or str(camp.get('account_id')) != ACCOUNT.removeprefix('act_') or camp.get('is_adset_budget_sharing_enabled') not in (False, 0, None):
    raise RuntimeError('Campaign identity, status, objective or budget mode differs')

def all_items(edge, fields):
    result = call(edge, {'fields': fields, 'limit': 100})
    if result.get('paging', {}).get('next'):
        raise RuntimeError(f'Unexpected pagination in {edge}')
    return result.get('data', [])

remote_sets = {x['id']: x for x in all_items(CAMPAIGN + '/adsets', 'id,campaign_id,name,status,lifetime_budget,daily_budget,optimization_goal,billing_event,promoted_object,targeting,start_time,end_time')}
if set(remote_sets) != {x['id'] for x in sets}:
    raise RuntimeError('Remote ad sets do not exactly match manifest')
remote_ads = {x['id']: x for x in all_items(CAMPAIGN + '/ads', 'id,name,status,adset_id,campaign_id,creative{id}')}
if set(remote_ads) != set(journal['ads'].values()):
    raise RuntimeError('Remote ads do not exactly match journal')
for item in sets:
    key = expected_names[item['name']]
    got = remote_sets[item['id']]
    targeting = got.get('targeting', {})
    geo = targeting.get('geo_locations', {})
    if got.get('campaign_id') != CAMPAIGN or got.get('name') != item['name'] or got.get('status') != 'PAUSED':
        raise RuntimeError(f'Unexpected ad set identity or status: {key}')
    if str(got.get('lifetime_budget')) != number("adset_budget_cents") or got.get('daily_budget') not in (None, '0', 0):
        raise RuntimeError(f'Unexpected lifetime/daily budget: {key}')
    if got.get('optimization_goal') != 'OFFSITE_CONVERSIONS' or str(got.get('promoted_object', {}).get('pixel_id')) != PIXEL or got.get('promoted_object', {}).get('custom_event_type') != 'PURCHASE':
        raise RuntimeError(f'Unexpected optimization or pixel: {key}')
    if targeting.get('publisher_platforms') != [key.split('_')[0]] or {str(x.get('key')) for x in geo.get('regions', [])} != {REGION}:
        raise RuntimeError(f'Unexpected platform or location: {key}')
    if key == 'facebook_photo' and targeting.get('facebook_positions') != ['feed']:
        raise RuntimeError('Facebook photo must be limited to the feed placement')
    if key == 'instagram_photo' and targeting.get('instagram_positions') != ['stream']:
        raise RuntimeError('Instagram photo must be limited to the feed placement')
    if any(geo.get(k) for k in ('cities', 'zips', 'custom_locations', 'countries')):
        raise RuntimeError(f'Additional locations need review: {key}')
    aid = journal['ads'][key]
    ad = remote_ads[aid]
    if ad.get('name') != PREFIX + key or ad.get('status') != 'PAUSED' or ad.get('campaign_id') != CAMPAIGN or ad.get('adset_id') != item['id'] or ad.get('creative', {}).get('id') != journal['creatives'][key]:
        raise RuntimeError(f'Unexpected ad mapping or status: {key}')
    creative = call(journal['creatives'][key], {'fields': 'id,name,object_story_spec,degrees_of_freedom_spec'})
    if not re.fullmatch(re.escape(PREFIX + key) + r'(?: \d{4}-\d{2}-\d{2}-[0-9a-f]{32})?', creative.get('name', '')):
        raise RuntimeError(f'Unexpected creative name: {key}')
    story = creative.get('object_story_spec', {})
    body = story.get('link_data') or story.get('video_data') or {}
    features = creative.get('degrees_of_freedom_spec', {}).get('creative_features_spec', {})
    if str(story.get('page_id')) != env['OMMC_PAGE_ID'] or str(story.get('instagram_user_id')) != env['OMMC_INSTAGRAM_ACCOUNT_ID']:
        raise RuntimeError(f'Unexpected Facebook/Instagram identity: {key}')
    if key.endswith('_photo') and body.get('image_hash') != assets['image_hash']:
        raise RuntimeError(f'Unexpected photo asset: {key}')
    if key.endswith('_video') and str(body.get('video_id')) != str(assets['video_id']):
        raise RuntimeError(f'Unexpected video asset: {key}')
    url = body.get('link') or body.get('call_to_action', {}).get('value', {}).get('link')
    expected_caption = photo_caption if key.endswith('_photo') else plan['caption']
    if body.get('message') != expected_caption or url != plan['destinations'][key]:
        raise RuntimeError(f'Unexpected caption or tagged URL: {key}')
    if any(isinstance(v, dict) and v.get('enroll_status') == 'OPT_IN' for v in features.values()):
        raise RuntimeError(f'Unexpected creative opt-in: {key}')
    if any(features.get(k, {}).get('enroll_status') != 'OPT_OUT' for k in ('adapt_to_placement', 'description_automation', 'inline_comment', 'text_optimizations', 'show_destination_blurbs', 'product_extensions')):
        raise RuntimeError(f'Important creative opt-out not confirmed: {key}')

if args.inspect:
    print(json.dumps({'mode': 'READ_ONLY_OK', 'campaign_status': camp['status'], 'validated_adsets': len(remote_sets), 'validated_ads': len(remote_ads), 'budget_cad': len(sets) * int(number("adset_budget_cents")) / 100, 'pixel': PIXEL}, indent=2))
    raise SystemExit(0)

start = (datetime.now(timezone.utc) + timedelta(minutes=15)).replace(second=0, microsecond=0)
end = start + timedelta(days=int(number("duration_days")))
result = {'campaign': CAMPAIGN, 'start_utc': start.isoformat(), 'end_utc': end.isoformat(), 'state': 'STARTED', 'steps': []}
AUDIT.write_text(json.dumps(result, indent=2) + '\n')

def record(message):
    result['steps'].append(message)
    AUDIT.write_text(json.dumps(result, indent=2) + '\n')
    print(message, flush=True)

activation_attempted = False
try:
    for item in sets:
        update(item['id'], {'start_time': start.isoformat(), 'end_time': end.isoformat()})
        got = call(item['id'], {'fields': 'id,status,start_time,end_time,lifetime_budget'})
        if got.get('status') != 'PAUSED' or str(got.get('lifetime_budget')) != number("adset_budget_cents"):
            raise RuntimeError('Scheduled ad set not paused or budget changed')
        observed_start = datetime.fromisoformat(got['start_time']).astimezone(timezone.utc)
        observed_end = datetime.fromisoformat(got['end_time']).astimezone(timezone.utc)
        if observed_start != start or observed_end != end:
            raise RuntimeError('Meta schedule readback does not match requested seven-day window')
        record(f"Scheduled {item['id']}")
    for key in sorted(EXPECTED_KEYS):
        update(journal['ads'][key], {'status': 'ACTIVE'})
        back = call(journal['ads'][key], {'fields': 'id,status,effective_status'})
        if back.get('status') != 'ACTIVE':
            raise RuntimeError(f'Ad activation was not confirmed: {key}')
        record(f'Enabled ad {key}; effective status {back.get("effective_status")}')
    for item in sets:
        update(item['id'], {'status': 'ACTIVE'})
        back = call(item['id'], {'fields': 'id,status,effective_status,lifetime_budget'})
        if back.get('status') != 'ACTIVE' or str(back.get('lifetime_budget')) != number("adset_budget_cents"):
            raise RuntimeError('Ad set activation or budget was not confirmed')
        record(f"Enabled ad set {item['id']}; effective status {back.get('effective_status')}")
    # Nothing can deliver before the campaign itself is enabled.
    activation_attempted = True
    update(CAMPAIGN, {'status': 'ACTIVE'})
    back = call(CAMPAIGN, {'fields': 'id,status,effective_status'})
    if back.get('status') != 'ACTIVE':
        raise RuntimeError('Campaign activation was not confirmed')
    result['state'] = 'SUBMITTED'
    result['effective_status'] = back.get('effective_status')
    record(f"Campaign submitted; effective status {back.get('effective_status')}")
except Exception as exc:
    result['state'] = 'ERROR'
    result['error'] = str(exc)
    if activation_attempted:
        try:
            update(CAMPAIGN, {'status': 'PAUSED'})
            back = call(CAMPAIGN, {'fields': 'id,status,effective_status'})
            result['emergency_pause'] = back.get('status')
        except Exception as pause_exc:
            result['emergency_pause_error'] = str(pause_exc)
    AUDIT.write_text(json.dumps(result, indent=2) + '\n')
    raise
