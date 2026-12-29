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
account = env['OMMC_AD_ACCOUNT_ID']
token = env['OMMC_SYSTEM_USER_TOKEN']
version = env.get('META_GRAPH_API_VERSION', 'v26.0')
url = f'https://graph.facebook.com/{version}/{account}/campaigns?' + urlencode({'fields': 'id,name,status,effective_status,objective', 'limit': '100'})
while url:
    req = Request(url, headers={'Authorization': 'Bearer ' + token})
    with urlopen(req, timeout=30) as response:
        page = json.load(response)
    for item in page.get('data', []):
        if 'relief' in item.get('name', '').lower():
            print(json.dumps(item))
    url = page.get('paging', {}).get('next')
