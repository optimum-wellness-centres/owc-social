import json
import mimetypes
import uuid
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from meta_settings import permit_write

permit_write()

root = Path(__file__).resolve().parents[2]
base = Path(__file__).resolve().parents[1]
env = {}
for line in (root / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key, _, value = line.partition('=')
        env[key.strip()] = value.strip().strip('"\'')
account, token = env['OMMC_AD_ACCOUNT_ID'], env['OMMC_SYSTEM_USER_TOKEN']
version = env.get('META_GRAPH_API_VERSION', 'v26.0')
out = Path(__file__).parent / 'assets.json'
assets = json.loads(out.read_text()) if out.exists() else {}

def post_file(host, edge, key, filename, extra):
    boundary = '----OMMC' + uuid.uuid4().hex
    parts = []
    for k, v in extra.items():
        parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{k}"\r\n\r\n{v}\r\n'.encode())
    ctype = mimetypes.guess_type(str(filename))[0] or 'application/octet-stream'
    parts.append(f'--{boundary}\r\nContent-Disposition: form-data; name="{key}"; filename="{filename.name}"\r\nContent-Type: {ctype}\r\n\r\n'.encode())
    parts.append(filename.read_bytes())
    parts.append(f'\r\n--{boundary}--\r\n'.encode())
    req = Request(f'https://{host}/{version}/{account}/{edge}', data=b''.join(parts), headers={'Authorization':'Bearer '+token,'Content-Type':'multipart/form-data; boundary='+boundary}, method='POST')
    try:
        with urlopen(req, timeout=120) as response:
            return json.load(response)
    except HTTPError as error:
        print(f'Meta error on {edge}:', error.read().decode()[:2000])
        raise SystemExit(1)

if 'image_hash' not in assets:
    result = post_file('graph.facebook.com','adimages','filename',base/'image/optimum-relief-ad.png',{})
    image = next(iter(result['images'].values()))
    assets['image_hash'] = image['hash']
    out.write_text(json.dumps(assets, indent=2)+'\n')
    print('Image uploaded:', assets['image_hash'])
if 'video_id' not in assets:
    result = post_file('graph-video.facebook.com','advideos','source',base/'video-v9/optimum-relief-updated.mp4',{'title':'Optimum Relief video - December 2026'})
    assets['video_id'] = result['id']
    out.write_text(json.dumps(assets, indent=2)+'\n')
    print('Video uploaded:', assets['video_id'])
