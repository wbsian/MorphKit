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
  const liveVerifiedInSession = ref(false)

  const isLocked = computed(() => {
    if (!status.value || !status.value.allowed) return true
    if (import.meta.env?.DEV) return false

    const now = Math.floor(Date.now() / 1000)
    if (status.value.expires_at > 0 && now > status.value.expires_at) {
      return true
    }
    if (status.value.cache_ttl_secs === 0) {
      return (
        !liveVerifiedInSession.value ||
        Boolean(lastError.value) ||
        Boolean(status.value.last_sync_error)
      )
    }
    if (
      status.value.cache_ttl_secs > 0 &&
      now - status.value.last_sync_at > status.value.cache_ttl_secs
    ) {
      return true
    }
    return false
  })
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

  let verifyPromise: Promise<PolicyRefreshResult> | null = null

  async function verifyNow(): Promise<PolicyRefreshResult> {
    if (verifyPromise) {
      return verifyPromise
    }
    verifying.value = true
    lastError.value = ''
    verifyPromise = (async () => {
      try {
        const res = await requestPolicyRefresh()
        if (res.status) {
          status.value = res.status
        }
        if (res.outcome === 'updated' && res.status?.allowed && !res.status.last_sync_error) {
          liveVerifiedInSession.value = true
        } else {
          liveVerifiedInSession.value = false
          if (res.outcome === 'failed' || res.outcome === 'trigger_error') {
            lastError.value = res.error || ''
          }
        }
        initialized.value = true
        return res
      } finally {
        verifying.value = false
        verifyPromise = null
      }
    })()
    return verifyPromise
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
      if (!liveVerifiedInSession.value) {
        liveVerifiedInSession.value = false
      }
      await verifyNow()
    }
  }

  return {
    status,
    loading,
    verifying,
    initialized,
    lastError,
    liveVerifiedInSession,
    isLocked,
    deviceId,
    refreshSnapshot,
    verifyNow,
    refreshOnOpen,
  }
})
