#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2025-2026 Seyud
# Modified by sian (2026) for MorphKit

"""
MorphKit 管理员离线 Ed25519 策略签名工具（纯 Python 标准库，零第三方依赖）。

用法示例:
  python tools/policy_admin.py selftest
  python tools/policy_admin.py keygen --key-out ../morphkit-admin-private.key --pub-out policy/pubkey.hex
  python tools/policy_admin.py sign --key ../morphkit-admin-private.key --enable --min-version 1.2.0
  python tools/policy_admin.py sign --key ../morphkit-admin-private.key --disable --reason "维护中"
  python tools/policy_admin.py verify
  python tools/policy_admin.py status
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import sys
import time
from pathlib import Path
from typing import Any

# ── RFC 8032 Ed25519 纯 Python 实现 ────────────────────────────────────────────
_Q = 2**255 - 19
_L = 2**252 + 27742317777372353535851937790883648493
_D = (-121665 * pow(121666, _Q - 2, _Q)) % _Q
_I = pow(2, (_Q - 1) // 4, _Q)


def _inv(x: int) -> int:
    return pow(x, _Q - 2, _Q)


def _xrecover(y: int) -> int:
    xx = (y * y - 1) * _inv(_D * y * y + 1) % _Q
    x = pow(xx, (_Q + 3) // 8, _Q)
    if (x * x - xx) % _Q != 0:
        x = (x * _I) % _Q
    if x % 2 != 0:
        x = _Q - x
    return x


_BY = (4 * _inv(5)) % _Q
_BX = _xrecover(_BY)
_B = (_BX % _Q, _BY % _Q, 1, (_BX * _BY) % _Q)


def _ed_add(p: tuple[int, int, int, int], q: tuple[int, int, int, int]) -> tuple[int, int, int, int]:
    x1, y1, z1, t1 = p
    x2, y2, z2, t2 = q
    a = ((y1 - x1) * (y2 - x2)) % _Q
    b = ((y1 + x1) * (y2 + x2)) % _Q
    c = (2 * _D * t1 * t2) % _Q
    d = (2 * z1 * z2) % _Q
    e = (b - a) % _Q
    f = (d - c) % _Q
    g = (d + c) % _Q
    h = (b + a) % _Q
    return ((e * f) % _Q, (g * h) % _Q, (f * g) % _Q, (e * h) % _Q)


def _scalarmult(p: tuple[int, int, int, int], e: int) -> tuple[int, int, int, int]:
    if e == 0:
        return (0, 1, 1, 0)
    q = _scalarmult(p, e // 2)
    q = _ed_add(q, q)
    if e & 1:
        q = _ed_add(q, p)
    return q


def _encode_point(p: tuple[int, int, int, int]) -> bytes:
    x, y, z, _ = p
    zi = _inv(z)
    x = (x * zi) % _Q
    y = (y * zi) % _Q
    bits = y | ((x & 1) << 255)
    return bits.to_bytes(32, "little")


def _decode_point(s: bytes) -> tuple[int, int, int, int]:
    if len(s) != 32:
        raise ValueError("invalid point length")
    bits = int.from_bytes(s, "little")
    y = bits & ((1 << 255) - 1)
    if y >= _Q:
        raise ValueError("invalid y coordinate")
    x = _xrecover(y)
    if (x & 1) != ((bits >> 255) & 1):
        x = _Q - x
    p = (x, y, 1, (x * y) % _Q)
    if not _is_on_curve(p):
        raise ValueError("point not on curve")
    return p


def _is_on_curve(p: tuple[int, int, int, int]) -> bool:
    x, y, z, _ = p
    zi = _inv(z)
    x = (x * zi) % _Q
    y = (y * zi) % _Q
    return (-x * x + y * y - 1 - _D * x * x * y * y) % _Q == 0


def _sha512(data: bytes) -> bytes:
    return hashlib.sha512(data).digest()


def _secret_to_scalar_prefix(sk: bytes) -> tuple[int, bytes]:
    h = _sha512(sk)
    a = int.from_bytes(h[:32], "little")
    a &= (1 << 254) - 8
    a |= 1 << 254
    return a, h[32:]


def ed25519_publickey(sk: bytes) -> bytes:
    a, _ = _secret_to_scalar_prefix(sk)
    return _encode_point(_scalarmult(_B, a))


def ed25519_sign(msg: bytes, sk: bytes) -> bytes:
    a, prefix = _secret_to_scalar_prefix(sk)
    pk = _encode_point(_scalarmult(_B, a))
    r = int.from_bytes(_sha512(prefix + msg), "little") % _L
    r_point = _encode_point(_scalarmult(_B, r))
    k = int.from_bytes(_sha512(r_point + pk + msg), "little") % _L
    s = (r + k * a) % _L
    return r_point + s.to_bytes(32, "little")


def ed25519_verify(msg: bytes, sig: bytes, pk: bytes) -> bool:
    if len(sig) != 64 or len(pk) != 32:
        return False
    try:
        r_bytes = sig[:32]
        s = int.from_bytes(sig[32:], "little")
        if s >= _L:
            return False
        a_point = _decode_point(pk)
        r_point = _decode_point(r_bytes)
        k = int.from_bytes(_sha512(r_bytes + pk + msg), "little") % _L
        left = _scalarmult(_B, s)
        right = _ed_add(r_point, _scalarmult(a_point, k))
        return _encode_point(left) == _encode_point(right)
    except Exception:
        return False


# ── 策略协议定义 ─────────────────────────────────────────────────────────────
DOMAIN_PREFIX = b"MORPHKIT-POLICY-V1\n"
DEFAULT_POLICY_PATH = Path("policy/control.json")
DEFAULT_PUBKEY_PATH = Path("policy/pubkey.hex")


def _canonical_sign_bytes(payload_str: str) -> bytes:
    return DOMAIN_PREFIX + payload_str.encode("utf-8")


def hash_device_id(device_id: str) -> str:
    normalized = device_id.strip().upper()
    return hashlib.sha256(f"MORPHKIT-DEVHASH-V1:{normalized}".encode("utf-8")).hexdigest()[:32]


def _default_payload() -> dict[str, Any]:
    now = int(time.time())
    return {
        "seq": 0,
        "issued_at": now,
        "expires_at": now + 365 * 86400,
        "cache_ttl_secs": 0,
        "refresh_interval_secs": 60,
        "enabled": True,
        "access_mode": "blocklist",
        "min_version": "1.2.3",
        "blocked_versions": [],
        "disabled_features": [],
        "reason": "",
        "announcement": {
            "title": "",
            "message": "",
            "level": "info",
            "action_label": "",
            "action_url": "",
        },
        "device_rules": {},
    }


def load_existing_payload(path: Path) -> dict[str, Any]:
    if not path.exists():
        return _default_payload()
    try:
        envelope = json.loads(path.read_text(encoding="utf-8"))
        payload = json.loads(envelope["payload"])
        base = _default_payload()
        base.update(payload)
        if not isinstance(base.get("device_rules"), dict):
            base["device_rules"] = {}
        return base
    except Exception:
        return _default_payload()


def sign_policy_dict(payload: dict[str, Any], key_path: Path, out_path: Path) -> dict[str, Any]:
    sk_hex = key_path.read_text(encoding="utf-8").strip()
    sk = bytes.fromhex(sk_hex)
    if len(sk) != 32:
        raise ValueError("私钥必须是 32 字节（64 位十六进制）")

    now = int(time.time())
    signed_payload = dict(payload)
    signed_payload["seq"] = int(signed_payload.get("seq", 0)) + 1
    signed_payload["issued_at"] = now
    if int(signed_payload.get("expires_at", 0)) <= now:
        signed_payload["expires_at"] = now + 365 * 86400

    payload_str = json.dumps(signed_payload, ensure_ascii=False, separators=(",", ":"), sort_keys=True)
    sig = ed25519_sign(_canonical_sign_bytes(payload_str), sk)
    pk = ed25519_publickey(sk)
    assert ed25519_verify(_canonical_sign_bytes(payload_str), sig, pk)

    envelope = {"payload": payload_str, "sig": sig.hex()}
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(envelope, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return signed_payload


def cmd_selftest(_args: argparse.Namespace) -> int:
    # RFC 8032 Section 7.1 Test Vector 1 & 2
    sk1 = bytes.fromhex("9d61b19deffd5a60ba844af492ec2cc44449c5697b326919703bac031cae7f60")
    pk1 = bytes.fromhex("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")
    sig1 = bytes.fromhex(
        "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155"
        "5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b"
    )
    assert ed25519_publickey(sk1) == pk1, "RFC 8032 vector 1 pubkey mismatch"
    assert ed25519_sign(b"", sk1) == sig1, "RFC 8032 vector 1 sig mismatch"
    assert ed25519_verify(b"", sig1, pk1), "RFC 8032 vector 1 verify failed"

    sk2 = bytes.fromhex("4ccd089b28ff96da9db6c346ec114e0f5b8a319f35aba624da8cf6ed4fb8a6fb")
    pk2 = bytes.fromhex("3d4017c3e843895a92b70aa74d1b7ebc9c982ccf2ec4968cc0cd55f12af4660c")
    sig2 = bytes.fromhex(
        "92a009a9f0d4cab8720e820b5f642540a2b27b5416503f8fb3762223ebdb69da"
        "085ac1e43e15996e458f3613d0f11d8c387b2eaeb4302aeeb00d291612bb0c00"
    )
    assert ed25519_publickey(sk2) == pk2, "RFC 8032 vector 2 pubkey mismatch"
    assert ed25519_sign(b"r", sk2) == sig2, "RFC 8032 vector 2 sig mismatch"
    assert ed25519_verify(b"r", sig2, pk2), "RFC 8032 vector 2 verify failed"
    assert not ed25519_verify(b"x", sig2, pk2), "tampered message unexpectedly verified"

    print("Ed25519 RFC 8032 selftest PASSED")
    return 0


def cmd_keygen(args: argparse.Namespace) -> int:
    key_out = Path(args.key_out)
    pub_out = Path(args.pub_out)
    if key_out.exists() and not args.force:
        print(f"错误: 私钥文件已存在 {key_out}，如需覆盖请加 --force", file=sys.stderr)
        return 1

    sk = os.urandom(32)
    pk = ed25519_publickey(sk)

    key_out.parent.mkdir(parents=True, exist_ok=True)
    pub_out.parent.mkdir(parents=True, exist_ok=True)
    key_out.write_text(sk.hex() + "\n", encoding="utf-8")
    pub_out.write_text(pk.hex() + "\n", encoding="utf-8")

    print(f"私钥已写入（请妥善保管，勿提交到 Git）: {key_out}")
    print(f"公钥已写入: {pub_out} ({pk.hex()})")
    return 0


def cmd_sign(args: argparse.Namespace) -> int:
    out_path = Path(args.out)
    payload = load_existing_payload(out_path)
    now = int(time.time())

    if args.valid_days is not None:
        payload["expires_at"] = now + args.valid_days * 86400

    if args.ttl_secs is not None:
        payload["cache_ttl_secs"] = max(0, args.ttl_secs)
    elif args.ttl_hours is not None:
        payload["cache_ttl_secs"] = max(0, args.ttl_hours * 3600)
    else:
        payload["cache_ttl_secs"] = int(payload.get("cache_ttl_secs", 0))

    if args.refresh_secs is not None:
        payload["refresh_interval_secs"] = max(15, args.refresh_secs)
    else:
        payload["refresh_interval_secs"] = int(payload.get("refresh_interval_secs", 60))

    if args.access_mode is not None:
        payload["access_mode"] = args.access_mode

    if args.enable:
        payload["enabled"] = True
        if args.reason is None:
            payload["reason"] = ""
    elif args.disable:
        payload["enabled"] = False

    if args.reason is not None:
        payload["reason"] = args.reason
    if args.min_version is not None:
        payload["min_version"] = args.min_version
    if args.clear_blocked:
        payload["blocked_versions"] = []
    if args.block_version:
        existing = set(payload.get("blocked_versions", []))
        existing.update(args.block_version)
        payload["blocked_versions"] = sorted(existing)
    if args.clear_features:
        payload["disabled_features"] = []
    if args.disable_feature:
        existing = set(payload.get("disabled_features", []))
        existing.update(args.disable_feature)
        payload["disabled_features"] = sorted(existing)

    ann = dict(payload.get("announcement") or {})
    if args.clear_announcement:
        ann = {"title": "", "message": "", "level": "info", "action_label": "", "action_url": ""}
    else:
        if args.announce_title is not None:
            ann["title"] = args.announce_title
        if args.announce_msg is not None:
            ann["message"] = args.announce_msg
        if args.announce_level is not None:
            ann["level"] = args.announce_level
        if args.announce_action_label is not None:
            ann["action_label"] = args.announce_action_label
        if args.announce_url is not None:
            ann["action_url"] = args.announce_url
    payload["announcement"] = ann

    rules = dict(payload.get("device_rules") or {})
    dev_exp = now + args.device_days * 86400 if args.device_days else 0
    for dev_id in args.block_device:
        dh = hash_device_id(dev_id)
        rules[dh] = {
            "action": "block",
            "reason": args.device_reason or "当前设备已被管理员远程停用",
            "expires_at": dev_exp,
            "disabled_features": [],
            "announcement": {"title": "", "message": "", "level": "info", "action_label": "", "action_url": ""},
        }
    for dev_id in args.allow_device:
        dh = hash_device_id(dev_id)
        rules[dh] = {
            "action": "allow",
            "reason": args.device_reason or "",
            "expires_at": dev_exp,
            "disabled_features": [],
            "announcement": {"title": "", "message": "", "level": "info", "action_label": "", "action_url": ""},
        }
    for dev_id in args.remove_device:
        rules.pop(hash_device_id(dev_id), None)
    payload["device_rules"] = rules

    signed = sign_policy_dict(payload, Path(args.key), out_path)
    ttl_s = int(signed["cache_ttl_secs"])
    ttl_label = "0s (实时在线)" if ttl_s == 0 else (f"{ttl_s // 3600}h" if ttl_s % 3600 == 0 else f"{ttl_s}s")

    print(
        f"签名成功 -> {out_path} | seq={signed['seq']} | enabled={signed['enabled']} "
        f"| min_version={signed['min_version']} | ttl={ttl_label}"
    )
    return 0


def cmd_verify(args: argparse.Namespace) -> int:
    policy_path = Path(args.policy)
    pub_path = Path(args.pub)
    envelope = json.loads(policy_path.read_text(encoding="utf-8"))
    pk = bytes.fromhex(pub_path.read_text(encoding="utf-8").strip())
    sig = bytes.fromhex(envelope["sig"])
    payload_str = envelope["payload"]

    if not ed25519_verify(_canonical_sign_bytes(payload_str), sig, pk):
        print("验签失败: 签名与公钥不匹配", file=sys.stderr)
        return 1

    payload = json.loads(payload_str)
    print(f"验签通过: seq={payload['seq']} enabled={payload['enabled']} min_version={payload['min_version']}")
    return 0


def cmd_status(args: argparse.Namespace) -> int:
    policy_path = Path(args.policy)
    envelope = json.loads(policy_path.read_text(encoding="utf-8"))
    payload = json.loads(envelope["payload"])
    print(json.dumps(payload, ensure_ascii=False, indent=2))
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="MorphKit 管理员离线 Ed25519 策略签名工具")
    sub = parser.add_subparsers(dest="cmd", required=True)

    sub.add_parser("selftest", help="运行 RFC 8032 Ed25519 自检")

    p_kg = sub.add_parser("keygen", help="生成 Ed25519 管理员密钥对")
    p_kg.add_argument("--key-out", required=True, help="私钥输出路径（建议放在仓库外）")
    p_kg.add_argument("--pub-out", default=str(DEFAULT_PUBKEY_PATH), help="公钥输出路径")
    p_kg.add_argument("--force", action="store_true", help="覆盖已存在的私钥")

    p_sign = sub.add_parser("sign", help="更新并签名远程控制策略")
    p_sign.add_argument("--key", required=True, help="管理员私钥路径")
    p_sign.add_argument("--out", default=str(DEFAULT_POLICY_PATH), help="输出策略文件路径")
    grp = p_sign.add_mutually_exclusive_group()
    grp.add_argument("--enable", action="store_true", help="全局启用模块")
    grp.add_argument("--disable", action="store_true", help="全局停用模块")
    p_sign.add_argument("--reason", type=str, default=None, help="停用或维护说明")
    p_sign.add_argument("--min-version", type=str, default=None, help="最低允许模块版本")
    p_sign.add_argument("--block-version", action="append", default=[], help="追加封禁版本号")
    p_sign.add_argument("--clear-blocked", action="store_true", help="清空封禁版本列表")
    p_sign.add_argument("--disable-feature", action="append", default=[], help="禁用特性 (companion_resetprop / dpi)")
    p_sign.add_argument("--clear-features", action="store_true", help="清空禁用特性列表")
    p_sign.add_argument("--announce-title", type=str, default=None, help="公告标题")
    p_sign.add_argument("--announce-msg", type=str, default=None, help="公告正文")
    p_sign.add_argument("--announce-level", choices=["info", "warning", "error"], default=None)
    p_sign.add_argument("--announce-action-label", type=str, default=None, help="公告按钮文案")
    p_sign.add_argument("--announce-url", type=str, default=None, help="公告跳转链接")
    p_sign.add_argument("--clear-announcement", action="store_true", help="清空公告")
    p_sign.add_argument("--ttl-secs", type=int, default=None, help="本地缓存严格有效期（秒，0 表示纯实时在线）")
    p_sign.add_argument("--ttl-hours", type=int, default=None, help="本地缓存严格有效期（小时）")
    p_sign.add_argument("--refresh-secs", type=int, default=None, help="后台轮询间隔（秒，默认沿用原值或 60）")
    p_sign.add_argument("--valid-days", type=int, default=None, help="策略签名有效期（天，默认沿用原值或 365）")
    p_sign.add_argument("--access-mode", choices=["blocklist", "allowlist"], default=None, help="设备访问模式")
    p_sign.add_argument("--block-device", action="append", default=[], help="封禁指定设备 ID (MK-...)")
    p_sign.add_argument("--allow-device", action="append", default=[], help="白名单放行指定设备 ID (MK-...)")
    p_sign.add_argument("--remove-device", action="append", default=[], help="移除指定设备规则 (MK-...)")
    p_sign.add_argument("--device-reason", type=str, default=None, help="单设备规则提示原因")
    p_sign.add_argument("--device-days", type=int, default=None, help="单设备规则有效天数")

    p_ver = sub.add_parser("verify", help="验证策略文件签名")
    p_ver.add_argument("--policy", default=str(DEFAULT_POLICY_PATH))
    p_ver.add_argument("--pub", default=str(DEFAULT_PUBKEY_PATH))

    p_st = sub.add_parser("status", help="查看当前策略内容")
    p_st.add_argument("--policy", default=str(DEFAULT_POLICY_PATH))

    args = parser.parse_args()
    handlers = {
        "selftest": cmd_selftest,
        "keygen": cmd_keygen,
        "sign": cmd_sign,
        "verify": cmd_verify,
        "status": cmd_status,
    }
    return handlers[args.cmd](args)


if __name__ == "__main__":
    raise SystemExit(main())
