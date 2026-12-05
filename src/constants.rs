// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Modified by sian (2026) for MorphKit
// Upstream Device Faker: https://github.com/Seyud/device_faker

//! 模块全局标识与路径常量，统一收敛避免各子模块硬编码漂移。

pub(crate) const MODULE_ID: &str = "morph_kit";
pub(crate) const MODULE_NAME: &str = "MorphKit";
pub(crate) const UPSTREAM_REPO_URL: &str = "https://github.com/Seyud/device_faker";

pub(crate) const DATA_DIR: &str = "/data/adb/morph_kit";
pub(crate) const CONFIG_DIR: &str = "/data/adb/morph_kit/config";
pub(crate) const CONFIG_PATH: &str = "/data/adb/morph_kit/config/config.toml";
pub(crate) const LOG_DIR: &str = "/data/adb/morph_kit/logs";
pub(crate) const LOG_PATH: &str = "/data/adb/morph_kit/logs/morph_kit.log";

pub(crate) const BINDER_CALLING_PACKAGE: &str = MODULE_ID;
pub(crate) const CONFIG_WATCH_DIRS: [&str; 3] = [CONFIG_DIR, DATA_DIR, "/data/adb"];
