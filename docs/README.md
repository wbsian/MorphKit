<div align="center">

<img src="../module/webui-icon.png" width="92" alt="MorphKit logo">

# MorphKit

基于 **Zygisk** 的 Android 进程级设备身份与系统属性伪装模块（COW 零驻留 · Material 3 原生 WebUI）<br>
由 **sian** 基于 [Seyud/device_faker](https://github.com/Seyud/device_faker) 修改维护

**简体中文** | [English](en/README.md) | [Türkçe](tr/README.md)

[![Release](https://img.shields.io/github/v/release/wbsian/MorphKit?style=flat-square&logo=github&label=Release&color=2b5ea7)](https://github.com/wbsian/MorphKit/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/wbsian/MorphKit/total?style=flat-square&logo=github&label=Downloads&color=2b5ea7)](https://github.com/wbsian/MorphKit/releases)
[![Android](https://img.shields.io/badge/Android-10%E2%80%9317%20Zygisk-3DDC84?style=flat-square&logo=android&logoColor=white)](https://github.com/wbsian/MorphKit/releases)
[![Core](https://img.shields.io/badge/Core-Rust-000000?style=flat-square&logo=rust&logoColor=white)](https://www.rust-lang.org/)
[![Build](https://img.shields.io/github/actions/workflow/status/wbsian/MorphKit/build.yml?branch=main&style=flat-square&logo=githubactions&label=Build)](https://github.com/wbsian/MorphKit/actions/workflows/build.yml)
[![License](https://img.shields.io/github/license/wbsian/MorphKit?style=flat-square&color=green)](../LICENSE)

</div>

> 同系列 iOS 版本：[**MorphKit-iOS**](https://github.com/wbsian/MorphKit-iOS)（适用于 iOS 15–16 Rootless 越狱 / Dopamine / palera1n + ElleKit）

## 核心特性

- **按应用精准隔离**：按包名（支持 `@userId` 多用户 / 应用分身维度）单独配置设备身份，未命中的应用直接跳过并卸载模块，零侵入
- **统一执行流，无需选模式**：自动协同调度 JNI `Build` 字段覆写、COW 进程私有属性区伪造、Companion `resetprop` 与动态 DPI
- **COW 匿名属性引擎**：在目标进程私有匿名副本中改写系统属性，写入完成即卸载模块并回收临时缓冲，不留 `rw-p` 映射指纹、零驻留、不生成本机不存在的幽灵属性
- **多包并发与多进程会话门控**：Companion 按包独立维护会话表与多进程生命周期（后台冷启动不抢占前台伪装、辅助进程退出不误撤主进程），完整兼容 Android 10–17 与多用户分身前台识别
- **多模板与默认空白配置**：不预置无关应用或游戏包名，支持模板批量绑定多包名、按配置文件书写顺序确定命中优先级，修改或删除配置后实时热重载，重启目标 App 即刻生效
- **Material 3 原生 WebUI**：钴蓝色调 Material Design 3 界面，半透明磨砂顶/底栏与 Tonal 色阶卡片，原生接入 KernelSU `pm`/`io` 接口（零 shell fork），完整保留 `hide_maps`、`sdk_int = "__DELETE__"` 等高级配置
- **内置全量离线机型库**：预置 916 款主流机型模板（支持分类、品牌筛选、0ms 即时搜索与已导入标记），无需联网即可秒开导入，彻底移除在线请求依赖
- **管理员远程策略与防篡改**：支持离线 Ed25519 签名控制链路（远程全局启停、版本门控、特性开关与远程公告），编译期混淆公钥与多镜像地址并防回放 `seq`
- **配置可靠性保护**：配置加载运行时结构校验、写入前临时文件回读验证、备份恢复常驻提示与防覆盖锁、新建重名/空模板拦截及完整 TOML 顺序保持

## 引擎层级与伪装能力

| 层级 | 实现机制 | 作用范围与说明 |
| :--- | :--- | :--- |
| **Java / JNI 层** | `android.os.Build` 字段覆写 | 覆写 `MANUFACTURER`、`BRAND`、`MODEL`、`DEVICE`、`PRODUCT`、`HARDWARE`、`BOARD`、`SOC_MODEL`（API 31+ 按需探测）、`FINGERPRINT`、`ID`、`DISPLAY` 与 `*_FOR_ATTESTATION` 等 |
| **Native 属性层** | 进程私有 COW `prop_area` 副本 | 覆盖 `ro.*` 系统属性（含 app 域不可读属性区进程内合成），支持 `custom_props` 自定义键值、`hide_maps` 映射清理与 `__DELETE__` 删除指令 |
| **Companion 协同** | 前台 TOP 门控 + `resetprop` | 支持多包会话管理、干净基线采样与自动恢复，适配 Android 10–17（含多窗口 / 小窗与多用户分身） |
| **显示参数** | 动态 DPI | 支持按应用独立指定屏幕密度（120–640），切出应用自动恢复原始设置 |
| **多用户隔离** | `pkg@userId` 精确匹配 | 独立区分主空间（`@0`）与工作资料 / 应用分身（如 `@999`） |

## WebUI 功能一览

- **状态概览**：展示模块版本、构建标识、核心能力标签及已伪装应用 / 模板统计，支持远程公告横幅、实时策略状态徽章与一键同步触发、模块内检查更新（SHA-256 校验 + 一键刷入），以及异常/备份恢复态全局顶部保护横幅
- **模板管理**：新建、编辑、删除与 TOML 顺序保持导入导出机型模板；内置 916 款全量离线机型库（分类/品牌筛选、0ms 即时搜索、已导入标记与一键覆盖导入）；自动检测多模板重复包名冲突
- **应用管理**：展示已安装应用（含系统应用与多用户分身）及当前生效范围；支持绑定模板、单应用独立覆写字段与一键清理目标应用本地数据
- **模块设置**：深浅色主题与多语言切换、纯前端旧模块 ZIP / `system.prop` 模板转换、调试日志开关与一键重置配置

## 安装与使用

1. 前往本仓库 [**Releases**](https://github.com/wbsian/MorphKit/releases/latest) 页面下载最新版本的 `MorphKit-v1.2.3-release.zip`（开发构建也可在 [Actions](https://github.com/wbsian/MorphKit/actions/workflows/build.yml) 获取）。
2. 在 **KernelSU / SukiSU / APatch / Magisk（需开启 ZygiskNext / ReZygisk）** 中刷入模块压缩包并重启设备。
3. 在管理器中打开 **MorphKit WebUI**：
   - 在 **模板** 页从内置机型库导入或新建机型模板；
   - 在 **应用** 页选择目标 App，绑定模板或自定义字段。
4. 彻底停止并重新打开目标 App 即可生效（无需重启系统）。

## 配置速览

- **配置文件路径**：`/data/adb/morph_kit/config/config.toml`（TOML 格式，应用启动时热加载）
- **调试日志路径**：`/data/adb/morph_kit/logs/morph_kit.log`（仅在 `debug = true` 时按需创建与写入，日常建议保持关闭）
- **匹配优先级**：`[[apps]] 直接配置 > 模板 packages 列表（按书写顺序） > 全局默认值`

```toml
debug = false
default_force_denylist_unmount = false

[templates.xiaomi_15_pro]
packages = [
  "com.example.app",       # 主空间 + 所有未单独配置的分身
  "com.example.app@999",   # 仅作用于 userId=999 分身
]
manufacturer = "Xiaomi"
brand = "Xiaomi"
model = "2509FPN0BC"
device = "haotian"
```

更多字段详解、自定义属性与 `__DELETE__` 规则请查阅 [完整配置文档](CONFIG.md)，版本演进记录请查阅 [更新日志](CHANGELOG.md)。

## 维护与开发工具

- `tools/sync_templates.py`：一键同步上游模板库到离线 `builtinTemplates.json`
- `tools/policy_admin.py`：离线 Ed25519 策略签名与验签工具
- `tools/启动管理后台.bat`：本地管理员策略与设备列表可视化控制台
- `cd webui && npm test`：运行自动化回归测试

## 常见问题

- **修改配置后没有生效？**
  配置在目标应用冷启动时读取，保存后请先彻底强行停止目标应用，再重新打开。
- **主应用和分身（双开）如何套用不同机型？**
  裸包名 `com.example.app` 同时作为 user 0 配置与所有分身的默认回退；若只想作用于主空间请写 `com.example.app@0`，分身单独写 `com.example.app@999`。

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
