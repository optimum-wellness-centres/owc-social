import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from meta_settings import number

root = Path(__file__).resolve().parents[2]
env = {}
for line in (root / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key, _, value = line.partition('=')
        env[key.strip()] = value.strip().strip('"\'')
base = 'https://graph.facebook.com/' + env.get('META_GRAPH_API_VERSION', 'v26.0')
token = env['OMMC_SYSTEM_USER_TOKEN']
cid = number("campaign_id")

def get(path, params):
    req = Request(base + '/' + path + '?' + urlencode(params), headers={'Authorization': 'Bearer ' + token})
    try:
        with urlopen(req, timeout=30) as f:
            return json.load(f)
    except HTTPError as e:
        return {'error': e.read().decode().replace(token, '[REDACTED]')[:1000]}

for label, path, params in [
    ('account', env['OMMC_AD_ACCOUNT_ID'], {'fields':'id,currency,timezone_name,account_status'}),
    ('campaign', cid, {'fields':'id,name,status,effective_status'}),
    ('ads', cid + '/ads', {'fields':'id,name,status,effective_status,ad_review_feedback', 'limit':100}),
    ('campaign_insights', cid + '/insights', {'fields':'impressions,reach,spend,clicks,inline_link_clicks,actions,action_values', 'date_preset':'maximum', 'level':'campaign', 'limit':100}),
    ('ad_insights', cid + '/insights', {'fields':'ad_id,ad_name,impressions,reach,spend,clicks,inline_link_clicks,actions,action_values', 'date_preset':'maximum', 'level':'ad', 'limit':100}),
]:
    data = get(path,params)
    if isinstance(data,dict):
        data.pop('paging',None)
    print(json.dumps({'kind':label,'result':data}),flush=True)
