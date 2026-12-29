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
version = env.get('META_GRAPH_API_VERSION', 'v26.0')
query = urlencode({'type': 'adgeolocation', 'location_types': '["region"]', 'q': 'Alberta', 'country_code': 'CA', 'limit': '20'})
req = Request(f'https://graph.facebook.com/{version}/search?{query}', headers={'Authorization': 'Bearer ' + env['OMMC_SYSTEM_USER_TOKEN']})
with urlopen(req, timeout=30) as response:
    print(json.dumps(json.load(response), indent=2))
