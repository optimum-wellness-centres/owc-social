"""Stage four paused ad sets. Their dates are placeholders; never activate as-is."""
import json
from datetime import datetime, time, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo
from meta_settings import number, budget_label, permit_write

permit_write()

root = Path(__file__).resolve().parents[2]
here = Path(__file__).parent
env = {}
for line in (root / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key, _, value = line.partition('=')
        env[key.strip()] = value.strip().strip('"\'')
account = env['OMMC_AD_ACCOUNT_ID']
token = env['OMMC_SYSTEM_USER_TOKEN']
version = env.get('META_GRAPH_API_VERSION', 'v26.0')
campaign_id = json.loads((here / 'campaign.json').read_text())['id']
assert account == "act_" + number("expected_ad_account_id")
assert campaign_id == number("campaign_id")
base = f'https://graph.facebook.com/{version}'

def call(path, params=None, post=False):
    payload = urlencode(params or {})
    url = f'{base}/{path}' + ('' if post or not payload else '?' + payload)
    req = Request(url, data=payload.encode() if post else None, headers={'Authorization': 'Bearer ' + token}, method='POST' if post else 'GET')
    try:
        with urlopen(req, timeout=30) as response:
            return json.load(response)
    except HTTPError as error:
        body = error.read().decode(errors='replace').replace(token, '[REDACTED]')
        raise RuntimeError(f'Meta HTTP {error.code}: {body[:3000]}') from None

campaign = call(campaign_id, {'fields': 'id,name,status,objective,is_adset_budget_sharing_enabled'})
if campaign.get('status') != 'PAUSED' or campaign.get('objective') != 'OUTCOME_SALES':
    raise RuntimeError('Campaign is not a paused Sales campaign; stopping')
if campaign.get('is_adset_budget_sharing_enabled') not in (False, 0, None):
    raise RuntimeError('Campaign budget sharing is on; stopping')
existing_response = call(f'{campaign_id}/adsets', {'fields': 'id,name,status', 'limit': '100'})
if existing_response.get('paging', {}).get('next'):
    raise RuntimeError('Unexpected pagination: stopping to avoid duplicate ad sets')
existing = {item['name']: item for item in existing_response.get('data', [])}
names = [f'Optimum Relief - {platform.title()} - {style.title()} - ${budget_label()} - PROVISIONAL' for platform in ('facebook','instagram') for style in ('photo','video')]
if set(existing) - set(names):
    raise RuntimeError('Unexpected ad sets already exist; stopping for manual inspection')
zone = ZoneInfo('America/Edmonton')
tomorrow = datetime.now(timezone.utc).astimezone(zone).date() + timedelta(days=1)
start = datetime.combine(tomorrow, time(9, 0), zone)
end = start + timedelta(days=int(number("duration_days")))
if existing:
    print('Ad sets already exist; refusing to add or modify anything:', json.dumps(existing))
    raise SystemExit(2)
path = here / 'paused_adsets.json'
if path.exists():
    raise RuntimeError('A local ad-set journal already exists; inspect before retrying')
created = []
for platform in ('facebook', 'instagram'):
    for style in ('photo', 'video'):
        name = f'Optimum Relief - {platform.title()} - {style.title()} - ${budget_label()} - PROVISIONAL'
        targeting = {'geo_locations': {'regions': [{'key': number("region_id")}]}, 'publisher_platforms': [platform], 'age_min': int(number("age_min")), 'targeting_automation': {'advantage_audience': 0}}
        payload = {'name': name, 'campaign_id': campaign_id, 'status': 'PAUSED', 'lifetime_budget': number("adset_budget_cents"), 'start_time': start.isoformat(), 'end_time': end.isoformat(), 'billing_event': 'IMPRESSIONS', 'optimization_goal': 'OFFSITE_CONVERSIONS', 'bid_strategy': 'LOWEST_COST_WITHOUT_CAP', 'destination_type': 'WEBSITE', 'promoted_object': json.dumps({'pixel_id': number("pixel_id"), 'custom_event_type': 'PURCHASE'}), 'targeting': json.dumps(targeting)}
        result = call(f'{account}/adsets', payload, post=True)
        created.append({'id': result['id'], 'name': name})
        path.write_text(json.dumps({'provisional': True, 'created': created, 'start': start.isoformat(), 'end': end.isoformat()}, indent=2) + '\n')
        fields = 'id,name,status,effective_status,campaign_id,lifetime_budget,start_time,end_time,optimization_goal,billing_event,bid_strategy,promoted_object,targeting,destination_type'
        readback = call(result['id'], {'fields': fields})
        print(json.dumps(readback), flush=True)
        if readback.get('status') != 'PAUSED' or str(readback.get('lifetime_budget')) != number("adset_budget_cents"):
            raise RuntimeError('Unexpected readback; stopping immediately')
print('All ad sets are PAUSED. Their schedule is provisional and MUST be reset before activation.')
