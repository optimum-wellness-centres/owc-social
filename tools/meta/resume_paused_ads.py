"""Resume PAUSED ad creation after billing is fixed; never activate.

By default prints a local plan and makes no network requests. `--execute-paused`
performs Meta API writes only after verifying the exact four creative objects,
campaign, ad sets, budgets, names and absence of unexpected ads. A live ad or
campaign is never changed by this script. Ads Manager placement previews and
the provisional seven-day dates still require separate review before launch.
"""
import argparse
import json
import re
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
sets = json.loads((here / 'paused_adsets.json').read_text())['created']
journal_path = here / 'created-paused-ads.json'
journal = json.loads(journal_path.read_text())
campaign = journal['campaign_id']
assert campaign == number("campaign_id") and journal['status'] == 'PAUSED_ONLY'
expected = {f'Optimum Relief - {p.title()} - {s.title()} - ${budget_label()} - PROVISIONAL': f'{p}_{s}' for p in ('facebook', 'instagram') for s in ('photo', 'video')}
assert len(sets) == 4 and {x['name'] for x in sets} == set(expected)
assert set(journal['creatives']) == set(expected.values())
prefix = 'Optimum Relief Launch - '

if not args.execute_paused:
    print(json.dumps({'status': 'DRY_RUN_NO_CHANGES', 'campaign': campaign, 'already_recorded_ads': journal['ads'], 'to_create': [expected[x['name']] for x in sets if expected[x['name']] not in journal['ads']]}, indent=2))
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

camp = call(campaign, {'fields': 'id,status,objective,is_adset_budget_sharing_enabled'})
if camp.get('status') != 'PAUSED' or camp.get('objective') != 'OUTCOME_SALES' or camp.get('is_adset_budget_sharing_enabled') not in (False, 0, None):
    raise RuntimeError('Campaign is not the expected paused Sales campaign')
data = call(campaign + '/adsets', {'fields': 'id,name,status,lifetime_budget,promoted_object,targeting', 'limit': '100'})
if data.get('paging', {}).get('next'):
    raise RuntimeError('Unexpected ad-set pagination')
remote = {x['id']: x for x in data.get('data', [])}
if set(remote) != {x['id'] for x in sets}:
    raise RuntimeError('Remote ad sets do not exactly match the local manifest')
for s in sets:
    got = remote[s['id']]
    key = expected[s['name']]
    if got.get('status') != 'PAUSED' or str(got.get('lifetime_budget')) != number("adset_budget_cents") or str(got.get('promoted_object', {}).get('pixel_id')) != number("pixel_id") or got.get('promoted_object', {}).get('custom_event_type') != 'PURCHASE':
        raise RuntimeError('Unexpected ad set budget, status or conversion target')
    if got.get('targeting', {}).get('publisher_platforms') != [key.split('_')[0]] or not any(str(r.get('key')) == number("region_id") for r in got.get('targeting', {}).get('geo_locations', {}).get('regions', [])):
        raise RuntimeError('Unexpected platform or region')

existing = call(campaign + '/ads', {'fields': 'id,name,status,adset_id,creative{id}', 'limit': '100'})
if existing.get('paging', {}).get('next'):
    raise RuntimeError('Unexpected ads pagination')
remote_ads = existing.get('data', [])
if len(remote_ads) != len(journal['ads']):
    raise RuntimeError('Remote ads differ from local journal; inspect before retry')
for key, aid in journal['ads'].items():
    matches = [a for a in remote_ads if a.get('id') == aid and a.get('name') == prefix + key and a.get('status') == 'PAUSED' and a.get('creative', {}).get('id') == journal['creatives'][key]]
    if len(matches) != 1:
        raise RuntimeError('Existing ad does not match journal; inspect before retry')

for key, cid in journal['creatives'].items():
    back = call(cid, {'fields': 'id,name,object_story_spec,degrees_of_freedom_spec,status'})
    # Meta appends a date and a hash to creative names after creation.
    name_pattern = re.escape(prefix + key) + r'(?: \d{4}-\d{2}-\d{2}-[0-9a-f]{32})?'
    if not re.fullmatch(name_pattern, back.get('name', '')):
        raise RuntimeError('Creative name does not match journal')
    data = back.get('degrees_of_freedom_spec', {}).get('creative_features_spec', {})
    if any(isinstance(v, dict) and v.get('enroll_status') == 'OPT_IN' for v in data.values()):
        raise RuntimeError(f'Creative {key} contains an opted-in enhancement')
    critical = ['adapt_to_placement', 'description_automation', 'inline_comment', 'text_optimizations', 'show_destination_blurbs', 'product_extensions']
    if any(data.get(k, {}).get('enroll_status') != 'OPT_OUT' for k in critical):
        raise RuntimeError(f'Critical opt-out readback missing for {key}')
    story = back.get('object_story_spec', {})
    if str(story.get('page_id')) != env['OMMC_PAGE_ID'] or str(story.get('instagram_user_id')) != env['OMMC_INSTAGRAM_ACCOUNT_ID']:
        raise RuntimeError(f'Page or Instagram identity mismatch for {key}')
    body = story.get('link_data') or story.get('video_data') or {}
    if key.endswith('_photo') and body.get('image_hash') != assets['image_hash']:
        raise RuntimeError(f'Image asset mismatch for {key}')
    if key.endswith('_video') and str(body.get('video_id')) != str(assets['video_id']):
        raise RuntimeError(f'Video asset mismatch for {key}')
    link = body.get('link') or body.get('call_to_action', {}).get('value', {}).get('link')
    if body.get('message') != plan['caption'] or link != plan['destinations'][key]:
        raise RuntimeError(f'Caption or tagged destination mismatch for {key}')

for s in sets:
    key = expected[s['name']]
    if key in journal['ads']:
        continue
    result = call(account + '/ads', {'name': prefix + key, 'adset_id': s['id'], 'creative': json.dumps({'creative_id': journal['creatives'][key]}), 'status': 'PAUSED'}, post=True)
    aid = result['id']
    journal['ads'][key] = aid
    journal_path.write_text(json.dumps(journal, indent=2) + '\n')
    back = call(aid, {'fields': 'id,name,status,effective_status,adset_id,creative{id}'})
    if back.get('status') != 'PAUSED' or back.get('adset_id') != s['id'] or back.get('creative', {}).get('id') != journal['creatives'][key]:
        raise RuntimeError('Unexpected ad readback; inspect immediately')
    print(f'Created PAUSED ad {key}: {aid}', flush=True)
print('All ads are PAUSED. Review previews, billing, the risk notice and schedule before activation.')
