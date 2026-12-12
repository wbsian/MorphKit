<div align="center">

<img src="../../module/webui-icon.png" width="92" alt="MorphKit logo">

# MorphKit

**Zygisk** tabanlı, süreç düzeyinde Android cihaz kimliği ve sistem özelliği taklit modülü (Sıfır Kalıcılıklı COW · Material 3 Yerel WebUI)<br>
[Seyud/device_faker](https://github.com/Seyud/device_faker) temel alınarak **sian** tarafından geliştirilmekte ve sürdürülmektedir

[简体中文](../README.md) | [English](../en/README.md) | **Türkçe**

[![Release](https://img.shields.io/github/v/release/wbsian/MorphKit?style=flat-square&logo=github&label=Release&color=2b5ea7)](https://github.com/wbsian/MorphKit/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/wbsian/MorphKit/total?style=flat-square&logo=github&label=Downloads&color=2b5ea7)](https://github.com/wbsian/MorphKit/releases)
[![Android](https://img.shields.io/badge/Android-10%E2%80%9317%20Zygisk-3DDC84?style=flat-square&logo=android&logoColor=white)](https://github.com/wbsian/MorphKit/releases)
[![Core](https://img.shields.io/badge/Core-Rust-000000?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Build](https://img.shields.io/github/actions/workflow/status/wbsian/MorphKit/build.yml?branch=main&style=flat-square&logo=githubactions&label=Build)](https://github.com/wbsian/MorphKit/actions/workflows/build.yml)
[![License](https://img.shields.io/github/license/wbsian/MorphKit?style=flat-square&color=green)](../../LICENSE)

</div>

> Eşlik eden iOS sürümü: [**MorphKit-iOS**](https://github.com/wbsian/MorphKit-iOS) (iOS 15–16 Rootless jailbreak / Dopamine / palera1n + ElleKit)

## Temel Özellikler

- **Uygulama Bazında İzolasyon**: Paket adına göre (çoklu kullanıcı ve klon uygulamalar için `@userId` destekli) ayrı cihaz profilleri tanımlayın; eşleşmeyen uygulamalar modülü hemen kaldırır.
- **Birleşik Yürütme Akışı**: Mod seçimi gerektirmeden JNI `Build` alanlarını, COW süreç özel özellik kopyalarını, Companion `resetprop` ve dinamik DPI ayarlarını otomatik yönetir.
- **Sıfır Kalıcılıklı COW Motoru**: Sistem özelliklerini sürece özel anonim kopyalarda değiştirir, geçici tamponları temizler ve işlem bitince modülü kaldırır.
- **Çoklu Paket ve Süreç Destekli Companion**: Android 10–17, çoklu pencere ve çoklu kullanıcı klonlarında ön plan oturumlarını güvenle yönetir ve çıkışta sistem değerlerini geri yükler.
- **Material 3 Yerel WebUI**: KernelSU `pm`/`io` arayüzleriyle kabuk çatallamadan hızlı yönetim, yerleşik 916 cihaz şablonu kütüphanesi (0ms anlık arama) ve ZIP/`system.prop` dönüştürme desteği.
- **Uzaktan Politika ve Yapılandırma Koruması**: Ed25519 imzalı uzaktan politika denetimi, çalışma zamanı yapılandırma doğrulaması ve yedek kurtarma koruması.

## Kurulum ve Kullanım

1. [**Releases**](https://github.com/wbsian/MorphKit/releases/latest) sayfasından en güncel `MorphKit-v1.2.0-release.zip` paketini indirin.
2. **KernelSU / SukiSU / APatch / Magisk (ZygiskNext / ReZygisk etkin)** üzerinden modülü yükleyip cihazı yeniden başlatın.
3. **MorphKit WebUI** arayüzünden şablon içe aktarın ve hedef uygulamaları eşleştirin.
4. Değişikliklerin etkinleşmesi için hedef uygulamayı durdurup yeniden açın.

Yapılandırma yolu: `/data/adb/morph_kit/config/config.toml` — Ayrıntılı belgeler için [Configuration Guide](../en/CONFIG.md) sayfasına bakın.

## Teşekkürler

- [Seyud/device_faker](https://github.com/Seyud/device_faker)
- [zygisk-dump-dex](https://github.com/ri-char/zygisk-dump-dex)
- [zygisk-api-rs](https://github.com/rmnscnce/zygisk-api-rs)
- [MiPushZygisk](https://github.com/wushidia/MiPushZygisk)

## Lisans ve Yeniden Dağıtım

Bu proje **GPL-3.0-or-later** ile yayınlanmaktadır (`Copyright (c) 2025-2026 Seyud`, türev geliştirmeler **sian** tarafından sürdürülmektedir). Tam koşullar için [LICENSE](../../LICENSE) ve [NOTICES](../../NOTICES) dosyalarına bakın.
