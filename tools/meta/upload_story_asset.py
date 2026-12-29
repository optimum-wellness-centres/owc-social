"""Upload the approved story-only visual; do not create or activate ads."""
import json, mimetypes, uuid
from pathlib import Path
from urllib.request import Request, urlopen
from meta_settings import number, permit_write

permit_write()

here=Path(__file__).parent
env={}
for line in (Path(__file__).resolve().parents[2]/'.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key,_,value=line.partition('=');env[key.strip()]=value.strip().strip('"\'')
account=env['OMMC_AD_ACCOUNT_ID'];token=env['OMMC_SYSTEM_USER_TOKEN'];version=env.get('META_GRAPH_API_VERSION','v26.0')
assert account=="act_" + number("expected_ad_account_id")
out=here/'story-asset.json'
if out.exists():
    raise SystemExit('Story asset manifest already exists; inspect rather than uploading again')
filename=here/'optimum-relief-story-notice.png'
boundary='----OMMC'+uuid.uuid4().hex
parts=[f'--{boundary}\r\nContent-Disposition: form-data; name="filename"; filename="{filename.name}"\r\nContent-Type: {mimetypes.guess_type(filename.name)[0]}\r\n\r\n'.encode(),filename.read_bytes(),f'\r\n--{boundary}--\r\n'.encode()]
req=Request(f'https://graph.facebook.com/{version}/{account}/adimages',data=b''.join(parts),headers={'Authorization':'Bearer '+token,'Content-Type':'multipart/form-data; boundary='+boundary},method='POST')
with urlopen(req,timeout=120) as response: result=json.load(response)
image=next(iter(result['images'].values()))
out.write_text(json.dumps({'story_image_hash':image['hash'],'source':filename.name},indent=2)+'\n')
print('Story-only image uploaded:',image['hash'])
