// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Modified by sian (2026) for MorphKit

import type { ModuleUpdateInfo, UpdateInstallStage } from '../types'
import {
  MODULE_LATEST_RELEASE_API,
  MODULE_UPDATE_CACHE_DIR,
  MODULE_UPDATE_KEEP_CONFIG_FLAG,
  MODULE_UPDATE_MANIFEST_URLS,
  MODULE_UPDATE_ZIP_PATH,
} from '../constants/module'
import { execCommand } from './ksu'

const SHA256_RE = /^[0-9a-f]{64}$/i

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`
}

export function parseSemver(version: string): [number, number, number] | null {
  const cleaned = version
    .trim()
    .replace(/^v/i, '')
    .split(/[\s(+-]/)[0]
  if (!cleaned) return null
  const parts = cleaned.split('.')
  if (parts.length === 0 || parts.length > 3) return null
  const nums: number[] = []
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null
    nums.push(Number.parseInt(part, 10))
  }
  return [nums[0] ?? 0, nums[1] ?? 0, nums[2] ?? 0]
}

export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa || !pb) return 0
  for (let i = 0; i < 3; i += 1) {
    if (pa[i] > pb[i]) return 1
    if (pa[i] < pb[i]) return -1
  }
  return 0
}

export function isUpdateAvailable(
  localVersion: string,
  localVersionCode: number,
  remote: ModuleUpdateInfo
): boolean {
  const localSem = parseSemver(localVersion)
  const remoteSem = parseSemver(remote.version)
  if (localSem && remoteSem) {
    return compareSemver(remote.version, localVersion) > 0
  }
  return remote.versionCode > 0 && localVersionCode > 0 && remote.versionCode > localVersionCode
}

export function parseUpdateManifest(raw: unknown): ModuleUpdateInfo | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  const version = typeof obj.version === 'string' ? obj.version.trim() : ''
  const zipUrl = typeof obj.zipUrl === 'string' ? obj.zipUrl.trim() : ''
  if (!version || !zipUrl.startsWith('https://')) return null

  const versionCode =
    typeof obj.versionCode === 'number' && Number.isFinite(obj.versionCode) ? obj.versionCode : 0
  const sha256 =
    typeof obj.sha256 === 'string' && SHA256_RE.test(obj.sha256.trim())
      ? obj.sha256.trim().toLowerCase()
      : undefined
  const mirrors = Array.isArray(obj.mirrors)
    ? obj.mirrors
        .filter((u): u is string => typeof u === 'string' && u.trim().startsWith('https://'))
        .map((u) => u.trim())
    : undefined
  const changelog = typeof obj.changelog === 'string' ? obj.changelog.trim() : undefined
  const notes = typeof obj.notes === 'string' ? obj.notes.trim() : undefined

  return {
    version,
    versionCode,
    zipUrl,
    ...(mirrors && mirrors.length > 0 ? { mirrors } : {}),
    ...(changelog ? { changelog } : {}),
    ...(notes ? { notes } : {}),
    ...(sha256 ? { sha256 } : {}),
  }
}

export function parseGithubReleasePayload(raw: unknown): ModuleUpdateInfo | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null
  const obj = raw as Record<string, unknown>
  const version = typeof obj.tag_name === 'string' ? obj.tag_name.trim() : ''
  if (!version || !Array.isArray(obj.assets)) return null

  const asset = obj.assets.find((item) => {
    if (!item || typeof item !== 'object') return false
    const a = item as Record<string, unknown>
    return (
      typeof a.name === 'string' &&
      a.name.endsWith('.zip') &&
      typeof a.browser_download_url === 'string' &&
      a.browser_download_url.startsWith('https://')
    )
  }) as Record<string, unknown> | undefined

  if (!asset) return null
  const zipUrl = (asset.browser_download_url as string).trim()
  const digest = typeof asset.digest === 'string' ? asset.digest.trim() : ''
  const rawSha = digest.replace(/^sha256:/i, '')
  const sha256 = SHA256_RE.test(rawSha) ? rawSha.toLowerCase() : undefined
  const notes = typeof obj.body === 'string' ? obj.body.trim() : undefined

  return {
    version,
    versionCode: 0,
    zipUrl,
    ...(notes ? { notes } : {}),
    ...(sha256 ? { sha256 } : {}),
  }
}

async function fetchJsonWithTimeout(url: string, timeoutMs = 7000): Promise<unknown> {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null
  try {
    const sep = url.includes('?') ? '&' : '?'
    const res = await fetch(`${url}${sep}_t=${Date.now()}`, {
      cache: 'no-store',
      signal: controller?.signal,
    })
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`)
    }
    return await res.json()
  } finally {
    if (timer !== null) clearTimeout(timer)
  }
}

