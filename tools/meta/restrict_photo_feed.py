"""Limit only the two paused photo ad sets to the requested platform feeds."""
import json
from pathlib import Path
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from urllib.error import HTTPError
from meta_settings import number, permit_write

permit_write()

HERE = Path(__file__).resolve().parent
ROOT = Path(__file__).resolve().parents[2]
campaign = number("campaign_id")
photo_sets = {
    number("facebook_photo_adset_id"): ('facebook', 'facebook_positions', 'feed'),
    number("instagram_photo_adset_id"): ('instagram', 'instagram_positions', 'stream'),
}
env = {}
for line in (ROOT / '.env').read_text().splitlines():
    if '=' in line and not line.lstrip().startswith('#'):
        key, _, value = line.partition('=')
        env[key.strip()] = value.strip().strip('"\'')
token = env['OMMC_SYSTEM_USER_TOKEN']
base = 'https://graph.facebook.com/' + env.get('META_GRAPH_API_VERSION', 'v26.0')

def call(path, params, write=False):
    encoded = urlencode(params)
    req = Request(base + '/' + path + ('' if write else '?' + encoded),
                  data=encoded.encode() if write else None,
                  headers={'Authorization': 'Bearer ' + token},
                  method='POST' if write else 'GET')
    try:
        with urlopen(req, timeout=35) as res:
            return json.load(res)
    except HTTPError as error:
        raise RuntimeError(error.read().decode(errors='replace').replace(token, '[REDACTED]')[:1800]) from None

parent = call(campaign, {'fields': 'id,status,effective_status'})
assert parent['id'] == campaign and parent['status'] == 'PAUSED'
fields = 'id,campaign_id,status,effective_status,lifetime_budget,promoted_object,targeting'
before = {sid: call(sid, {'fields': fields}) for sid in photo_sets}
for sid, (platform, position_field, position) in photo_sets.items():
    item = before[sid]
    old = item['targeting']
    assert item['id'] == sid and item['campaign_id'] == campaign and item['status'] == 'PAUSED'
    assert item['lifetime_budget'] == number("adset_budget_cents")
    assert item['promoted_object']['pixel_id'] == number("pixel_id")
    assert item['promoted_object']['custom_event_type'] == 'PURCHASE'
    assert old['publisher_platforms'] == [platform]
    assert [r['key'] for r in old['geo_locations']['regions']] == [number("region_id")]
    assert old['age_min'] == int(number("age_min")) and old['age_max'] == int(number("age_max"))
    assert old.get('targeting_automation', {}).get('advantage_audience') == 0
    assert not old.get('facebook_positions') and not old.get('instagram_positions')

for sid, (platform, position_field, position) in photo_sets.items():
    # This reproduces the original creation targeting and adds only an explicit
    # platform feed. Region names and implicit location types are readback-only.
    targeting = {'geo_locations': {'regions': [{'key': number("region_id")}]},
                 'publisher_platforms': [platform], position_field: [position],
                 'age_min': int(number("age_min")), 'age_max': int(number("age_max")),
                 'targeting_automation': {'advantage_audience': 0}}
    response = call(sid, {'targeting': json.dumps(targeting)}, write=True)
    if response.get('success') is not True:
        raise RuntimeError(f'Update not confirmed for {sid}')
    readback = call(sid, {'fields': fields})
    t = readback['targeting']
    if not (readback['status'] == 'PAUSED' and readback['lifetime_budget'] == number("adset_budget_cents")
            and t.get('publisher_platforms') == [platform]
            and t.get(position_field) == [position]
            and [r['key'] for r in t.get('geo_locations', {}).get('regions', [])] == [number("region_id")]
            and readback['promoted_object']['pixel_id'] == number("pixel_id")):
        raise RuntimeError(f'Unexpected readback for {sid}: {json.dumps(readback)}')
    print(json.dumps({'id': sid, 'status': readback['status'], 'budget': readback['lifetime_budget'],
                      'platform': platform, 'positions': t[position_field],
                      'geo': t['geo_locations'], 'age': [t['age_min'], t['age_max']]}), flush=True)
