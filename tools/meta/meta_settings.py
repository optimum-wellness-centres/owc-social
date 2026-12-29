"""Campaign-specific values belong in an untracked meta.local.json."""

import json
import os
from functools import lru_cache
from pathlib import Path

if not __debug__:
    raise RuntimeError("Run without -O. Campaign validation requires assertions.")


@lru_cache(maxsize=1)
def _read():
    path = Path(__file__).with_name("meta.local.json")
    if not path.is_file():
        raise RuntimeError("Configure tools/meta/meta.local.json before using a campaign script.")
    return json.loads(path.read_text(encoding="utf-8"))


def required(key):
    value = _read().get(key)
    if not isinstance(value, str) or not value.strip():
        raise ValueError(f"Missing campaign setting: {key}")
    return value.strip()


def number(key):
    value = required(key)
    if not value.isascii() or not value.isdigit() or value.startswith("0"):
        raise ValueError(f"Expected a positive numeric value for {key}")
    return value


def budget_label():
    cents = int(number("adset_budget_cents"))
    return f"{cents // 100}" if cents % 100 == 0 else f"{cents // 100}.{cents % 100:02d}"


def permit_write():
    if os.getenv("META_ALLOW_WRITE") != "1":
        raise SystemExit("This script changes Meta. Run with META_ALLOW_WRITE=1 only after review.")
