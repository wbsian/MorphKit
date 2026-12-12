# 📝更新日志

## ⬆️[MorphKit v1.2.3] - 2026-12-12
- **双层模块内更新系统**：支持 Root 管理器原生 `updateJson` 增量检测与 WebUI 内置更新器（并发多源检查、SHA-256 完整性校验、自动识别 `ksud` / `apd` / `magisk` 一键刷入并自动保留配置、以及 `version_blocked` 锁屏页直接升级）
- **WebUI、Companion 与管理后台稳定性修复**：修复重复设备 ID 展示、0 秒实时模式重校验闪锁、镜像缓存穿透与 512 KB 上限、管理后台白名单解封/仅哈希编辑/Windows 端口双绑定冲突及 `.bat` 启动编码问题

## ⬆️[MorphKit v1.2.2] - 2026-12-12
- **设备列表快速控制中心**：管理后台新增持久化设备名录（支持批量导入、状态筛选、一键「封禁并推送 / 解封并推送」与单设备专属公告/功能禁用）
- **0 秒实时模式与解锁稳定性修复**：修复解锁后页面宽度/底栏滑块未重测、断网闪现解锁及 0 秒模式下前台切换误判过期问题

## ⬆️[MorphKit v1.2.1] - 2026-12-12
- **单设备精准管控**：Companion 生成本机专属设备 ID（`MK-XXXXXXXXXXXXXXXX`），支持黑名单封禁、白名单授权、单设备有效期/功能禁用及 WebUI 一键复制
- **WebUI 强制门禁锁屏**：策略未通过、断网或设备被封禁时全屏锁定配置界面与保存入口，仅保留设备 ID 复制与「立即联网验证」
- **0 秒纯实时在线模式**：支持 `--ttl-secs 0`（断网即锁）与 `--ttl-secs 60` 等任意秒级宽限，并配套本地可视化管理后台（`tools/启动管理后台.bat`）

## ⬆️[MorphKit v1.2.0] - 2026-12-12
- **内置全量离线机型库**：预置 916 款机型模板（支持分类、品牌筛选与 0ms 秒搜），彻底移除在线请求依赖，无网即可秒开导入
- **管理员远程控制与 Ed25519 防夺权**：新增管理员离线 Ed25519 签名控制链路（支持远程全局启停、版本门控、特性开关与远程公告），公钥与镜像地址在编译期混淆校验并防回放 `seq`
- **WebUI 公告与策略状态卡**：状态页新增远程公告横幅、实时策略状态徽章与一键同步触发入口
- **配置可靠性与自动化回归测试**：新增配置运行时结构校验、写入前临时文件回读验证、备份恢复常驻提示与防覆盖锁、新建重名/空模板拦截、完整 TOML 顺序保持及 7 组自动化回归测试

## ⬆️[MorphKit v1.1.1] - 2026-12-11

### ⚡ 性能优化与代码精简
- 🚀 Companion `backup_properties` 批量采样：对 `sys_prop::get` 未命中的 key 合并为单次 `getprop` 快照，消除逐属性 fork 延迟
- 🔧 `apply_props_batch` / `restore_props_batch` / `restore_properties` 每批仅初始化一次 `ResetProp`，并仅对实际产生 long buffer 孤儿或删除的上下文按需执行 `rebuild_all_contexts`
- 📱 WebUI `loadInstalledApps` 支持 `packageType: 'all'` 单次加载与用户/系统应用并行拉取，并发执行 `resolvePackagesInfo`
- 📦 Vite 启用 `es2022` 目标与 `vendor` / `ui` `manualChunks` 分包（产物体积降至 ~703.5 KB）
- 🧹 移除 `website/` 文档站、精简 `BaseSelect.vue`（改用 `<el-select>`）、`useOverscrollBounce.ts`（恢复 WebView 原生滚动）、`ksu.ts` 旧版多用户 shell fork 链与 `build_webui.py`（总精简 5,200+ 行，100% 保留运行时功能）
- ⚙️ GitHub Actions 接入 `Swatinem/rust-cache@v2` 与 `taiki-e/install-action@v2` (`cargo-ndk`)，`xtask` 在 `webui/node_modules` 已存在时跳过重复 `npm install`

