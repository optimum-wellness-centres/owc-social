import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen

here = Path(__file__).parent
root = here.resolve().parents[1]
env = {}
for line in (root / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key, _, value = line.partition('=')
        env[key.strip()] = value.strip().strip('"\'')
token = env['OMMC_SYSTEM_USER_TOKEN']
base = 'https://graph.facebook.com/' + env.get('META_GRAPH_API_VERSION', 'v26.0')
creative_ids = json.loads((here / 'created-paused-ads.json').read_text())['creatives']
for platform, formats in [('facebook', ['MOBILE_FEED_STANDARD', 'FACEBOOK_STORY_MOBILE']), ('instagram', ['INSTAGRAM_STANDARD', 'INSTAGRAM_STORY'])]:
    for fmt in formats:
        req = Request(f'{base}/{creative_ids[platform + "_video"]}/previews?' + urlencode({'ad_format': fmt}), headers={'Authorization': 'Bearer ' + token})
        with urlopen(req, timeout=30) as response:
            result = json.load(response)
        bodies = [item.get('body') for item in result.get('data', []) if item.get('body')]
        if not bodies:
            raise RuntimeError(f'No preview returned: {platform} {fmt}')
        dest = here / f'fresh-{platform}-{fmt.lower()}.html'
        dest.write_text(bodies[0])
        dest.chmod(0o600)
        print(f'Saved {platform} {fmt} preview', flush=True)
