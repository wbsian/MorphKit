#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2025-2026 Seyud
# Modified by sian (2026) for MorphKit

"""
同步上游 device_faker_config 的全量机型模板到 WebUI 内置离线库：
  webui/src/data/builtinTemplates.json
"""

from __future__ import annotations

import datetime as dt
import json
import re
import sys
import tomllib
import urllib.request
from pathlib import Path
from typing import Any

CANDIDATE_URLS = [
    "https://raw.githubusercontent.com/Seyud/device_faker_config/main/dist/templates.toml",
    "https://gitee.com/Seyud/device_faker_config_mirror/raw/main/dist/templates.toml",
    "https://cdn.jsdelivr.net/gh/Seyud/device_faker_config@main/dist/templates.toml",
]

OUT_PATH = Path("webui/src/data/builtinTemplates.json")

BRAND_MAP = {
    "APPLE": "Apple",
    "XIAOMI": "Xiaomi",
    "REDMI": "Redmi",
    "SAMSUNG": "Samsung",
    "ONEPLUS": "OnePlus",
    "HUAWEI": "Huawei",
    "HONOR": "HONOR",
    "OPPO": "OPPO",
    "VIVO": "vivo",
    "IQOO": "iQOO",
    "REALME": "realme",
    "GOOGLE": "Google",
    "SONY": "Sony",
    "ASUS": "ASUS",
    "ROG": "ROG",
    "MEIZU": "Meizu",
    "NUBIA": "nubia",
    "REDMAGIC": "RedMagic",
    "LENOVO": "Lenovo",
    "MOTOROLA": "Motorola",
    "NOTHING": "Nothing",
    "BLACKSHARK": "Black Shark",
    "ZTE": "ZTE",
    "LG": "LG",
    "HTC": "HTC",
    "NOKIA": "Nokia",
    "POCO": "POCO",
}

CATEGORY_ORDER = {"common": 0, "gaming": 1, "transcend": 2}
META_KEYS = ("author", "version", "version_code", "description")
HEADER_RE = re.compile(
    r"^#\s*templates/([^/]+)/(?:([^/]+)/)?([^/\s]+\.toml)\s*·\s*(.+?)\s*$"
)


def fetch_bundle_toml() -> str:
    last_err: Exception | None = None
    for url in CANDIDATE_URLS:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "MorphKit-TemplateSync/1.2"})
            with urllib.request.urlopen(req, timeout=25) as resp:
                if resp.status == 200:
                    return resp.read().decode("utf-8")
        except Exception as err:
            last_err = err
    raise RuntimeError(f"无法拉取上游模板聚合文件: {last_err}")


def normalize_brand(raw_brand: str | None, tpl_brand: Any) -> str | None:
    if raw_brand:
        key = raw_brand.strip().upper()
        if key in BRAND_MAP:
            return BRAND_MAP[key]
        return raw_brand.strip().title()
    if isinstance(tpl_brand, str) and tpl_brand.strip():
        b = tpl_brand.strip()
        return BRAND_MAP.get(b.upper(), b)
    return None


def parse_headers(text: str) -> dict[str, dict[str, str]]:
    headers: dict[str, dict[str, str]] = {}
    for line in text.splitlines():
        m = HEADER_RE.match(line.strip())
        if not m:
            continue
        category, brand, filename, display_name = m.groups()
        tpl_id = filename[:-5] if filename.endswith(".toml") else filename
        headers[tpl_id] = {
            "category": category if category in CATEGORY_ORDER else "common",
            "brand": brand or "",
            "displayName": display_name.strip(),
        }
    return headers


def clean_template(raw: dict[str, Any]) -> tuple[dict[str, Any], dict[str, Any] | None]:
    tpl: dict[str, Any] = {}
    meta: dict[str, Any] = {}

    for k, v in raw.items():
        if k == "packages" or v is None:
            continue
        if isinstance(v, str) and v == "":
            continue
        if isinstance(v, list) and len(v) == 0:
            continue
        if k in META_KEYS:
            meta[k] = v
        else:
            tpl[k] = v

    return tpl, (meta if meta else None)


def main() -> int:
    text = fetch_bundle_toml()
    headers = parse_headers(text)
    parsed = tomllib.loads(text)
    raw_templates = parsed.get("templates") or {}

    items: list[dict[str, Any]] = []
    for tpl_id, raw_tpl in raw_templates.items():
        if not isinstance(raw_tpl, dict):
            continue
        hdr = headers.get(tpl_id, {})
        category = hdr.get("category", "common")
        if category not in CATEGORY_ORDER:
            category = "common"

        tpl, meta = clean_template(raw_tpl)
        brand = normalize_brand(hdr.get("brand") or None, tpl.get("brand"))
        display_name = (
            hdr.get("displayName")
            or tpl.get("marketname")
            or tpl.get("model")
            or tpl_id
        )

        item: dict[str, Any] = {
            "id": tpl_id,
            "name": tpl_id,
            "displayName": str(display_name),
            "category": category,
            "brand": brand,
            "template": tpl,
        }
        if meta:
            item["meta"] = meta
            if isinstance(meta.get("description"), str) and meta["description"]:
                item["description"] = meta["description"]
        items.append(item)

    items.sort(
        key=lambda it: (
            CATEGORY_ORDER.get(it["category"], 99),
            (it["brand"] or "zzz").lower(),
            it["displayName"].lower(),
        )
    )

    bundle = {
        "schemaVersion": 1,
        "generatedAt": dt.datetime.now(dt.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "count": len(items),
        "items": items,
    }

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(
        json.dumps(bundle, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    size_kb = OUT_PATH.stat().st_size / 1024
    print(f"已同步 {len(items)} 个内置机型模板 -> {OUT_PATH} ({size_kb:.1f} KB)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