## ⬆️[MorphKit v1.1.0] - 2026-12-07

### 🐛 核心与 Companion 修复
- 🛡️ 修复 `PropBackend` 内存扫描未校验读权限与 `pa_off` 越界读导致的 `SIGSEGV` 风险
- 🧠 修复 COW `open_area` 头部未预检可能误 `munmap` bionic 属性区、临时 `serial_pa` 泄漏 `rw-p` 区域、`seal_area_clones` 反向退回 `rw-p` 及 `anon_vma_name_is` 遇 `vma_merge` 误判
- 🙈 修复 `hide_maps` 卸载前未清零 `ContextNode::prop_area_` 与整行匹配误伤问题
- 📱 修复 Android 10/11（API < 31）伪装 `soc_model` 触发 `NoSuchFieldError` 中断后续 `Build` 字段的问题
- 👥 修复多用户 / 应用分身（`@userId`）前台 UID 识别失效与 Android 10 `IUidObserver` ABI 兼容问题
- 🔄 重构 Companion 会话为多包 `SessionTable` + 多进程 `pids` 追踪，修复后台冷启动抢占前台会话、辅助进程退出误撤主进程、`SESSION_WAKE_FD` 复用竞态及全局 `waitpid(-1)` 抢收子进程问题
- ⚙️ 修复 `config.toml` 删除不清空旧 spec、`"__DELETE__"` 串染 `device`、日志默认误开与文件删除后不续写问题

### 🎨 WebUI 修复与界面优化
- 💾 修复 WebUI 保存时静默丢弃 `hide_maps`、`default_hide_maps` 与 `sdk_int = "__DELETE__"` 的问题
- 🧩 修复模板编辑取消污染状态、`pkg@0` 误删分身回退裸键、在线模板超时阻断重试/缓存频繁失效、覆盖导入残留旧字段及系统应用误显「未安装」
- 🧹 精简 9 项冗余/未使用前端依赖（移除 `simple-icons`、`@chenglou/pretext`、`@element-plus/icons-vue`、`@emnapi/*` 等）
- ✨ 统一 Material 3 钴蓝视觉规范：磨砂吸顶顶栏与胶囊底栏、Tonal 状态标签、统一圆角层级与无障碍焦点支持
- 📦 修复安装脚本 `chooseport` 被非音量事件打断及打包脚本 CRLF / `.so` 检查问题

## ⬆️[v1.6.0 → v1.7.0] - 2026-11-09

### 🆕 新功能
- 🩺 app 域不可读的属性区也能伪装
- 🚀 WebUI 接入 KernelSU pm/io 接口，包枚举与文件读写全程零 shell fork
- 🔄 模板转换改纯前端，直接导入旧模块 ZIP / system.prop，无需 CLI 与临时文件
- 🎯 在线模板库支持按模板描述搜索，一次拉取聚合文件替代逐文件请求
- 🧩 补齐 custom_props 显式指令与 __DELETE__（soc_model / android_version 删族、sdk_int 可删除）
- 🪟 前台应用检测改用 TOP 集合，多窗口 / 小窗下不再误识别
- 🏷️ 日志新增版本 banner（版本号 + git hash + 构建时间）

### 🐛 修复
- 🛡️ 修复因 Zygisk Next 1.5.3 的 sepolicy.rule 大改导致读不到配置伪装全部失效（配置改由 companion 读取）
- 🎲 修复多模板声明同一包名时机型随机（命中改为 config 书写顺序，WebUI 提示争用）
- 🇨🇳 修复中文设备安装文案显示英文
- 🔍 修复 WebUI 分身配置解析错位、编辑分身会误删主应用条目
- 🧹 修复同一应用实例重复显示与「已配置」误判，并标注配置作用范围
- 🕵️ 属性区副本改为匿名映射伪装
- 🧪 修复 hybrid 模式冷启动窗口内属性未生效（companion_resetprop 也跑进程内 COW）