async function fetchManifestViaShell(url: string): Promise<ModuleUpdateInfo | null> {
  const sep = url.includes('?') ? '&' : '?'
  const reqUrl = shellQuote(`${url}${sep}_t=${Date.now()}`)
  const cmd = [
    `if command -v curl >/dev/null 2>&1; then curl -fsSL --connect-timeout 6 --max-time 10 ${reqUrl}`,
    `elif command -v wget >/dev/null 2>&1; then wget -qO- ${reqUrl}`,
    `else exit 127; fi`,
  ].join('; ')
  const raw = await execCommand(cmd)
  if (!raw.trim()) return null
  return parseUpdateManifest(JSON.parse(raw))
}

function pickBestUpdate(candidates: ModuleUpdateInfo[]): ModuleUpdateInfo {
  return [...candidates].sort((a, b) => {
    const cmp = compareSemver(b.version, a.version)
    if (cmp !== 0) return cmp
    const aSha = a.sha256 ? 1 : 0
    const bSha = b.sha256 ? 1 : 0
    if (bSha !== aSha) return bSha - aSha
    return (b.versionCode || 0) - (a.versionCode || 0)
  })[0]
}

export async function fetchLatestUpdateInfo(): Promise<ModuleUpdateInfo> {
  if (import.meta.env?.DEV) {
    return {
      version: 'v1.2.3',
      versionCode: 100010203,
      zipUrl:
        'https://github.com/wbsian/MorphKit/releases/download/v1.2.3/MorphKit-v1.2.3-release.zip',
      notes: 'DEV 模式模拟更新说明：包含模块内更新器与稳定性修复。',
      sha256: '0'.repeat(64),
    }
  }

  const found: ModuleUpdateInfo[] = []
  let lastError = 'Network request failed'

  const manifestResults = await Promise.allSettled([
    ...MODULE_UPDATE_MANIFEST_URLS.map(async (url) =>
      parseUpdateManifest(await fetchJsonWithTimeout(url))
    ),
    (async () =>
      parseGithubReleasePayload(await fetchJsonWithTimeout(MODULE_LATEST_RELEASE_API)))(),
  ])

  for (const res of manifestResults) {
    if (res.status === 'fulfilled') {
      if (res.value) found.push(res.value)
    } else {
      lastError = res.reason instanceof Error ? res.reason.message : String(res.reason)
    }
  }

  if (found.length === 0) {
    for (const url of MODULE_UPDATE_MANIFEST_URLS) {
      try {
        const parsed = await fetchManifestViaShell(url)
        if (parsed) {
          found.push(parsed)
          if (parsed.sha256) break
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err)
      }
    }
  }

  if (found.length === 0) {
    throw new Error(lastError)
  }
  return pickBestUpdate(found)
}

