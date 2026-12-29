import json
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from meta_settings import permit_write

permit_write()

root = Path(__file__).resolve().parents[2]
env = {}
for line in (root / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key, _, value = line.partition('=')
        env[key.strip()] = value.strip().strip('"\'')
account, token = env['OMMC_AD_ACCOUNT_ID'], env['OMMC_SYSTEM_USER_TOKEN']
version = env.get('META_GRAPH_API_VERSION', 'v26.0')
assets = json.loads((Path(__file__).parent / 'assets.json').read_text())
out = Path(__file__).parent / 'creatives.json'
created = json.loads(out.read_text()) if out.exists() else {}
destination = 'https://optimummindmovement.com/products/optimum-relief-cream'
message = 'Tired of muscle and joint pain? Put Optimum Relief to work.\n\nOptimum Relief cream temporarily relieves muscle and joint aches and pain.\n\nShop at optimummindmovement.com or on Amazon.ca.'
cta = {'type': 'SHOP_NOW', 'value': {'link': destination}}
identity = {'page_id': env['OMMC_PAGE_ID'], 'instagram_user_id': env['OMMC_INSTAGRAM_ACCOUNT_ID']}
specs = {
    'image': {**identity, 'link_data': {'image_hash': assets['image_hash'], 'link': destination, 'message': message, 'call_to_action': cta}},
    'video': {**identity, 'video_data': {'video_id': assets['video_id'], 'image_hash': assets['image_hash'], 'message': message, 'call_to_action': cta}},
}
features = {x:{'enroll_status':'OPT_OUT'} for x in ['adapt_to_placement','description_automation','standard_enhancements']}
for kind, spec in specs.items():
    if kind in created:
        continue
    payload = {'name': f'Optimum Relief - {kind.title()} - Dec 2026', 'object_story_spec': json.dumps(spec), 'degrees_of_freedom_spec': json.dumps({'creative_features_spec': features})}
    request = Request(f'https://graph.facebook.com/{version}/{account}/adcreatives', data=urlencode(payload).encode(), headers={'Authorization':'Bearer '+token}, method='POST')
    try:
        with urlopen(request, timeout=45) as response:
            result = json.load(response)
    except HTTPError as error:
        print(f'Meta error for {kind}:', error.read().decode()[:2000])
        raise SystemExit(1)
    created[kind] = result['id']
    out.write_text(json.dumps(created, indent=2) + '\n')
    request = Request(f'https://graph.facebook.com/{version}/{result["id"]}?' + urlencode({'fields':'id,name,object_story_spec,degrees_of_freedom_spec'}), headers={'Authorization':'Bearer '+token})
    with urlopen(request, timeout=30) as response:
        readback = json.load(response)
    print(json.dumps(readback, indent=2))
