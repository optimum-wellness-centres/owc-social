"""Create two unattached placement-specific photo creatives. Never creates or activates ads."""
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request,urlopen
from urllib.error import HTTPError
from meta_settings import number, permit_write

permit_write()

here=Path(__file__).parent
env={}
for line in (Path(__file__).resolve().parents[2]/'.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        k,_,v=line.partition('=');env[k.strip()]=v.strip().strip('"\'')
account=env['OMMC_AD_ACCOUNT_ID'];token=env['OMMC_SYSTEM_USER_TOKEN'];version=env.get('META_GRAPH_API_VERSION','v26.0')
assert account=="act_" + number("expected_ad_account_id")
base=f'https://graph.facebook.com/{version}'
def call(path,params=None,post=False):
    encoded=urlencode(params or {})
    req=Request(f'{base}/{path}'+('' if post or not encoded else '?'+encoded),data=encoded.encode() if post else None,headers={'Authorization':'Bearer '+token},method='POST' if post else 'GET')
    try:
        with urlopen(req,timeout=45) as r:return json.load(r)
    except HTTPError as e:
        raise RuntimeError(f'Meta HTTP {e.code}: '+e.read().decode(errors='replace').replace(token,'[REDACTED]')[:2500]) from None

plan=json.loads((here/'tracking-plan.json').read_text())
original=json.loads((here/'assets.json').read_text())['image_hash']
story=json.loads((here/'story-asset.json').read_text())['story_image_hash']
ids=json.loads((here/'created-paused-ads.json').read_text())['creatives']
assert original!=story and plan['caption'].startswith('Tired of muscle and joint pain?')
feature_names=['adapt_to_placement','add_text_overlay','creative_stickers','description_automation','image_animation','image_background_gen','image_templates','image_touchups','inline_comment','media_type_automation','multi_photo_to_video','music_generation','product_extensions','replace_media_text','reveal_details_over_time','show_destination_blurbs','show_summary','site_extensions','text_extraction_for_headline','text_extraction_for_tap_target','text_optimizations','text_overlay_translation','text_translation','translate_voiceover','video_highlights','video_to_image']
features={k:{'enroll_status':'OPT_OUT'} for k in feature_names}
journal_path=here/'story-placement-creatives.json'
if journal_path.exists():raise SystemExit('Journal exists; inspect before retrying')
journal={'creatives':{},'original_hash':original,'story_hash':story,'status':'UNATTACHED_NOT_ACTIVE'}
journal_path.write_text(json.dumps(journal,indent=2)+'\n')
for platform,feed in [('facebook','feed'),('instagram','stream')]:
    key=f'{platform}_photo'; old=call(ids[key],{'fields':'id,object_story_spec,degrees_of_freedom_spec'})
    old_story=old.get('object_story_spec',{}); old_data=old_story.get('link_data',{})
    assert old_data.get('image_hash')==original and old_data.get('message')==plan['caption']
    assert old_data.get('link')==plan['destinations'][key]
    position=platform+'_positions'
    asset_feed={
      'ad_formats':['SINGLE_IMAGE'],
      'images':[{'hash':original,'adlabels':[{'name':'approved_original'}]},{'hash':story,'adlabels':[{'name':'story_notice'}]}],
      'bodies':[{'text':plan['caption']}],
      'titles':[{'text':'Optimum Relief Cream'}],
      'descriptions':[{'text':'Temporary relief of muscle and joint aches.'}],
      'link_urls':[{'website_url':plan['destinations'][key]}],
      'call_to_action_types':['SHOP_NOW'],
      'asset_customization_rules':[
       {'customization_spec':{'publisher_platforms':[platform],position:[feed]},'image_label':{'name':'approved_original'}},
       {'customization_spec':{'publisher_platforms':[platform],position:['story']},'image_label':{'name':'story_notice'}}
      ]}
    payload={'name':f'Optimum Relief - {platform} - story placement notice - unassigned',
      'object_story_spec':json.dumps({'page_id':env['OMMC_PAGE_ID'],'instagram_user_id':env['OMMC_INSTAGRAM_ACCOUNT_ID']}),
      'asset_feed_spec':json.dumps(asset_feed),
      'degrees_of_freedom_spec':json.dumps({'creative_features_spec':features})}
    result=call(account+'/adcreatives',payload,post=True)
    cid=result['id'];journal['creatives'][key]=cid;journal_path.write_text(json.dumps(journal,indent=2)+'\n')
    back=call(cid,{'fields':'id,name,object_story_spec,asset_feed_spec,degrees_of_freedom_spec,status'})
    fb=back.get('asset_feed_spec') or {}
    output=here/f'story-placement-readback-{platform}.json';output.write_text(json.dumps(back,indent=2)+'\n');output.chmod(0o600)
    mapping=fb.get('asset_customization_rules') or []
    mapped=[(x.get('image_label',{}).get('name'),x.get('customization_spec',{}).get(position,[])) for x in mapping]
    hashes={x.get('hash') for x in fb.get('images',[])}
    enabled=[k for k,v in (back.get('degrees_of_freedom_spec',{}).get('creative_features_spec') or {}).items() if isinstance(v,dict) and v.get('enroll_status')=='OPT_IN']
    if hashes!={original,story} or ('approved_original',[feed]) not in mapped or ('story_notice',['story']) not in mapped or enabled:
        raise RuntimeError('Creative readback failed mapping/hash/opt-out; do not attach or activate. See '+str(output))
    print(f'Created and mapped {key}: {cid}',flush=True)
    for fmt in (['MOBILE_FEED_STANDARD','FACEBOOK_STORY_MOBILE'] if platform=='facebook' else ['INSTAGRAM_STANDARD','INSTAGRAM_STORY']):
        prev=call(cid+'/previews',{'ad_format':fmt});bodies=[x.get('body') for x in prev.get('data',[]) if x.get('body')]
        if not bodies:raise RuntimeError(f'No {fmt} preview for {cid}')
        dest=here/f'preview-story-custom-{platform}-{fmt.lower()}.html';dest.write_text(bodies[0]);dest.chmod(0o600)
        print(f'Saved {fmt} preview {dest.name}',flush=True)
print('Two unattached creatives; placement previews require visual inspection. No ad changes.')