### ⚡ 改进
- 🏎️ companion 读取属性零 fork —— 存在性判定与备份直接查属性区
- 👻 属性写入「本机不存在就不写」，不再留下可枚举的幽灵属性
- 📦 模块不再打包 device_faker_cli，安装包体积减小
- 🧱 cow_props 拆分为 11 个模块，职责分层便于维护
- ⬆️ 依赖全量升级：rsbinder 0.11、WebUI 依赖 20+ 项、CI 升 NDK r30

## ⬆️[v1.5.0 → v1.6.0] - 2026-09-26

### 🆕 新功能
- 🏷️ Build层新增 Build.BOARD / Build.SOC_MODEL 伪装
- 📅 新增 security_patch 安全补丁日期伪装字段
- 🆔 新增 display_id / incremental 专用伪装字段
- 📐 新增按应用 DPI 伪装支持
- ✏️ WebUI 自定义属性伪装开放编辑
- 📦 安装脚本 Zygisk 检测兼容独特 Zygisk 实现
- 🔗 关注模块弹窗新增官网入口

### 🐛 修复
- 🔄 修复前台门控两类失效 — 应用首启竞态与 packages.list 快照过期
- 🌐 修复在线模板库大量加载失败
- 🧹 修复开关改回默认后键值残留问题
- 🎯 修复多开包名「已配置」状态误判
- 🔒 属性区改用进程私有副本，消除 maps 中的 rw-p 指纹
- ⏱️ 切后台恢复提速至 0.5 秒

### ⚡ 改进
- 🏎️ 长属性值支持原地更新，无需删除重建
- 🤖 rsbinder 升级至 0.10，适配 Android 10~17
- 🗑️ 移除 CPU 伪装功能
- 🔇 非 debug 模式下模块与 companion 完全静默
- 🚀 WebUI 首屏路径瘦身与应用列表性能优化
- 💾 安装脚本默认保留已有配置

## ⬆️[v1.4.0 → v1.5.0] - 2026-08-01

### 🆕 新功能
- 🌍 新增土耳其语翻译
- 🧬 新增CPU伪装能力
- 👥 WebUI应用页支持显示多用户应用
- 📦 安装脚本新增Zygisk检测与中英双语自动切换
- 🔒 新增COW属性伪造引擎 — 替代full模式，per-process隔离零驻留
- 🔄 companion_resetprop 开关替代 resetprop 模式
- 🏷️ Build层新增 Build.HARDWARE 伪装

### ⚡ 改进
- ⚡ 优化模块底层性能（by @Tools-cx-app）
- 👆 WebUI支持侧滑返回逐级导航
- 🎬 优化WebUI页面衔接动画
- 🏗️ 日志系统重构
- 🎨 优化WebUI样式
- 📦 更新WebUI构建依赖
- 🏗️ 移除WebUI-X API，采用纯KernelSU WebUI API
- 🏎️ resetprop 启用 skip_svc 直写 + 属性区压缩
- 🏗️ 移除模式区分 — 统一为COW + companion唯一执行流
- 🔄 companion resetprop 恢复机制重构优化

## ⬆️[v1.3.5 → v1.4.0] - 2026-05-02

### 🆕 新功能
- 🖥️ WebUI应用页支持系统应用显示切换
- 🌐 WebUI加入在线模板GitHub源
- 🏷️ 为三种模式补充 build_id 与 Build.ID 伪装支持
- 📥 WebUI模板页新增导入/导出工具与本机模板导出功能
- 📤 WebUI模板页模板卡片添加导出按钮
- 👆 WebUI支持左右滑动切换页面
- ✏️ WebUI模板页支持编辑已存在模板名称

### 🐛 修复
- 🧹 修复WebUI模板编辑页清空部分字段后旧值残留问题
- 🔄 修复resetprop模式自定义属性伪装会话在前后台切换时的状态同步问题

