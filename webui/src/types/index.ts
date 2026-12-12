// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

export type OnlineTemplateLoadState = 'idle' | 'loading' | 'ready' | 'error'
export type TemplateCategory = 'common' | 'gaming' | 'transcend'
export type TemplateCategoryFilter = TemplateCategory | 'all'

export interface CustomProps {
  [key: string]: string
}

/**
 * 数值型设置（目前只有 sdk_int）也支持 TOML 的字符串标记 `__DELETE__`
 * （删除对应属性族，见 docs/CONFIG.md「特殊标记值」）。
 * WebUI 表单只输入整数；该标记为手改 TOML 的写法，此处仅保证保存/同步时不被丢弃。
 */
export type NumericSetting = number | '__DELETE__'

// 设备信息接口
export interface DeviceInfo {
  manufacturer?: string
  brand?: string
  model?: string
  device?: string
  product?: string
  hardware?: string
  board?: string
  soc_model?: string
  name?: string
  marketname?: string
  fingerprint?: string
  build_id?: string
  display_id?: string
  incremental?: string
  security_patch?: string
  characteristics?: string
  android_version?: string
  sdk_int?: NumericSetting
  dpi?: number
  custom_props?: CustomProps
  force_denylist_unmount?: boolean
  hide_maps?: string[]
  companion_resetprop?: boolean
}

// 机型模板接口
export interface Template extends DeviceInfo {
  packages?: string[]
  version?: string
  version_code?: number
  author?: string
  description?: string
}

// 应用配置接口
export interface AppConfig extends DeviceInfo {
  package: string
}

export interface TemplateMeta {
  version?: string
  version_code?: number
  author?: string
  description?: string
}

export interface BuiltinTemplateItem {
  id: string
  name: string
  displayName: string
  category: TemplateCategory
  brand: string | null
  description?: string
  template: Template
  meta?: TemplateMeta
}

export interface BuiltinTemplateBundle {
  schemaVersion: number
  generatedAt: string
  count: number
  items: BuiltinTemplateItem[]
}

export interface OnlineTemplateDetail {
  template: Template
  meta?: TemplateMeta
}

export interface OnlineTemplateRecord {
  id: string
  name: string
  displayName: string
  category: TemplateCategory
  brand: string | null
  description?: string
  detailStatus: OnlineTemplateLoadState
  detail?: OnlineTemplateDetail
  detailError?: string | null
  haystack: string
}

export interface PolicyAnnouncement {
  title: string
  message: string
  level: 'info' | 'warning' | 'error' | string
  action_label: string
  action_url: string
}

export interface PolicyStatusSnapshot {
  allowed: boolean
  state:
    | 'active'
    | 'pending_sync'
    | 'disabled'
    | 'expired'
    | 'cache_expired'
    | 'offline'
    | 'version_blocked'
    | 'clock_skew'
    | 'device_blocked'
    | 'device_unlisted'
    | 'device_expired'
    | string
  reason: string
  device_id?: string
  access_mode?: string
  live_mode?: boolean
  device_expires_at?: number
  seq: number
  min_version: string
  current_version: string
  last_sync_at: number
  last_attempt_at?: number
  sync_gen?: number
  last_sync_error?: string
  expires_at: number
  cache_ttl_secs: number
  disabled_features: string[]
  announcement: PolicyAnnouncement
}

// 配置文件接口
export interface Config {
  default_force_denylist_unmount?: boolean
  default_hide_maps?: string[]
  debug?: boolean
  templates?: Record<string, Template>
  apps?: AppConfig[]
}

// 已安装应用接口
export interface InstalledApp {
  packageName: string
  appName: string
  icon?: string
  versionName?: string
  versionCode?: number
  installed?: boolean
  isSystem?: boolean
}

// 设置接口
export interface Settings {
  theme: 'system' | 'light' | 'dark'
  language: 'system' | 'zh' | 'en' | 'tr'
  showSystemApps: boolean
}

export interface ModuleUpdateInfo {
  version: string
  versionCode: number
  zipUrl: string
  mirrors?: string[]
  changelog?: string
  notes?: string
  sha256?: string
}

export type UpdateInstallStage = 'downloading' | 'verifying' | 'installing'