export async function downloadAndInstallUpdate(
  info: ModuleUpdateInfo,
  onStage?: (stage: UpdateInstallStage) => void
): Promise<{ installed: boolean; manager: string; savedPath?: string }> {
  if (!info.zipUrl.startsWith('https://')) {
    throw new Error('Invalid update URL: HTTPS required')
  }

  const urls = Array.from(new Set([info.zipUrl, ...(info.mirrors ?? [])])).filter((u) =>
    u.startsWith('https://')
  )
  const tmpZip = `${MODULE_UPDATE_ZIP_PATH}.tmp.${Date.now()}`
  const qTmp = shellQuote(tmpZip)
  const qZip = shellQuote(MODULE_UPDATE_ZIP_PATH)
  const qDir = shellQuote(MODULE_UPDATE_CACHE_DIR)

  onStage?.('downloading')
  await execCommand(`mkdir -p ${qDir}`)

  let downloaded = false
  let downloadErr = 'Download failed'
  for (const url of urls) {
    const qUrl = shellQuote(url)
    const dlScript = [
      `rm -f ${qTmp}`,
      `if command -v curl >/dev/null 2>&1; then curl -fL --connect-timeout 15 --max-time 180 -o ${qTmp} ${qUrl}`,
      `elif command -v wget >/dev/null 2>&1; then wget -O ${qTmp} ${qUrl}`,
      `elif [ -x /data/adb/magisk/busybox ]; then /data/adb/magisk/busybox wget -O ${qTmp} ${qUrl}`,
      `elif [ -x /data/adb/ksu/bin/busybox ]; then /data/adb/ksu/bin/busybox wget -O ${qTmp} ${qUrl}`,
      `elif [ -x /data/adb/ap/bin/busybox ]; then /data/adb/ap/bin/busybox wget -O ${qTmp} ${qUrl}`,
      `else echo "NO_DOWNLOADER" >&2; exit 127; fi`,
    ].join('; ')
    try {
      await execCommand(dlScript)
      downloaded = true
      break
    } catch (err) {
      downloadErr = err instanceof Error ? err.message : String(err)
      await execCommand(`rm -f ${qTmp}`).catch(() => {})
    }
  }
  if (!downloaded) {
    throw new Error(downloadErr)
  }

  onStage?.('verifying')
  try {
    const magicOut = await execCommand(
      `[ -s ${qTmp} ] && dd if=${qTmp} bs=1 count=2 2>/dev/null | tr -d '\\0'`
    ).catch(() => '')
    if (!magicOut.startsWith('PK')) {
      throw new Error('Downloaded file is not a valid ZIP archive')
    }

    if (info.sha256) {
      const shaOut = await execCommand(
        [
          `if command -v sha256sum >/dev/null 2>&1; then sha256sum ${qTmp}`,
          `elif command -v toybox >/dev/null 2>&1; then toybox sha256sum ${qTmp}`,
          `elif command -v busybox >/dev/null 2>&1; then busybox sha256sum ${qTmp}`,
          `else exit 127; fi`,
        ].join('; ')
      )
      const actual = shaOut.trim().split(/\s+/)[0]?.toLowerCase() ?? ''
      if (actual !== info.sha256.toLowerCase()) {
        throw new Error('SHA-256 checksum mismatch')
      }
    }
  } catch (err) {
    await execCommand(`rm -f ${qTmp}`).catch(() => {})
    throw err
  }

  onStage?.('installing')
  await execCommand(`mv -f ${qTmp} ${qZip}`)

  const managerOut = await execCommand(
    [
      `if [ -x /data/adb/ksud ]; then echo ksud:/data/adb/ksud`,
      `elif command -v ksud >/dev/null 2>&1; then echo ksud:ksud`,
      `elif [ -x /data/adb/apd ]; then echo apd:/data/adb/apd`,
      `elif command -v apd >/dev/null 2>&1; then echo apd:apd`,
      `elif command -v magisk >/dev/null 2>&1; then echo magisk:magisk`,
      `else echo none:; fi`,
    ].join('; ')
  )
  const [mgrType, mgrBin] = managerOut.trim().split(':')

  if (mgrType === 'ksud' || mgrType === 'apd' || mgrType === 'magisk') {
    const qKeepFlag = shellQuote(MODULE_UPDATE_KEEP_CONFIG_FLAG)
    const installCmd =
      mgrType === 'magisk'
        ? `MORPHKIT_KEEP_CONFIG=1 ${shellQuote(mgrBin)} --install-module ${qZip}`
        : `MORPHKIT_KEEP_CONFIG=1 ${shellQuote(mgrBin)} module install ${qZip}`
    try {
      await execCommand(`touch ${qKeepFlag}`)
      await execCommand(installCmd)
      return { installed: true, manager: mgrType }
    } finally {
      await execCommand(`rm -f ${qZip} ${qKeepFlag}`).catch(() => {})
    }
  }

  const safeVer = info.version.replace(/[^a-zA-Z0-9._-]/g, '_')
  const savedPath = `/sdcard/Download/MorphKit-${safeVer}.zip`
  await execCommand(`mkdir -p /sdcard/Download && mv -f ${qZip} ${shellQuote(savedPath)}`)
  return { installed: false, manager: 'manual', savedPath }
}

export async function rebootDevice(): Promise<void> {
  if (import.meta.env?.DEV) return
  await execCommand('svc power reboot || reboot')
}
