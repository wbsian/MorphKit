// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import { exec, listPackages, getPackagesInfo, pm, io } from 'kernelsu-alt'
import { normalizePackageName, parsePackageUser } from './package'
import type { InstalledApp } from '../types'

type PackageQueryType = 'user' | 'system' | 'all'

interface GetInstalledAppsOptions {
  includeSystem?: boolean
  packageType?: PackageQueryType
}

interface GetAppsInfoOptions {
  fallbackType?: PackageQueryType
  assumeInstalled?: boolean
}

interface KernelSUPackageInfo {
  packageName: string
  versionName?: string
  versionCode?: number
  appLabel?: string
  isSystem?: boolean | null
  uid?: number | null
  userId?: number | null
  error?: string
}

const getPackagesInfoBatch = getPackagesInfo as unknown as (
  pkg: string | string[]
) => Promise<KernelSUPackageInfo | KernelSUPackageInfo[]>

const getPackagesInfoViaPm = pm.getPackagesInfo as unknown as (
  pkg: string[]
) => Promise<KernelSUPackageInfo[]>

type PackageInfoEntry = KernelSUPackageInfo & { base: string; userId: number }

interface PackageInfoIndex {
  perInstance: Map<string, PackageInfoEntry>
  perBase: Map<string, PackageInfoEntry>
}

export async function execCommand(command: string): Promise<string> {
  if (import.meta.env?.DEV) {
    return new Promise((resolve) => setTimeout(() => resolve(''), 100))
  }

  const result = await exec(command)
  if (result.errno === 0) {
    return result.stdout || ''
  }
  throw new Error(result.stderr || `Command failed with error code ${result.errno}`)
}

export async function clearAppData(packageName: string): Promise<void> {
  const { base, userId } = parsePackageUser(packageName)
  if (
    packageName !== packageName.trim() ||
    !/^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*)*$/i.test(base) ||
    !Number.isInteger(userId) ||
    userId > 0x7fffffff
  ) {
    throw new Error('Invalid Android package or user ID')
  }

  const result = await execCommand(`pm clear --user ${userId} ${shellQuotePath(base)}`)
  if (result.trim() !== 'Success') {
    throw new Error(result.trim() || 'Android did not confirm that app data was cleared')
  }
}

export async function readFile(path: string): Promise<string> {
  if (import.meta.env?.DEV) {
    const { mockConfig, mockModuleProp } = await import('./mockData')
    if (path.includes('config.toml')) return mockConfig
    if (path.includes('module.prop')) return mockModuleProp
    return ''
  }

  const content = io.support
    ? await readFileViaIo(path).catch(() => execCommand(`cat ${shellQuotePath(path)}`))
    : await execCommand(`cat ${shellQuotePath(path)}`)
  return content.trim()
}

async function readFileViaIo(path: string): Promise<string> {
  const reader = io.FileInputStream()
  const id = reader.open(path)
  if (!id) throw new Error(`Failed to open ${path}`)

  try {
    let binary = ''
    for (;;) {
      const chunk = reader.read(id)
      if (!chunk) break
      binary += atob(chunk)
    }
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i)
    }
    return new TextDecoder().decode(bytes)
  } finally {
    reader.close(id)
  }
}

function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text)
  let binary = ''
  const CHUNK = 0x8000
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

export async function writeFile(path: string, content: string): Promise<void> {
  if (io.support) {
    try {
      await writeFileViaIo(path, content)
      return
    } catch {
      // fallback to shell heredoc
    }
  }
  await writeFileViaShell(path, content)
}

async function writeFileViaIo(path: string, content: string): Promise<void> {
  const dir = path.slice(0, path.lastIndexOf('/'))
  if (dir) io.File(dir).mkdirs()

  const tempPath = `${path}.tmp.${Date.now()}`
  const writer = io.FileOutputStream()
  const id = writer.open(tempPath, false)
  if (!id) throw new Error(`Failed to open ${tempPath} for writing`)

  try {
    if (!writer.write(id, encodeBase64Utf8(content))) {
      throw new Error(`Failed to write ${tempPath}`)
    }
    writer.flush(id)
  } catch (err) {
    writer.close(id)
    io.File(tempPath).delete()
    throw err
  }

  writer.close(id)
  const verified = await readFileViaIo(tempPath).catch(() => null)
  if (verified === null || verified.trim() !== content.trim()) {
    io.File(tempPath).delete()
    throw new Error(`Failed to verify ${tempPath} before rename`)
  }
  if (!io.File(tempPath).renameTo(path)) {
    io.File(tempPath).delete()
    throw new Error(`Failed to move ${tempPath} to ${path}`)
  }
}

