"""Render Optimum Wellness Centres' four-second vertical video endings."""

import argparse
import csv
import re
import shutil
import subprocess
from pathlib import Path

import cv2
import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
SIZE = (1080, 1920)
FPS = 30
NAVY, BERRY = "#0b1441", "#8c144c"
FIELDS = ("id", "region", "title", "prompt", "phone")


def clinics(path):
    rows = {}
    with path.open(encoding="utf-8-sig", newline="") as source:
        reader = csv.DictReader(source)
        if tuple(reader.fieldnames or ()) != FIELDS:
            raise ValueError(f"Expected columns {', '.join(FIELDS)}")
        for row in reader:
            if None in row or not all(v and v.strip() for v in row.values()):
                raise ValueError(f"Missing or extra field on row {reader.line_num}")
            slug = row.pop("id")
            if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", slug) or slug in rows:
                raise ValueError(f"Invalid or duplicate id on row {reader.line_num}")
            rows[slug] = row
    if not rows:
        raise ValueError("No clinics found")
    return rows


def ease(frame, start, duration):
    progress = min(1, max(0, (frame - start) / duration))
    return 1 - (1 - progress) ** 3


def typeface(size, weight):
    # Use the original Avenir Next family on macOS or local alternatives.
    index = {"bold": 0, "demi": 2, "medium": 5}[weight]
    for name, number in [
        ("Avenir Next.ttc", index),
        ("DejaVuSans.ttf" if weight == "medium" else "DejaVuSans-Bold.ttf", 0),
        ("arial.ttf" if weight == "medium" else "arialbd.ttf", 0),
    ]:
        try:
            return ImageFont.truetype(name, size=size, index=number)
        except OSError:
            continue
    raise OSError("Install Avenir Next, DejaVu Sans or Arial before rendering.")


def label(text, size, weight="bold", color=NAVY, tracking=0):
    while size >= 24:
        font = typeface(size, weight)
        widths = [font.getlength(char) + tracking for char in text]
        if sum(widths) - tracking <= 840:
            break
        size -= 1
    else:
        raise ValueError("Label too long to fit on the card")
    layer = Image.new("RGBA", (int(sum(widths)) + 50, size * 2))
    draw = ImageDraw.Draw(layer)
    x = 12
    for char, width in zip(text, widths):
        draw.text((x, 0), char, font=font, fill=color)
        x += width
    return layer.crop(layer.getbbox())


def band(frame, top):
    """Draw the curved edge and its coloured washes at half resolution."""
    y, x = np.mgrid[:300, :540].astype("float32")
    p = ease(frame, 0, 29)
    if top:
        height = 420 - 265 * (x / 540) ** 2.8 + 70 * (1 - p)
    else:
        height = 171 - 132 * (x / 540) ** 2.2 + 44 * (1 - p)
    z = y - height
    canvas = np.full((300, 540, 3), 255, dtype="float32")

    def wash(mask, colour):
        canvas[:] += mask[:, :, None] * (np.array(colour, np.float32) - canvas)

    wash(np.exp(-((z + 9) / 70) ** 2) * 0.6, [218, 224, 255])
    wash(np.clip((z + 3) / 4, 0, 1), [245, 211, 226])
    wash(np.clip((z - 5 - 17 * np.sin(x / 180 + p)) / 2, 0, 1), [152, 22, 85])
    wash(np.clip((z - 7 - 32 * np.sin(x / 180 + p * 0.5)) / 2, 0, 1), [27, 29, 86])
    wash(np.exp(-((x - 405 + 40 * p) / 165) ** 2 - (z / 85) ** 2) * 0.65, [117, 105, 195])
    wash(np.clip((z - 45 - 44 * np.sin(x / 180 + p)) / 2, 0, 1), [10, 17, 62])
    wash(np.exp(-((x - 545) / 175) ** 2 - ((z - 128) / 94) ** 2) * 0.55, [119, 15, 77])
    wash(np.clip(1 - y / 45, 0, 1), [255, 255, 255])
    pixels = cv2.resize(
        canvas.clip(0, 255).astype("uint8"), (1080, 600), interpolation=cv2.INTER_CUBIC
    )
    image = Image.fromarray(pixels)
    return image.transpose(Image.Transpose.FLIP_TOP_BOTTOM) if top else image


