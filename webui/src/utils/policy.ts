// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Modified by sian (2026) for MorphKit

import type { PolicyStatusSnapshot } from '../types'
import {
  MODULE_POLICY_DIR,
  MODULE_POLICY_STATUS_PATH,
  MODULE_POLICY_TRIGGER_PATH,
} from '../constants/module'
import { execCommand, mkdir, readFile, writeFile } from './ksu'

export interface PolicyRefreshResult {
  status: PolicyStatusSnapshot | null
  outcome: 'updated' | 'failed' | 'timeout' | 'trigger_error'
  error?: string
}

export async function loadPolicyStatus(): Promise<PolicyStatusSnapshot | null> {
  if (import.meta.env?.DEV) {
    const now = Math.floor(Date.now() / 1000)
    return {
      allowed: true,
      state: 'active',
      reason: '',
      device_id: 'MK-DEV0000000000001',
      access_mode: 'blocklist',
      live_mode: false,
      device_expires_at: 0,
      seq: 1,
      min_version: '1.2.1',
      current_version: '1.2.1',
      last_sync_at: now,
      last_attempt_at: now,
      sync_gen: 1,
      last_sync_error: '',
      expires_at: now + 86400 * 365,
      cache_ttl_secs: 86400,
      disabled_features: [],
      announcement: {
        title: '',
        message: '',
        level: 'info',
        action_label: '',
        action_url: '',
      },
    }
  }

  try {
    const raw = await readFile(MODULE_POLICY_STATUS_PATH)
    if (!raw) return null
    const parsed = JSON.parse(raw) as PolicyStatusSnapshot
    if (typeof parsed !== 'object' || parsed === null || typeof parsed.allowed !== 'boolean') {
      return null
    }
    return parsed
  } catch {
    return null
  }
}

export async function requestPolicyRefresh(): Promise<PolicyRefreshResult> {
  if (import.meta.env?.DEV) {
    return { status: await loadPolicyStatus(), outcome: 'updated' }
  }

  const prev = await loadPolicyStatus()
  const prevGen = prev?.sync_gen
  const prevAttemptAt = prev?.last_attempt_at ?? prev?.last_sync_at ?? 0

  try {
    await mkdir(MODULE_POLICY_DIR)
    await writeFile(MODULE_POLICY_TRIGGER_PATH, String(Date.now()))
  } catch (err) {
    return {
      status: prev,
      outcome: 'trigger_error',
      error: err instanceof Error ? err.message : String(err),
    }
  }

  for (let i = 0; i < 30; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, 500))
    const next = await loadPolicyStatus()
    if (!next) continue
    const completed =
      prevGen !== undefined && next.sync_gen !== undefined
        ? next.sync_gen !== prevGen
        : (next.last_attempt_at ?? next.last_sync_at ?? 0) !== prevAttemptAt
    if (completed) {
      if (next.last_sync_error) {
        return { status: next, outcome: 'failed', error: next.last_sync_error }
      }
      return { status: next, outcome: 'updated' }
    }
  }

  return {
    status: (await loadPolicyStatus()) ?? prev,
    outcome: 'timeout',
  }
}

export async function openExternalUrl(url: string): Promise<void> {
  const trimmed = url.trim()
  if (!/^https?:\/\//i.test(trimmed)) return
  if (import.meta.env?.DEV) {
    window.open(trimmed, '_blank', 'noopener')
    return
  }
  const escaped = trimmed.replace(/'/g, "'\\''")
  await execCommand(`am start -a android.intent.action.VIEW -d '${escaped}'`)
}
