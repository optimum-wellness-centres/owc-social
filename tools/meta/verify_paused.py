import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

root = Path(__file__).resolve().parents[2]
env = {}
for line in (root / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key, _, value = line.partition('=')
        env[key.strip()] = value.strip().strip('"\'')
token = env['OMMC_SYSTEM_USER_TOKEN']
version = env.get('META_GRAPH_API_VERSION', 'v26.0')
campaign = json.loads((Path(__file__).parent / 'campaign.json').read_text())['id']

def fetch(path, fields):
    next_url = f'https://graph.facebook.com/{version}/{path}?' + urlencode({'fields': fields, 'limit': '100'})
    all_data = []
    while next_url:
        with urlopen(Request(next_url, headers={'Authorization': 'Bearer ' + token}), timeout=30) as response:
            data = json.load(response)
        if 'data' not in data:
            return data
        all_data.extend(data['data'])
        next_url = data.get('paging', {}).get('next')
    return all_data

print(json.dumps({'campaign': fetch(campaign, 'id,name,status,effective_status,objective'), 'adsets': fetch(campaign + '/adsets', 'id,name,status,effective_status,start_time,end_time,lifetime_budget,promoted_object,targeting'), 'ads': fetch(campaign + '/ads', 'id,name,status,effective_status,adset_id,creative')}, indent=2))
