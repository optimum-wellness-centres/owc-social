"""Read and verify the four unpublished creative objects; no writes to Meta."""
import json
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

here=Path(__file__).parent
env={}
for line in (Path(__file__).resolve().parents[2]/'.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        k,_,v=line.partition('=');env[k.strip()]=v.strip().strip('"\'')
token=env['OMMC_SYSTEM_USER_TOKEN']
base='https://graph.facebook.com/'+env.get('META_GRAPH_API_VERSION','v26.0')
ids=json.loads((here/'created-paused-ads.json').read_text())['creatives']
plan=json.loads((here/'tracking-plan.json').read_text())
def fetch(path,params):
    req=Request(base+'/'+path+'?'+urlencode(params),headers={'Authorization':'Bearer '+token})
    try:
        with urlopen(req,timeout=30) as r:return json.load(r)
    except HTTPError as e:
        raw=e.read().decode(errors='replace').replace(token,'[REDACTED]')
        return {'error':raw[:600]}
for key,cid in ids.items():
    raw=fetch(cid,{'fields':'id,name,status,object_story_spec,degrees_of_freedom_spec,asset_feed_spec'})
    if 'error' in raw:
        print(json.dumps({'key':key,'error':raw['error']}));continue
    story=raw.get('object_story_spec',{})
    body=story.get('link_data') or story.get('video_data') or {}
    link=body.get('link') or body.get('call_to_action',{}).get('value',{}).get('link')
    feature=raw.get('degrees_of_freedom_spec',{}).get('creative_features_spec',{})
    enabled=[k for k,v in feature.items() if isinstance(v,dict) and v.get('enroll_status')=='OPT_IN']
    optout=[k for k,v in feature.items() if isinstance(v,dict) and v.get('enroll_status')=='OPT_OUT']
    print(json.dumps({'key':key,'id':cid,'status':raw.get('status'),'caption_matches':body.get('message')==plan['caption'],'tagged_link_matches':link==plan['destinations'][key],'page_identity_matches':str(story.get('page_id'))==env['OMMC_PAGE_ID'],'instagram_identity_matches':str(story.get('instagram_user_id'))==env['OMMC_INSTAGRAM_ACCOUNT_ID'],'opt_in':enabled,'opt_out_count':len(optout),'opt_out':sorted(optout),'asset_feed_spec_present':bool(raw.get('asset_feed_spec'))}),flush=True)
    formats=['MOBILE_FEED_STANDARD','FACEBOOK_STORY_MOBILE'] if key.startswith('facebook') else ['INSTAGRAM_STANDARD','INSTAGRAM_STORY']
    for fmt in formats:
        preview=fetch(cid+'/previews',{'ad_format':fmt})
        bodies=[x.get('body') for x in preview.get('data',[]) if x.get('body')]
        if bodies:
            output=here/f'preview-{key}-{fmt.lower()}.html'
            output.write_text(bodies[0]);output.chmod(0o600)
            print(json.dumps({'key':key,'format':fmt,'preview_file':str(output),'bytes':len(bodies[0])}),flush=True)
        else:
            print(json.dumps({'key':key,'format':fmt,'preview_error':preview.get('error','No preview returned')}),flush=True)
