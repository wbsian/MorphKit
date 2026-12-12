#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2025-2026 Seyud
# Modified by sian (2026) for MorphKit

"""MorphKit 本地管理员策略控制台服务（仅监听 127.0.0.1，零第三方依赖）。"""

from __future__ import annotations

import argparse
import json
import os
import secrets
import socket
import subprocess
import sys
import time
import webbrowser
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

TOOLS_DIR = Path(__file__).resolve().parent
REPO_ROOT = TOOLS_DIR.parent
if str(TOOLS_DIR) not in sys.path:
    sys.path.insert(0, str(TOOLS_DIR))

import policy_admin  # noqa: E402

POLICY_PATH = REPO_ROOT / "policy" / "control.json"
PUBKEY_PATH = REPO_ROOT / "policy" / "pubkey.hex"
KEY_PATH = REPO_ROOT.parent / "morphkit-admin-private.key"
DEVICES_META_PATH = REPO_ROOT.parent / "morphkit-admin-devices.json"
UI_HTML_PATH = TOOLS_DIR / "admin_ui.html"


def _run_git(*args: str) -> tuple[int, str]:
    proc = subprocess.run(
        ["git", *args],
        cwd=REPO_ROOT,
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    out = (proc.stdout + "\n" + proc.stderr).strip()
    return proc.returncode, out


def _load_devices_meta() -> dict[str, Any]:
    if not DEVICES_META_PATH.exists():
        return {}
    try:
        data = json.loads(DEVICES_META_PATH.read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except Exception:
        return {}


def _save_devices_meta(meta: dict[str, Any]) -> None:
    tmp_path = DEVICES_META_PATH.with_suffix(".json.tmp")
    tmp_path.write_text(
        json.dumps(meta, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    os.replace(tmp_path, DEVICES_META_PATH)


def build_state_snapshot() -> dict[str, Any]:
    payload = policy_admin.load_existing_payload(POLICY_PATH)
    pubkey_hex = PUBKEY_PATH.read_text(encoding="utf-8").strip() if PUBKEY_PATH.exists() else ""
    sig_valid = False
    if POLICY_PATH.exists() and pubkey_hex:
        try:
            env = json.loads(POLICY_PATH.read_text(encoding="utf-8"))
            sig_valid = policy_admin.ed25519_verify(
                policy_admin._canonical_sign_bytes(env["payload"]),
                bytes.fromhex(env["sig"]),
                bytes.fromhex(pubkey_hex),
            )
        except Exception:
            sig_valid = False

    key_present = KEY_PATH.exists()
    key_matches_pubkey = False
    if key_present and pubkey_hex:
        try:
            sk = bytes.fromhex(KEY_PATH.read_text(encoding="utf-8").strip())
            key_matches_pubkey = policy_admin.ed25519_publickey(sk).hex() == pubkey_hex.lower()
        except Exception:
            key_matches_pubkey = False

    _, branch = _run_git("branch", "--show-current")
    _, status_out = _run_git("status", "--short")

    return {
        "payload": payload,
        "sig_valid": sig_valid,
        "pubkey_hex": pubkey_hex,
        "key_present": key_present,
        "key_matches_pubkey": key_matches_pubkey,
        "key_path": str(KEY_PATH),
        "devices_meta": _load_devices_meta(),
        "git_branch": branch.strip(),
        "git_dirty": bool(status_out.strip()),
    }


def make_handler(csrf_token: str) -> type[BaseHTTPRequestHandler]:
    class AdminHandler(BaseHTTPRequestHandler):
        def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
            return

        def _send_json(self, status: int, data: Any) -> None:
            raw = json.dumps(data, ensure_ascii=False).encode("utf-8")
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)

        def _read_json(self) -> Any:
            length = int(self.headers.get("Content-Length", "0"))
            raw = self.rfile.read(length) if length > 0 else b"{}"
            return json.loads(raw.decode("utf-8"))

        def _check_csrf(self) -> bool:
            return self.headers.get("X-Admin-Token", "") == csrf_token

        def do_GET(self) -> None:  # noqa: N802
            if self.path == "/" or self.path.startswith("/?"):
                html = UI_HTML_PATH.read_text(encoding="utf-8")
                html = html.replace("__MORPHKIT_CSRF_TOKEN__", csrf_token)
                raw = html.encode("utf-8")
                self.send_response(HTTPStatus.OK)
                self.send_header("Content-Type", "text/html; charset=utf-8")
                self.send_header("Cache-Control", "no-store")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return

            if self.path == "/api/state":
                self._send_json(HTTPStatus.OK, build_state_snapshot())
                return

            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

        def do_POST(self) -> None:  # noqa: N802
            if not self._check_csrf():
                self._send_json(HTTPStatus.FORBIDDEN, {"error": "Invalid CSRF token"})
                return

            if self.path == "/api/hash-device":
                try:
                    body = self._read_json()
                    device_id = str(body.get("device_id", "")).strip().upper()
                    if not device_id:
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": "device_id is required"})
                        return
                    self._send_json(
                        HTTPStatus.OK,
                        {"device_id": device_id, "device_hash": policy_admin.hash_device_id(device_id)},
                    )
                except Exception as exc:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return

            if self.path == "/api/hash-devices":
                try:
                    body = self._read_json()
                    items = body.get("items")
                    if not isinstance(items, list):
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": "items must be list"})
                        return
                    results = []
                    for item in items:
                        if not isinstance(item, dict):
                            continue
                        dev_id = str(item.get("device_id", "")).strip().upper()
                        if not dev_id:
                            continue
                        results.append({
                            "device_id": dev_id,
                            "note": str(item.get("note", "")).strip(),
                            "device_hash": policy_admin.hash_device_id(dev_id),
                        })
                    self._send_json(HTTPStatus.OK, {"items": results})
                except Exception as exc:
                    self._send_json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})
                return

            if self.path == "/api/devices/save":
                try:
                    body = self._read_json()
                    devices_meta = body.get("devices_meta")
                    if not isinstance(devices_meta, dict):
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": "devices_meta must be object"})
                        return
                    _save_devices_meta(devices_meta)
                    self._send_json(HTTPStatus.OK, {"ok": True, "devices_meta": _load_devices_meta()})
                except Exception as exc:
                    self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})
                return

            if self.path == "/api/publish":
                try:
                    body = self._read_json()
                    payload = body.get("payload")
                    if not isinstance(payload, dict):
                        self._send_json(HTTPStatus.BAD_REQUEST, {"error": "payload must be object"})
                        return
                    devices_meta = body.get("devices_meta")
                    if isinstance(devices_meta, dict):
                        _save_devices_meta(devices_meta)

                    signed = policy_admin.sign_policy_dict(payload, KEY_PATH, POLICY_PATH)
                    logs: list[str] = [
                        f"已签名 policy/control.json (seq={signed['seq']}, ttl={signed['cache_ttl_secs']}s)"
                    ]
                    pushed = False
                    if body.get("push"):
                        rc, add_out = _run_git("add", "policy/control.json")
                        if rc != 0:
                            raise RuntimeError(f"git add 失败: {add_out}")
                        msg = str(body.get("commit_message") or "").strip() or (
                            f"chore(policy): update seq {signed['seq']}"
                        )
                        rc, commit_out = _run_git("commit", "--only", "policy/control.json", "-m", msg)
                        if rc != 0 and "nothing to commit" not in commit_out.lower():
                            raise RuntimeError(f"git commit 失败: {commit_out}")
                        logs.append(commit_out)
                        rc, push_out = _run_git("-c", "credential.interactive=false", "push", "origin", "main")
                        if rc != 0:
                            raise RuntimeError(f"git push 失败: {push_out}")
                        logs.append(push_out or "git push origin main 成功")
                        pushed = True

                    self._send_json(
                        HTTPStatus.OK,
                        {
                            "ok": True,
                            "pushed": pushed,
                            "logs": logs,
                            "state": build_state_snapshot(),
                            "timestamp": int(time.time()),
                        },
                    )
                except Exception as exc:
                    self._send_json(HTTPStatus.INTERNAL_SERVER_ERROR, {"error": str(exc)})
                return

            self._send_json(HTTPStatus.NOT_FOUND, {"error": "Not found"})

    return AdminHandler


class ExclusiveThreadingHTTPServer(ThreadingHTTPServer):
    allow_reuse_address = False

    def server_bind(self) -> None:
        if hasattr(socket, "SO_EXCLUSIVEADDRUSE"):
            self.socket.setsockopt(socket.SOL_SOCKET, socket.SO_EXCLUSIVEADDRUSE, 1)
        super().server_bind()


def main() -> int:
    parser = argparse.ArgumentParser(description="MorphKit 本地管理员策略控制台")
    parser.add_argument("--port", type=int, default=18420)
    parser.add_argument("--no-browser", action="store_true")
    args = parser.parse_args()

    token = secrets.token_hex(24)
    handler = make_handler(token)
    try:
        server = ExclusiveThreadingHTTPServer(("127.0.0.1", args.port), handler)
    except OSError:
        server = ExclusiveThreadingHTTPServer(("127.0.0.1", 0), handler)

    actual_port = server.server_address[1]
    url = f"http://127.0.0.1:{actual_port}/"
    print(f"MorphKit Admin Console 已启动: {url}")
    if not args.no_browser:
        webbrowser.open(url)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n已关闭 MorphKit Admin Console")
    finally:
        server.server_close()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
