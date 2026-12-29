# Meta ads

These scripts stage a four-way photo and video test across Instagram and
Facebook. The reporting scripts read delivery, conversion and Pixel metrics.

Set the OMMC credentials in the root .env file. Copy meta.example.json to
meta.local.json in this directory. Use strings for all values, numeric IDs
without prefixes and an approved lifetime budget in cents per ad set.
Keep tracking-plan.json, source media and the resulting campaign, asset and\nad set records local. Later steps read those records from this directory.

The build, resume and activation scripts check the recorded campaign against
Meta before making changes. Writes require META_ALLOW_WRITE=1 in the process
environment and any confirmation flags defined by that script. Keep it unset
for reporting. Never run these scripts with Python optimizations enabled.
