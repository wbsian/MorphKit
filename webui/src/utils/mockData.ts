// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

// 开发环境的模拟数据
export const mockConfig = `# MorphKit Mock Config
debug = false

[templates.pixel_9_pro]
manufacturer = "Google"
brand = "google"
model = "Pixel 9 Pro"
device = "caiman"
product = "caiman"
packages = []
`

export const mockModuleProp = `
id=morph_kit
name=MorphKit
version=1.0.0
versionCode=100
author=sian (based on Seyud)
description=机型伪装模块
`

export const mockInstalledApps = [
  {
    packageName: 'com.android.settings',
    appName: '设置',
    versionName: '15',
    versionCode: 35,
    installed: true,
    isSystem: true,
  },
  {
    packageName: 'com.tencent.mm',
    appName: '微信',
    versionName: '8.0.40',
    versionCode: 2340,
    installed: true,
    isSystem: false,
  },
  {
    packageName: 'com.mobilelegends.mi',
    appName: 'Mobile Legends',
    versionName: '1.8.20',
    versionCode: 18200,
    installed: true,
    isSystem: false,
  },
  {
    packageName: 'com.supercell.brawlstars',
    appName: 'Brawl Stars',
    versionName: '51.170',
    versionCode: 51170,
    installed: true,
    isSystem: false,
  },
  {
    packageName: 'com.omarea.vtools',
    appName: 'Scene',
    versionName: '5.6.1',
    versionCode: 561,
    installed: true,
    isSystem: false,
  },
  {
    packageName: 'com.example.propertytest@999',
    appName: 'Property Test (XSpace)',
    versionName: '1.0',
    versionCode: 1,
    installed: true,
    isSystem: false,
  },
]
