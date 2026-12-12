// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import test from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { useConfigStore } from '../src/stores/config.ts'
import { usePolicyStore } from '../src/stores/policy.ts'
import { getFileState, writeFile } from '../src/utils/ksu.ts'
import { STORAGE_KEYS } from '../src/constants/module.ts'

function createMemoryStorage() {
  const map = new Map<string, string>()
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v)
    },
    removeItem: (k: string) => {
      map.delete(k)
    },
    clear: () => {
      map.clear()
    },
  }
}

function setupEnv() {
  const storage = createMemoryStorage()
  Object.defineProperty(globalThis, 'localStorage', {
    value: storage,
    configurable: true,
    writable: true,
  })
  setActivePinia(createPinia())
  const policyStore = usePolicyStore()
  policyStore.liveVerifiedInSession = true
  policyStore.status = {
    allowed: true,
    state: 'active',
    reason: '',
    device_id: 'MK-TEST000000000001',
    seq: 1,
    min_version: '1.2.2',
    current_version: '1.2.2',
    last_sync_at: Math.floor(Date.now() / 1000),
    expires_at: Math.floor(Date.now() / 1000) + 86400,
    cache_ttl_secs: 0,
    disabled_features: [],
    announcement: { title: '', message: '', level: 'info', action_label: '', action_url: '' },
  }
  return storage
}

test('loadConfig failure blocks saveConfig and does not overwrite valid backup (BUG-09, BUG-18)', async () => {
  const storage = setupEnv()
  const validBackup = '[templates.KeepMe]\nmodel = "Pixel 9"\n'
  storage.setItem(STORAGE_KEYS.configBackup, validBackup)

  // Device returns syntactically valid TOML with invalid shape
  globalThis.__MORPHKIT_TEST_KSU__ = {
    exec: async (cmd: string) => {
      if (cmd.startsWith('cat ')) {
        return { errno: 0, stdout: 'apps = "corrupted"\n', stderr: '' }
      }
      return { errno: 0, stdout: '', stderr: '' }
    },
  }

  const store = useConfigStore()
  const ok = await store.loadConfig()
  assert.equal(ok, true)
  assert.equal(store.configLoadState, 'recovered')
  // Backup must NOT be overwritten by 'apps = "corrupted"'
  assert.equal(storage.getItem(STORAGE_KEYS.configBackup), validBackup)

  // BUG-22: recovered state blocks saveConfig(update) until confirmed
  await assert.rejects(() => store.saveConfig(() => store.setTemplate('X', { model: 'Y' })))

  store.confirmRecoveredOverwrite()
  assert.equal(store.canSaveConfig, true)

  const policyStore = usePolicyStore()
  // In 0s live mode, re-verifying an already-unlocked session must NOT flash-lock
  policyStore.status = { ...policyStore.status!, allowed: true, state: 'active', cache_ttl_secs: 0 }
  policyStore.liveVerifiedInSession = true
  policyStore.verifying = true
  assert.equal(policyStore.isLocked, false)
  policyStore.verifying = false

  // Locked policy must block saveConfig(update)
  policyStore.status = { ...policyStore.status!, allowed: false, state: 'device_blocked' }
  await assert.rejects(() => store.saveConfig(() => store.setTemplate('X', { model: 'Y' })))
})

test('loadConfig unrecoverable error sets error state and blocks saveConfig (BUG-09)', async () => {
  setupEnv()
  globalThis.__MORPHKIT_TEST_KSU__ = {
    exec: async () => ({ errno: 1, stdout: '', stderr: 'Permission denied' }),
  }

  const store = useConfigStore()
  const ok = await store.loadConfig()
  assert.equal(ok, false)
  assert.equal(store.configLoadState, 'error')
  assert.equal(store.configReady, false)
  assert.equal(store.canSaveConfig, false)

  await assert.rejects(() => store.saveConfig(() => store.setTemplate('X', { model: 'Y' })))
})

test('writeFileViaShell aborts and cleans up temp file when write/verify fails (BUG-10)', async () => {
  setupEnv()
  const commands: string[] = []
  globalThis.__MORPHKIT_TEST_KSU__ = {
    exec: async (cmd: string) => {
      commands.push(cmd)
      if (cmd.includes("cat << 'EOF_MORPH_KIT'")) {
        return { errno: 1, stdout: '', stderr: 'No space left on device' }
      }
      return { errno: 0, stdout: '', stderr: '' }
    },
  }

  await assert.rejects(() => writeFile('/data/adb/morph_kit/config.toml', 'model = "test"\n'))
  assert.ok(commands.some((c) => c.startsWith('rm -f ')))
  assert.ok(!commands.some((c) => c.includes('mv -f ')))
})

test('getFileState returns unknown when parent dir is inaccessible and missing when accessible (BUG-13)', async () => {
  globalThis.__MORPHKIT_TEST_KSU__ = {
    exec: async () => ({ errno: 0, stdout: 'UNKNOWN\n', stderr: '' }),
  }
  assert.equal(await getFileState('/data/adb/morph_kit/config.toml'), 'unknown')

  globalThis.__MORPHKIT_TEST_KSU__ = {
    exec: async () => ({ errno: 0, stdout: 'MISSING\n', stderr: '' }),
  }
  assert.equal(await getFileState('/data/adb/morph_kit/config.toml'), 'missing')
})
