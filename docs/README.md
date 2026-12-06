**简体中文** | [English](en/README.md) | [Türkçe](tr/README.md)

# MorphKit

<img src="logo.png" width="88" alt="MorphKit logo">

基于 **Zygisk** 的 Android 进程级设备身份与系统属性伪装模块（COW 零驻留 · Material 3 原生 WebUI），由 **sian** 基于 [Seyud/device_faker](https://github.com/Seyud/device_faker) 修改维护。

[![Release](https://img.shields.io/github/v/release/wbsian/MorphKit?logo=github&label=Release)](https://github.com/wbsian/MorphKit/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/wbsian/MorphKit/total?logo=github&color=2b5ea7&label=Downloads)](https://github.com/wbsian/MorphKit/releases)
[![Language](https://img.shields.io/badge/Core-Rust-orange?logo=rust)](https://www.rust-lang.org/)
[![Build](https://img.shields.io/github/actions/workflow/status/wbsian/MorphKit/build.yml?branch=main&logo=githubactions&label=Build)](https://github.com/wbsian/MorphKit/actions/workflows/build.yml)
[![License](https://img.shields.io/github/license/wbsian/MorphKit?color=green)](../LICENSE)

> 同系列 iOS 版本：[**MorphKit-iOS**](https://github.com/wbsian/MorphKit-iOS)（适用于 iOS 15–16 Rootless 越狱 / Dopamine / ElleKit）

## 特性

- **按应用隔离**：为每个应用独立配置设备信息，仅对目标应用生效，不影响系统与其他应用
- **统一执行流**：自动调度 JNI `Build` 字段覆写、COW 属性伪装、Companion `resetprop` 与动态 DPI
- **COW 属性引擎**：通过进程私有 `prop_area` 副本修改系统属性，写入完成即卸载，模块零驻留
- **模板与批量绑定**：支持多机型模板管理与多包名一键绑定，默认空白配置，不预置无关应用规则
- **热重载生效**：修改配置后仅需重启对应应用即可生效，无需重启系统
- **Material 3 WebUI**：基于 Material Design 3 钴蓝色调层级设计，原生适配 KernelSU / SukiSU / APatch WebUI

## WebUI 功能

- **模板管理**：创建、编辑、删除与导入导出机型模板，支持在线模板库检索、查看完整设备参数并一键导入
- **应用管理**：查看已安装应用（含多用户分身）与伪装状态，支持绑定模板、独立覆写字段及一键清理应用本地数据
- **模块设置**：深浅色主题与多语言切换、ZIP 属性包转换、调试日志开关与一键重置配置

## 安装与使用

1. 前往本仓库 [**Releases**](https://github.com/wbsian/MorphKit/releases/latest) 页面下载最新的模块压缩包（开发构建也可在 [Actions](https://github.com/wbsian/MorphKit/actions/workflows/build.yml) 获取）。
2. 在 **KernelSU / SukiSU / APatch / Magisk（需开启 Zygisk / ZygiskNext / ReZygisk）** 中刷入该 `.zip` 并重启设备。
3. 打开对应管理器的 **MorphKit WebUI**，在「模板」页导入或创建机型模板，在「应用」页为目标 App 绑定模板或自定义字段。
4. 彻底关闭并重新打开目标 App 即可生效。

## 配置说明

详细字段说明请参考 [配置文档](CONFIG.md)。

配置文件位于 `/data/adb/morph_kit/config/config.toml`（TOML 格式），修改后重启目标应用即可生效。

## 致谢

本项目基于以下开源项目开发与演进，感谢原作者的贡献：

- [Seyud/device_faker](https://github.com/Seyud/device_faker) - 上游核心引擎与基础架构
- [zygisk-dump-dex](https://github.com/ri-char/zygisk-dump-dex) - Rust 开发 Zygisk 模块的原型参考
- [zygisk-api-rs](https://github.com/rmnscnce/zygisk-api-rs) - Zygisk API 的 Rust 依赖支持
- [MiPushZygisk](https://github.com/wushidia/MiPushZygisk) - Zygisk 机型伪装方案参考

## 许可与二次分发

本项目以 **GPL-3.0-or-later** 发布，原项目 `Copyright (c) 2025-2026 Seyud`，衍生修改由 **sian** 维护。完整条款见 [LICENSE](../LICENSE) 与 [NOTICES](../NOTICES)。

二次修改与分发需遵守 GPL-3.0 协议要求：

- 保留原有版权声明、`LICENSE` 与 `NOTICES`，并注明修改内容
- 分发编译产物（模块 `.zip` 或 `.so`）时，同步提供对应版本的完整源码
- 衍生作品同样以 GPL-3.0-or-later 开源发布
