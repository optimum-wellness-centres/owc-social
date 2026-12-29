import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from meta_settings import required

root = Path(__file__).resolve().parents[2]
env = {}
for line in (root / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key, _, value = line.partition('=')
        env[key.strip()] = value.strip().strip('"\'')
account = env['OMMC_AD_ACCOUNT_ID']
token = env['OMMC_SYSTEM_USER_TOKEN']
version = env.get('META_GRAPH_API_VERSION', 'v26.0')
params = {'fields':'account_id,spend,impressions,clicks,actions,action_values', 'level':'account', 'time_range':json.dumps({'since':required("report_since"),'until':required("report_until")}), 'limit':'100'}
url = f'https://graph.facebook.com/{version}/{account}/insights?' + urlencode(params)
while url:
    req = Request(url, headers={'Authorization':'Bearer '+token})
    try:
        with urlopen(req, timeout=30) as response: page=json.load(response)
    except HTTPError as exc:
        print('Meta error:', exc.code, exc.read().decode()[:1500])
        break
    print(json.dumps({'data':page.get('data',[])}))
    url = page.get('paging',{}).get('next')