function escapeShellPath(path: string): string {
  return path.replace(/'/g, "'\\''")
}

function shellQuotePath(value: string): string {
  return `'${escapeShellPath(value)}'`
}

function pickHeredocDelimiter(content: string): string {
  const normalized = content.replace(/\r\n/g, '\n')
  const hasDelimiter = (delim: string) =>
    normalized === delim ||
    normalized.includes(`\n${delim}\n`) ||
    normalized.startsWith(`${delim}\n`) ||
    normalized.endsWith(`\n${delim}`)

  const base = 'EOF_MORPH_KIT'
  let delimiter = base
  let attempt = 0
  while (hasDelimiter(delimiter)) {
    attempt += 1
    delimiter = `${base}_${attempt}_${Math.random().toString(36).slice(2, 8)}`
  }
  return delimiter
}

async function writeFileViaShell(path: string, content: string): Promise<void> {
  const delimiter = pickHeredocDelimiter(content)
  const escapedPath = escapeShellPath(path)
  const tempPath = escapeShellPath(`${path}.tmp.${Date.now()}`)
  const parentDir = path.slice(0, path.lastIndexOf('/'))
  const mkdirCmd = parentDir ? `mkdir -p ${shellQuotePath(parentDir)} && ` : ''
  const writeScript = [
    'set -e',
    `${mkdirCmd}cat << '${delimiter}' > '${tempPath}'`,
    content,
    delimiter,
  ].join('\n')

  try {
    await execCommand(writeScript)
    const written = await execCommand(`cat '${tempPath}'`)
    if (written.trim() !== content.trim()) {
      throw new Error('Temp file verification failed before replace')
    }
    await execCommand(`set -e\nsync '${tempPath}' || true\nmv -f '${tempPath}' '${escapedPath}'`)
  } catch (err) {
    await execCommand(`rm -f '${tempPath}'`).catch(() => {})
    throw err
  }
}

function packageInfoEntryFromRaw(raw: KernelSUPackageInfo): PackageInfoEntry | null {
  if (!raw || typeof raw.packageName !== 'string' || raw.error) return null
  const base = normalizePackageName(raw.packageName)
  const userId =
    typeof raw.userId === 'number'
      ? raw.userId
      : typeof raw.uid === 'number'
        ? Math.floor(raw.uid / 100000)
        : 0
  return { ...raw, base, userId }
}

function buildPackageInfoIndex(entries: KernelSUPackageInfo[]): PackageInfoIndex {
  const perInstance = new Map<string, PackageInfoEntry>()
  const perBase = new Map<string, PackageInfoEntry>()

  for (const raw of entries) {
    const entry = packageInfoEntryFromRaw(raw)
    if (!entry) continue
    const instanceKey = `${entry.base}@${entry.userId}`
    if (!perInstance.has(instanceKey)) perInstance.set(instanceKey, entry)
    if (!perBase.has(entry.base)) perBase.set(entry.base, entry)
  }

  return { perInstance, perBase }
}

async function fetchPackageInfos(packageNames: string[]): Promise<KernelSUPackageInfo[]> {
  if (packageNames.length === 0) return []
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if (!pm.support && typeof (globalThis as any).ksu?.getPackagesInfo === 'undefined') {
    return []
  }
  try {
    const raw = pm.support
      ? await getPackagesInfoViaPm(packageNames)
      : await getPackagesInfoBatch(packageNames)
    return Array.isArray(raw) ? raw : [raw]
  } catch {
    return []
  }
}

function toInstalledApp(
  packageName: string,
  index: PackageInfoIndex,
  options: GetAppsInfoOptions = {}
): InstalledApp {
  const { fallbackType, assumeInstalled = false } = options
  const { base, userId } = parsePackageUser(packageName)
  const displayInfo = index.perInstance.get(`${base}@${userId}`) ?? index.perBase.get(base)

  return {
    packageName,
    appName: displayInfo?.appLabel || packageName,
    icon: '',
    versionName: displayInfo?.versionName || '',
    versionCode: displayInfo?.versionCode ?? 0,
    installed: assumeInstalled || Boolean(displayInfo),
    isSystem:
      displayInfo?.isSystem ??
      (fallbackType === 'system' ? true : fallbackType === 'user' ? false : undefined),
  }
}

export async function getAppsInfo(packageNames: string[], options: GetAppsInfoOptions = {}) {
  const uniquePackages = Array.from(new Set(packageNames.map((pkg) => pkg.trim()).filter(Boolean)))
  if (uniquePackages.length === 0) return []

  const basePackages = Array.from(new Set(uniquePackages.map((pkg) => parsePackageUser(pkg).base)))
  const index = buildPackageInfoIndex(await fetchPackageInfos(basePackages))
  return uniquePackages.map((packageName) => toInstalledApp(packageName, index, options))
}

async function loadInstalledAppsViaPm(type: PackageQueryType): Promise<InstalledApp[] | null> {
  try {
    const names = await pm.listPackages(type)
    if (names.length === 0) return null

    const index = buildPackageInfoIndex(await fetchPackageInfos(names))
    if (index.perInstance.size === 0) return null

    const instances = new Set<string>()
    for (const entry of index.perInstance.values()) {
      instances.add(entry.userId === 0 ? entry.base : `${entry.base}@${entry.userId}`)
    }
    for (const name of names) {
      const base = normalizePackageName(name)
      if (!index.perBase.has(base)) instances.add(base)
    }

    return Array.from(instances).map((pkg) =>
      toInstalledApp(pkg, index, { fallbackType: type, assumeInstalled: true })
    )
  } catch {
    return null
  }
}

async function getPackageListLegacy(type: PackageQueryType): Promise<string[]> {
  try {
    if (type === 'all') {
      const [userPkgs, systemPkgs] = await Promise.all([
        listPackages('user').catch(() => []),
        listPackages('system').catch(() => []),
      ])
      return Array.from(new Set([...userPkgs, ...systemPkgs]))
    }
    return Array.from(new Set(await listPackages(type)))
  } catch {
    return []
  }
}

export async function getInstalledApps(options: GetInstalledAppsOptions = {}) {
  if (import.meta.env?.DEV) {
    const { mockInstalledApps } = await import('./mockData')
    const packageType = options.packageType || (options.includeSystem ? 'all' : 'user')
    return mockInstalledApps.filter((app) => {
      if (packageType === 'system') return app.isSystem === true
      if (packageType === 'user') return app.isSystem !== true
      return true
    })
  }

  try {
    const packageType = options.packageType || (options.includeSystem ? 'all' : 'user')
    if (pm.support) {
      const viaPm = await loadInstalledAppsViaPm(packageType)
      if (viaPm && viaPm.length > 0) return viaPm
    }

    const packageList = await getPackageListLegacy(packageType)
    if (packageList.length === 0) return []
    return await getAppsInfo(packageList, { fallbackType: packageType, assumeInstalled: true })
  } catch {
    return []
  }
}

export interface KsuModuleInfo {
  moduleDir?: string
  id?: string
  name?: string
  version?: string
  versionCode?: number
  author?: string
  description?: string
  enabled?: boolean
}

interface KsuBridgeWithModuleInfo {
  moduleInfo?: () => string | KsuModuleInfo
}

export function getModuleInfo(): KsuModuleInfo | null {
  const bridge = (globalThis as { ksu?: KsuBridgeWithModuleInfo }).ksu
  if (!bridge || typeof bridge.moduleInfo !== 'function') return null
  try {
    const raw = bridge.moduleInfo()
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw
    return parsed && typeof parsed === 'object' ? (parsed as KsuModuleInfo) : null
  } catch {
    return null
  }
}

export type FileState = 'exists' | 'missing' | 'unknown'

export async function getFileState(path: string): Promise<FileState> {
  if (import.meta.env?.DEV) {
    return path.includes('config.toml') || path.includes('module.prop') ? 'exists' : 'missing'
  }

  if (io.support) {
    try {
      const f = io.File(path)
      if (f.isFile()) return 'exists'
      // Do not trust !f.exists() alone to return 'missing': parent-dir EACCES also returns false.
    } catch {
      // fallback to shell
    }
  }

  try {
    const q = shellQuotePath(path)
    const lastSlash = path.lastIndexOf('/')
    const parentDir = lastSlash > 0 ? path.slice(0, lastSlash) : '/'
    const p = shellQuotePath(parentDir)
    const gpSlash = parentDir.lastIndexOf('/')
    const grandParentDir = gpSlash > 0 ? parentDir.slice(0, gpSlash) : '/'
    const gp = shellQuotePath(grandParentDir)

    const script = [
      `if [ -f ${q} ]; then echo EXISTS`,
      `elif [ -e ${q} ] || [ -L ${q} ]; then echo OTHER`,
      `elif [ -d ${p} ] && [ -r ${p} ] && [ -x ${p} ] && [ ! -e ${q} ]; then echo MISSING`,
      `elif [ ! -e ${p} ] && [ -d ${gp} ] && [ -r ${gp} ] && [ -x ${gp} ]; then echo MISSING`,
      `else echo UNKNOWN; fi`,
    ].join('; ')

    const out = (await execCommand(script)).trim()
    if (out === 'EXISTS') return 'exists'
    if (out === 'MISSING') return 'missing'
    return 'unknown'
  } catch {
    return 'unknown'
  }
}

export async function fileExists(path: string): Promise<boolean> {
  return (await getFileState(path)) === 'exists'
}

export async function mkdir(path: string): Promise<void> {
  if (io.support) {
    try {
      io.File(path).mkdirs()
      return
    } catch {
      // fallback to mkdir -p
    }
  }
  await execCommand(`mkdir -p ${shellQuotePath(path)}`)
}

export default {
  execCommand,
  readFile,
  writeFile,
  getInstalledApps,
  fileExists,
  mkdir,
}