def background(frame, logo):
    art = Image.new("RGB", SIZE, "white")
    art.paste(band(frame, True), (0, 0))
    art.paste(band(frame, False), (0, 1320))
    box = (82, 315, 626, 523)
    art.paste(ImageChops.multiply(art.crop(box), logo), box)
    return art


def location_pin():
    pin = Image.new("RGBA", (180, 216))
    pen = ImageDraw.Draw(pin)
    pen.ellipse((6, 4, 174, 172), fill=BERRY)
    pen.polygon([(20, 134), (90, 215), (160, 134)], fill=BERRY)
    pen.ellipse((55, 53, 125, 123), fill="white")
    return pin.resize((40, 48), Image.Resampling.LANCZOS)


def lettering(region, title, prompt, phone):
    # Artwork, final x/y coordinates and first frame of the fade.
    return [
        (location_pin(), 106, 686, 0),
        (label(region.upper(), 35, "demi", BERRY, 5), 166, 697, 0),
        (label(title, 165, tracking=-5), 102, 789, 2),
        (label(prompt, 47, "medium", tracking=-1), 106, 1102, 6),
        (label(phone, 90, "demi", BERRY, -2), 104, 1190, 7),
        (label("optimumwellnesscentres.com", 50, "medium", tracking=-1), 106, 1354, 9),
    ]


def composite(base, frame, layers):
    art = base.copy()
    pen = ImageDraw.Draw(art)
    pen.rectangle((106, 1016, 106 + int(815 * ease(frame, 3, 20)), 1018), fill="#ccd0dd")
    for layer, x, y, start in layers:
        progress = ease(frame, start, 17)
        if progress:
            mask = layer.getchannel("A").point(lambda alpha: alpha * progress)
            art.paste(layer, (x, round(y + 56 * (1 - progress))), mask)
    return art


def encode(destination, backgrounds, layers):
    # Supply one second of motion. FFmpeg holds the last frame for three more.
    command = [
        "ffmpeg", "-loglevel", "error", "-n", "-f", "rawvideo", "-pix_fmt", "rgb24",
        "-s", "1080x1920", "-r", str(FPS), "-i", "-", "-vf", "tpad=stop_mode=clone:stop=90",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-pix_fmt", "yuv420p",
        "-movflags", "+faststart", str(destination.resolve()),
    ]
    with subprocess.Popen(command, stdin=subprocess.PIPE) as proc:
        with proc.stdin:
            for frame, art in enumerate(backgrounds):
                proc.stdin.write(composite(art, frame, layers).tobytes())
        if proc.wait():
            raise RuntimeError(f"Encoding failed for {destination}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--csv", type=Path, default=ROOT / "clinics.csv")
    parser.add_argument("--clinic", help="Render a single clinic ID from the CSV")
    parser.add_argument("--out", type=Path, default=Path("renders"))
    parser.add_argument("--still", action="store_true", help="Export the final frame as PNG")
    args = parser.parse_args()
    rows = clinics(args.csv)
    if args.clinic:
        if args.clinic not in rows:
            parser.error(f"Choose a clinic ID from {', '.join(rows)}")
        rows = {args.clinic: rows[args.clinic]}
    if not args.still and not shutil.which("ffmpeg"):
        parser.error("Install FFmpeg with libx264 or use --still for a PNG proof")
    suffix = ".png" if args.still else ".mp4"
    outputs = {slug: args.out / (slug + suffix) for slug in rows}
    for path in outputs.values():
        if path.exists():
            parser.error(f"{path} exists. Select a new folder with --out")
    args.out.mkdir(exist_ok=True, parents=True)
    with Image.open(ROOT / "assets" / "logo.jpg") as image:
        logo = image.convert("RGB").resize((544, 208), Image.Resampling.LANCZOS)
    frames = [29] if args.still else range(FPS)
    backgrounds = [background(frame, logo) for frame in frames]
    for slug, row in rows.items():
        layers = lettering(**row)
        destination = outputs[slug]
        if args.still:
            composite(backgrounds[0], 29, layers).save(destination)
        else:
            encode(destination, backgrounds, layers)
        print(destination)


if __name__ == "__main__":
    main()
