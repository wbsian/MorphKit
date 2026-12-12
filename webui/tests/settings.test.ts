// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import test from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { useSettingsStore } from '../src/stores/settings.ts'
import { STORAGE_KEYS } from '../src/constants/module.ts'

test('settings store validates corrupted localStorage values and handles throwing storage (BUG-15)', () => {
  const map = new Map<string, string>([
    [
      STORAGE_KEYS.settings,
      JSON.stringify({ theme: 'neon', language: 'xx', showSystemApps: 'false' }),
    ],
  ])
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: (k: string) => map.get(k) ?? null,
      setItem: (k: string, v: string) => map.set(k, v),
    },
    configurable: true,
    writable: true,
  })
  setActivePinia(createPinia())
  const store = useSettingsStore()
  assert.equal(store.theme, 'system')
  assert.equal(store.language, 'system')
  assert.equal(store.showSystemApps, false)

  // Throwing localStorage must not crash initialization or setters
  Object.defineProperty(globalThis, 'localStorage', {
    value: {
      getItem: () => {
        throw new Error('SecurityError')
      },
      setItem: () => {
        throw new Error('QuotaExceededError')
      },
    },
    configurable: true,
    writable: true,
  })
  setActivePinia(createPinia())
  const safeStore = useSettingsStore()
  safeStore.setTheme('dark')
  assert.equal(safeStore.theme, 'dark')
})