### ⚡ 改进
- 🔗 更新适配jni 0.22 API
- ⚡ 大幅优化WebUI页面切换性能
- 🏎️ 优化WebUI应用列表加载性能
- 🏗️ 重构WebUI在线模板库全链路
- 📏 使用最前沿Web技术 pretext 优化WebUI在线模板虚拟列表文本高度测量
- 🚀 优化WebUI首屏切页响应
- 🎬 添加WebUI页面切换动画
- 🦀 将外部调用resetprop二进制重构为内置Rust库（by @Tools-cx-app）
- 💾 改进配置文件备份格式

## ⬆️[v1.3.0 → v1.3.5] - 2026-03-20

### 🆕 新功能
- 👁️ WebUI主页添加关注模块

### 🐛 修复
- 🔧 修复新版本Android System WebView渲染逻辑改变导致的WebUI无法滑动
- 🔧 修复旧版本Android System WebView不支持ES2022标准无法解析配置

### ⚡ 改进
- 🏗️ 使用xtask替换python脚本进行核心编译（by @Tools-cx-app）
- 🌐 WebUI优化在线模板库加载，增加wget加载方式并实现重试机制
- 🎨 优化WebUI应用配置编辑界面交互
- ⚡ 优化WebUI应用列表加载显示
- 📋 完善WebUI配置读取解析与编辑保存

## ⬆️[v1.2.0 → v1.3.0] - 2026-01-22

### 🆕 新功能
- 📦 WebUI支持显示未安装但已配置的包名
- 🏷️ WebUI在线模板库新增品牌分类
- 🤖 新增Android版本伪装和自定义属性功能
- 🔍 添加模板搜索功能
- 👥 WebUI支持显示区分多用户包名

### ⚡ 改进
- 🎨 优化WebUI样式及布局
- ⚡ 优化WebUI应用列表加载
- 🔧 characteristics 字段支持full模式
- 🔒 优化full模式__system_property_get 函数拦截
- 🔄 重构WebUI配置转换，支持直接选择

## ⬆️[v1.1.0 → v1.2.0] - 2025-12-17

### 🆕 新功能
- 🌐 WebUI添加在线模板库功能
- 🛠️ 添加CLI工具用于配置转换和在线模板加载
- 🔧 添加resetprop模式支持及characteristics属性
- 🌍 WebUI新增多语言支持
- 📋 添加FORCE_DENYLIST_UNMOUNT支持
- 👥 添加对多用户环境的配置支持

### ⚡ 改进
- 💾 安装脚本更改备份文件后缀为.bak以便于恢复
- 📱 WebUI适配KernelSU API 2.1.1以支持KernelSU 2.1.2及以上版本应用名称和图标显示
- 🎨 适配KernelSU WebUI沉浸标准
- 🌐 WebUI使用fetch API替代curl命令进行网络请求，提升兼容性
- 🏗️ 模块化架构重构Zygisk模块核心
- 🎨 优化WebUI显示和布局
- 🏗️ 重构WebUI模板页面为组件化结构
- 🔄 将C++ atexit实现迁移为Rust实现
- 📋 WebUI添加配置元数据支持

## ⬆️[v1.0.5 → v1.1.0] - 2025-11-09

### 🆕 新功能
- 🌐 新增WebUI界面，提供更友好的配置管理体验
- ⚙️ 安装脚本添加配置选择功能，支持个性化安装选项

### ⚡ 改进
- 🗺️ 优化配置字段属性映射逻辑，提升配置处理效率
- 📦 迁移到新的zygisk-api-rs库并更新依赖，兼容更多Zygisk实现
- 🔧 更新Rust edition至2024版本，利用最新语言特性
- 📚 优化配置文档结构，提升可读性和易用性

## ⬆️[v1.0.0 → v1.0.5] - 2025-11-04

### 🆕 新功能
- 📱 新增机型模板配置，便捷应用到多包名
- 🔄 新增lite和full双模式配置，满足不同使用场景
- 💾 新增模块安装备份配置机制，提升稳定性

### ⚡ 改进
- 🚀 优化核心性能和体积，运行更流畅
- 🧩 优化模块卸载逻辑，减少内存驻留时间
- 🎯 使用local_cxa_atexit_finalize_impl增强隐蔽性
