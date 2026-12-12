// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Modified by sian (2026) for MorphKit
// Upstream Device Faker: https://github.com/Seyud/device_faker

import type { InjectionKey } from 'vue'
import type { PageId } from '../stores/navigation'

export const MODULE_ID = 'morph_kit'
export const MODULE_NAME = 'MorphKit'
export const MODULE_AUTHOR = 'sian'
export const MODULE_DEFAULT_AUTHOR = 'sian (based on Seyud)'
export const MODULE_AUTHOR_URL = 'https://github.com/wbsian'
export const MODULE_REPO_URL = 'https://github.com/wbsian/MorphKit'
export const MODULE_UPSTREAM_URL = 'https://github.com/Seyud/device_faker'

export const MODULE_DATA_DIR = `/data/adb/${MODULE_ID}`
export const MODULE_CONFIG_DIR = `${MODULE_DATA_DIR}/config`
export const MODULE_CONFIG_PATH = `${MODULE_CONFIG_DIR}/config.toml`
export const MODULE_POLICY_DIR = `${MODULE_DATA_DIR}/policy`
export const MODULE_POLICY_STATUS_PATH = `${MODULE_POLICY_DIR}/status.json`
export const MODULE_POLICY_TRIGGER_PATH = `${MODULE_POLICY_DIR}/refresh.trigger`
export const MODULE_UPDATE_CACHE_DIR = `${MODULE_DATA_DIR}/cache`
export const MODULE_UPDATE_ZIP_PATH = `${MODULE_UPDATE_CACHE_DIR}/update.zip`
export const MODULE_UPDATE_KEEP_CONFIG_FLAG = `${MODULE_UPDATE_CACHE_DIR}/.keep_config`

export const MODULE_UPDATE_MANIFEST_URLS = [
  'https://raw.githubusercontent.com/wbsian/MorphKit/main/update.json',
  'https://cdn.jsdelivr.net/gh/wbsian/MorphKit@main/update.json',
  'https://fastly.jsdelivr.net/gh/wbsian/MorphKit@main/update.json',
  'https://github.com/wbsian/MorphKit/releases/latest/download/update.json',
] as const

export const MODULE_LATEST_RELEASE_API =
  'https://api.github.com/repos/wbsian/MorphKit/releases/latest'

export const MODULE_PROP_FALLBACK_PATHS = [
  `/data/adb/modules/${MODULE_ID}/module.prop`,
  `/data/adb/modules_update/${MODULE_ID}/module.prop`,
] as const

export const STORAGE_KEYS = {
  settings: `${MODULE_ID}_settings`,
  configBackup: `${MODULE_ID}_config_backup_v1`,
} as const

export const NAVIGATE_TO_PAGE_KEY: InjectionKey<(pageId: PageId) => void> = Symbol(
  'morphkit-navigate-to-page'
)
