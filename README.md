# Clinic video endings

Optimum Wellness Centres uses the same video across multiple clinics. Each ending shows the local clinic name and booking number. A single template keeps the timing, typography and logo consistent.

[Watch the 12-second walkthrough](walkthrough.mp4)

![Clinic video endings preview](preview.png)

## Preview the videos

Download this repository as a ZIP, extract it and open **index.html** in a browser. Select a clinic to play its ending. The preview works offline.

The [examples](examples) folder includes four clinics and a general version. Each clip is a silent, four-second vertical MP4 at 1080 × 1920 and 30 frames per second. The animation takes one second and the contact details stay still for three seconds.

## Render a new ending

The renderer reads [clinics.csv](clinics.csv). Each row specifies the filename, location label, headline, call to action and phone number. Check the number against the clinic's current listing before publishing a video.

Use Python 3.10 or newer and FFmpeg with the libx264 encoder. The original typography uses Avenir Next. If that family is unavailable, the renderer tries DejaVu Sans and Arial. No fonts are bundled.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install -r requirements.txt
python3 render.py --clinic renfrew --still
python3 render.py --clinic renfrew
```

The first command after installation produces a PNG proof. The second produces `renders/renfrew.mp4`. To render every row in a separate folder, run `python3 render.py --out renders/batch`. Existing files are preserved.

Use `--csv` with a separate file to test new locations. The browser preview always shows the five included examples. It does not change when you generate a new clip.

This public edition covers video production only. It does not connect to social accounts or publish posts. The Optimum name, logo and finished clips remain the property of their respective owners.
