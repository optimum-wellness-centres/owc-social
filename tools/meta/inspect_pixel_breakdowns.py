import json
from collections import Counter
from datetime import datetime
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from urllib.error import HTTPError
from meta_settings import number, required

root=Path(__file__).resolve().parents[2]
env={}
for line in (root/'.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        k, _, v=line.partition('=');env[k.strip()]=v.strip().strip('"\'')
token=env['OMMC_SYSTEM_USER_TOKEN']
version=env.get('META_GRAPH_API_VERSION','v26.0')
base=f'https://graph.facebook.com/{version}/{number("pixel_id")}/stats'
for agg,source in [('event_processing_results',None),('event_source',None)]:
    params={'aggregation':agg,'start_time':required("report_start_time"),'end_time':required("report_end_time"),'limit':100}
    if source: params['event_source']=source
    url=base+'?'+urlencode(params)
    try:
        with urlopen(Request(url,headers={'Authorization':'Bearer '+token}),timeout=25) as response: data=json.load(response)
        print(json.dumps({'aggregation':agg,'source':source,'data':data.get('data',[])}))
    except HTTPError as e:
        data=json.load(e).get('error',{})
        print(json.dumps({'aggregation':agg,'source':source,'error_code':data.get('code'),'error':data.get('message')}))
