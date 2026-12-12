// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import type { Settings } from '../types'
import { STORAGE_KEYS } from '../constants/module'

const SETTINGS_KEY = STORAGE_KEYS.settings

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<Settings>({
    theme: 'system',
    language: 'system',
    showSystemApps: false,
  })

  function loadSettings() {
    try {
      const stored = localStorage.getItem(SETTINGS_KEY)
      if (!stored) return

      const parsed = JSON.parse(stored) as Record<string, unknown>
      if (!parsed || typeof parsed !== 'object') return

      settings.value = {
        theme:
          parsed.theme === 'system' || parsed.theme === 'light' || parsed.theme === 'dark'
            ? parsed.theme
            : 'system',
        language:
          parsed.language === 'system' ||
          parsed.language === 'zh' ||
          parsed.language === 'en' ||
          parsed.language === 'tr'
            ? parsed.language
            : 'system',
        showSystemApps: parsed.showSystemApps === true,
      }
    } catch {
      // 使用默认设置
    }
  }

  function saveSettings() {
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings.value))
    } catch (error) {
      console.warn('Failed to persist settings:', error)
    }
  }

  const theme = computed(() => settings.value.theme)
  function setTheme(newTheme: 'system' | 'light' | 'dark') {
    settings.value.theme = newTheme
  }

  const language = computed(() => settings.value.language)
  function setLanguage(newLanguage: 'system' | 'zh' | 'en' | 'tr') {
    settings.value.language = newLanguage
  }

  const showSystemApps = computed(() => settings.value.showSystemApps)
  function setShowSystemApps(enabled: boolean) {
    settings.value.showSystemApps = enabled
  }

  loadSettings()
  watch(settings, saveSettings, { deep: true })

  return {
    settings,
    theme,
    language,
    showSystemApps,
    setTheme,
    setLanguage,
    setShowSystemApps,
  }
})
