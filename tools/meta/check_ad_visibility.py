import json
from pathlib import Path
from urllib.request import Request, urlopen
from urllib.parse import urlencode
from urllib.error import HTTPError

root = Path(__file__).resolve().parents[2]
env = {}
for line in (root / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key, _, value = line.partition('=')
        env[key.strip()] = value.strip().strip('"\'')
token = env['OMMC_SYSTEM_USER_TOKEN']
version = env.get('META_GRAPH_API_VERSION', 'v26.0')
base = f'https://graph.facebook.com/{version}'
data = json.loads((Path(__file__).parent / 'created-paused-ads.json').read_text())

def get(path, **params):
    req = Request(f'{base}/{path}?{urlencode(params)}', headers={'Authorization': f'Bearer {token}'})
    try:
        with urlopen(req, timeout=30) as response:
            return json.load(response)
    except HTTPError as exc:
        result = json.loads(exc.read())
        return {'error': {k: result.get('error', {}).get(k) for k in ('code', 'error_subcode', 'message')}}

stories = []
ig_ids = set()
for name, adid in data['ads'].items():
    result = get(adid, fields='id,name,status,effective_status,creative{id,effective_object_story_id,object_story_id,effective_instagram_media_id,instagram_permalink_url,object_story_spec}')
    c = result.get('creative', {})
    spec = c.get('object_story_spec', {})
    body = spec.get('link_data') or spec.get('video_data') or {}
    if c.get('effective_object_story_id'):
        stories.append((name, c['effective_object_story_id']))
    if c.get('effective_instagram_media_id'):
        ig_ids.add(c['effective_instagram_media_id'])
    print(json.dumps({'name':name, 'ad_id':adid, 'status':result.get('status'), 'effective_status':result.get('effective_status'), 'effective_story_id':c.get('effective_object_story_id'), 'story_id':c.get('object_story_id'), 'ig_media_id':c.get('effective_instagram_media_id'), 'ig_permalink_available':bool(c.get('instagram_permalink_url')), 'spec_type':'link_data' if spec.get('link_data') else 'video_data' if spec.get('video_data') else 'other', 'text_matches_relief': 'Optimum Relief' in body.get('message',''), 'error':result.get('error')}), flush=True)
page = env['OMMC_PAGE_ID']
ig = env['OMMC_INSTAGRAM_ACCOUNT_ID']
for label, path, fields in [('page_published',page+'/published_posts','id,created_time,message,is_published'),('instagram_media',ig+'/media','id,timestamp,caption,media_type')]:
    result = get(path, fields=fields, limit=40)
    posts = result.get('data', [])
    matching = [{k:p.get(k) for k in ('id','created_time','timestamp','is_published','media_type') if k in p} for p in posts if 'Tired of muscle and joint pain?' in (p.get('message') or p.get('caption') or '')]
    print(json.dumps({'check':label,'checked_count':len(posts),'matching_ads':matching,'matching_ig_media_ids':sum(p.get('id') in ig_ids for p in posts) if label == 'instagram_media' else None,'error':result.get('error')}), flush=True)

page_data = get(page, fields='id,access_token')
page_token = page_data.get('access_token')
if not page_token:
    print(json.dumps({'check':'page_token','available':False,'error':page_data.get('error')}))
else:
    token = page_token
    result = get(page+'/published_posts', fields='id,created_time,message,is_published', limit=60)
    posts = result.get('data', [])
    matching = [{'id':p.get('id'),'is_published':p.get('is_published')} for p in posts if 'Tired of muscle and joint pain?' in (p.get('message') or '')]
    print(json.dumps({'check':'page_published_with_page_token','checked_count':len(posts),'matching_ads':matching,'error':result.get('error')}))
    for name, sid in stories:
        p = get(sid, fields='id,is_published,permalink_url')
        print(json.dumps({'check':'story_visibility','name':name,'is_published':p.get('is_published'),'permalink_available':bool(p.get('permalink_url')),'error':p.get('error')}))
