<div align="center">

<img src="../../module/webui-icon.png" width="92" alt="MorphKit logo">

# MorphKit

A **Zygisk**-based per-process Android device identity and system property spoofing module (Zero-Residency COW · Material 3 Native WebUI)<br>
Modified and maintained by **sian**, based on [Seyud/device_faker](https://github.com/Seyud/device_faker)

[简体中文](../README.md) | **English** | [Türkçe](../tr/README.md)

[![Release](https://img.shields.io/github/v/release/wbsian/MorphKit?style=flat-square&logo=github&label=Release&color=2b5ea7)](https://github.com/wbsian/MorphKit/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/wbsian/MorphKit/total?style=flat-square&logo=github&label=Downloads&color=2b5ea7)](https://github.com/wbsian/MorphKit/releases)
[![Android](https://img.shields.io/badge/Android-10%E2%80%9317%20Zygisk-3DDC84?style=flat-square&logo=android&logoColor=white)](https://github.com/wbsian/MorphKit/releases)
[![Core](https://img.shields.io/badge/Core-Rust-000000?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Build](https://img.shields.io/github/actions/workflow/status/wbsian/MorphKit/build.yml?branch=main&style=flat-square&logo=githubactions&label=Build)](https://github.com/wbsian/MorphKit/actions/workflows/build.yml)
[![License](https://img.shields.io/github/license/wbsian/MorphKit?style=flat-square&color=green)](../../LICENSE)

</div>

> Companion iOS edition: [**MorphKit-iOS**](https://github.com/wbsian/MorphKit-iOS) (for iOS 15–16 Rootless jailbreaks / Dopamine / palera1n + ElleKit)

## Key Features

- **Per-App Isolation**: Configure device profiles by package name (including `@userId` for Work Profile / Dual Apps). Unmatched apps skip spoofing and immediately unload the module.
- **Unified Execution Flow**: Automatically coordinates JNI `Build` overrides, process-private COW property spoofing, Companion `resetprop`, and per-app dynamic DPI without manual mode switches.
- **Zero-Residency COW Property Engine**: Modifies system properties inside process-private anonymous copies, reclaims temporary scratch mappings, and unloads on completion without leaving `rw-p` fingerprints or phantom properties.
- **Multi-Package & Multi-Process Companion**: Maintains an isolated per-package session table and tracks multiple live PIDs per app so background cold-starts never disrupt an active foreground spoof, with full Android 10–17 and multi-user foreground detection.
- **Blank Default & Hot Reload**: Ships with no hard-coded app/game packages; supports deterministic template priority by declaration order and live hot-reload on config edits or deletion.
- **Material 3 Native WebUI**: Cobalt-blue Material Design 3 interface with frosted top/bottom navigation and KernelSU `pm`/`io` native APIs (zero shell fork), preserving advanced fields such as `hide_maps` and `sdk_int = "__DELETE__"`.
- **Built-in Offline Template Library**: Pre-bundled with 916 device templates (category/brand chips, 0ms instant search, and imported badges), removing all online template network dependencies.
- **Admin Remote Policy & Anti-Tamper**: Offline Ed25519-signed policy enforcement (global kill switch, version gating, feature toggles, and announcements) with compile-time obfuscated pubkey/mirrors and anti-replay `seq`.
- **Config Reliability Protection**: Runtime config schema validation, temp-file readback verification before atomic replace, persistent backup-recovery protection banner, duplicate/empty template guards, and full TOML order preservation.

## Engine Layers

| Layer | Mechanism | Scope |
| :--- | :--- | :--- |
| **Java / JNI** | `android.os.Build` overrides | `MANUFACTURER`, `BRAND`, `MODEL`, `DEVICE`, `PRODUCT`, `HARDWARE`, `BOARD`, `SOC_MODEL` (probed on API 31+), `FINGERPRINT`, `ID`, `DISPLAY`, `*_FOR_ATTESTATION`, and `Build.VERSION.*` |
| **Native Props** | Process-private COW `prop_area` clones | Overrides `ro.*` properties (including in-process synthesis for app-unreadable contexts), `custom_props`, `hide_maps`, and `__DELETE__` |
| **Companion** | Foreground TOP gate + `resetprop` | Multi-package session state machine with clean baseline sampling and automatic restoration across Android 10–17 |
| **Display** | Dynamic DPI | Per-app screen density override (`120–640`), restored automatically when leaving the app |
| **Multi-User** | `pkg@userId` matching | Separates primary user (`@0`) from Work Profile / Dual Apps (e.g. `@999`) |

## Installation & Usage

1. Download the latest `MorphKit-v1.2.3-release.zip` from [**Releases**](https://github.com/wbsian/MorphKit/releases/latest) (development builds are also available in [Actions](https://github.com/wbsian/MorphKit/actions/workflows/build.yml)).
2. Flash the module zip in **KernelSU / SukiSU / APatch / Magisk (with ZygiskNext / ReZygisk)** and reboot.
3. Open **MorphKit WebUI** in your root manager to import from the built-in offline template library or create custom templates and bind target apps.
4. Force-stop and relaunch the target app for changes to take effect (no reboot required).

## Quick Configuration

- **Config path**: `/data/adb/morph_kit/config/config.toml`
- **Debug log path**: `/data/adb/morph_kit/logs/morph_kit.log` (created only when `debug = true`)
- **Precedence**: `[[apps]] direct config > template packages (in declaration order) > global defaults`

See [Configuration Guide](CONFIG.md) for full field reference and [Changelog](CHANGELOG.md) for release history.

## Acknowledgments

- [Seyud/device_faker](https://github.com/Seyud/device_faker) — Upstream core engine and architecture
- [zygisk-dump-dex](https://github.com/ri-char/zygisk-dump-dex) — Rust Zygisk module reference
- [zygisk-api-rs](https://github.com/rmnscnce/zygisk-api-rs) — Rust Zygisk API bindings
- [MiPushZygisk](https://github.com/wushidia/MiPushZygisk) — Zygisk spoofing reference

## License & Redistribution

Released under **GPL-3.0-or-later**, `Copyright (c) 2025-2026 Seyud`, with derivative modifications maintained by **sian**. See [LICENSE](../../LICENSE) and [NOTICES](../../NOTICES) for full terms.

- Retain existing copyright, `LICENSE`, and `NOTICES`, and document your changes.
- Distribute complete corresponding source code alongside any compiled `.zip` or `.so` binaries.
- License all derivative works under **GPL-3.0-or-later**.
