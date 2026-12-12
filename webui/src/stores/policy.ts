// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Modified by sian (2026) for MorphKit

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { PolicyStatusSnapshot } from '../types'
import { loadPolicyStatus, requestPolicyRefresh, type PolicyRefreshResult } from '../utils/policy'

export const usePolicyStore = defineStore('policy', () => {
  const status = ref<PolicyStatusSnapshot | null>(null)
  const loading = ref(false)
  const verifying = ref(false)
  const initialized = ref(false)
  const lastError = ref('')

  const isLocked = computed(() => !status.value || !status.value.allowed)
  const deviceId = computed(() => status.value?.device_id || '')

  async function refreshSnapshot(): Promise<PolicyStatusSnapshot | null> {
    loading.value = true
    try {
      const next = await loadPolicyStatus()
      if (next) {
        status.value = next
      }
      initialized.value = true
      return next
    } finally {
      loading.value = false
    }
  }

  async function verifyNow(): Promise<PolicyRefreshResult> {
    if (verifying.value) {
      return { status: status.value, outcome: 'timeout' }
    }
    verifying.value = true
    lastError.value = ''
    try {
      const res = await requestPolicyRefresh()
      if (res.status) {
        status.value = res.status
      }
      if (res.outcome === 'failed' || res.outcome === 'trigger_error') {
        lastError.value = res.error || ''
      }
      initialized.value = true
      return res
    } finally {
      verifying.value = false
    }
  }

  async function refreshOnOpen(): Promise<void> {
    const snap = await refreshSnapshot()
    const now = Math.floor(Date.now() / 1000)
    const needsVerify =
      !snap ||
      !snap.allowed ||
      snap.cache_ttl_secs === 0 ||
      (snap.cache_ttl_secs > 0 && now - snap.last_sync_at > snap.cache_ttl_secs)

    if (needsVerify) {
      await verifyNow()
    }
  }

  return {
    status,
    loading,
    verifying,
    initialized,
    lastError,
    isLocked,
    deviceId,
    refreshSnapshot,
    verifyNow,
    refreshOnOpen,
  }
})
