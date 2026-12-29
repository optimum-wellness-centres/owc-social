import json
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from meta_settings import required, permit_write

permit_write()

root = Path(__file__).resolve().parents[2]
env = {}
for line in (root / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key, _, value = line.partition('=')
        env[key.strip()] = value.strip().strip('"\'')
account, token = env['OMMC_AD_ACCOUNT_ID'], env['OMMC_SYSTEM_USER_TOKEN']
version = env.get('META_GRAPH_API_VERSION', 'v26.0')
name = required("campaign_name")
payload = {'name': name, 'objective': 'OUTCOME_SALES', 'status': 'PAUSED', 'special_ad_categories': '[]', 'is_adset_budget_sharing_enabled': '0'}
url = f'https://graph.facebook.com/{version}/{account}/campaigns'
request = Request(url, data=urlencode(payload).encode(), headers={'Authorization': 'Bearer ' + token}, method='POST')
try:
    with urlopen(request, timeout=45) as response:
        result = json.load(response)
except HTTPError as error:
    print('Meta error:', error.read().decode()[:2000])
    raise SystemExit(1)
campaign_id = result['id']
out = Path(__file__).parent / 'campaign.json'
out.write_text(json.dumps({'id': campaign_id, 'requested': payload}, indent=2) + '\n')
request = Request(f'https://graph.facebook.com/{version}/{campaign_id}?' + urlencode({'fields': 'id,name,status,effective_status,objective,is_adset_budget_sharing_enabled'}), headers={'Authorization': 'Bearer ' + token})
with urlopen(request, timeout=30) as response:
    readback = json.load(response)
print(json.dumps(readback, indent=2))
