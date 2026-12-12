// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Modified by sian (2026) for MorphKit

import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { ModuleUpdateInfo } from '../types'
import { useConfigStore } from './config'
import { usePolicyStore } from './policy'
import {
  downloadAndInstallUpdate,
  fetchLatestUpdateInfo,
  isUpdateAvailable,
  rebootDevice,
} from '../utils/updater'

export type UpdaterStatus =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up_to_date'
  | 'downloading'
  | 'verifying'
  | 'installing'
  | 'installed'
  | 'manual_saved'
  | 'error'

export const useUpdaterStore = defineStore('updater', () => {
  const status = ref<UpdaterStatus>('idle')
  const latest = ref<ModuleUpdateInfo | null>(null)
  const hasUpdate = ref(false)
  const error = ref('')
  const lastCheckedAt = ref(0)
  const installedManager = ref('')
  const manualSavedPath = ref('')
  const dialogVisible = ref(false)
  const hasAutoChecked = ref(false)

  async function checkForUpdates(
    options: {
      silent?: boolean
      openDialogIfAvailable?: boolean
      forceOpenOnBlocked?: boolean
    } = {}
  ): Promise<boolean> {
    if (
      status.value === 'checking' ||
      status.value === 'downloading' ||
      status.value === 'verifying' ||
      status.value === 'installing'
    ) {
      return hasUpdate.value
    }

    status.value = 'checking'
    error.value = ''
    try {
      const configStore = useConfigStore()
      const policyStore = usePolicyStore()
      if (!configStore.moduleMetaReady || !configStore.moduleVersion) {
        await configStore.loadModuleVersion().catch(() => {})
      }
      const info = await fetchLatestUpdateInfo()
      latest.value = info
      lastCheckedAt.value = Math.floor(Date.now() / 1000)
      const localVersion = configStore.moduleVersion || policyStore.status?.current_version || ''
      const available = isUpdateAvailable(localVersion, configStore.moduleVersionCode, info)
      hasUpdate.value = available
      status.value = available ? 'available' : 'up_to_date'
      const shouldOpen =
        available ||
        (Boolean(options.forceOpenOnBlocked) && policyStore.status?.state === 'version_blocked')
      if (shouldOpen && options.openDialogIfAvailable) {
        dialogVisible.value = true
      }
      return available
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      if (!options.silent) {
        error.value = msg
        status.value = 'error'
      } else {
        status.value = hasUpdate.value ? 'available' : 'idle'
      }
      return false
    }
  }

  async function autoCheckOnce(): Promise<void> {
    if (hasAutoChecked.value) return
    hasAutoChecked.value = true
    await checkForUpdates({ silent: true, openDialogIfAvailable: false })
  }

  async function installUpdate(): Promise<void> {
    if (!latest.value) return
    if (
      status.value === 'downloading' ||
      status.value === 'verifying' ||
      status.value === 'installing'
    ) {
      return
    }
    error.value = ''
    try {
      const res = await downloadAndInstallUpdate(latest.value, (stage) => {
        status.value = stage
      })
      installedManager.value = res.manager
      if (res.installed) {
        status.value = 'installed'
      } else {
        manualSavedPath.value = res.savedPath || ''
        status.value = 'manual_saved'
      }
    } catch (err) {
      error.value = err instanceof Error ? err.message : String(err)
      status.value = 'error'
    }
  }

  async function rebootNow(): Promise<void> {
    await rebootDevice()
  }

  return {
    status,
    latest,
    hasUpdate,
    error,
    lastCheckedAt,
    installedManager,
    manualSavedPath,
    dialogVisible,
    hasAutoChecked,
    checkForUpdates,
    autoCheckOnce,
    installUpdate,
    rebootNow,
  }
})
