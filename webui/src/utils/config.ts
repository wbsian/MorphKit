// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import { stringify as stringifyToml } from 'smol-toml'
import type {
  AppConfig,
  Config,
  CustomProps,
  DeviceInfo,
  NumericSetting,
  Template,
  TemplateMeta,
} from '../types'

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function asOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined
  }

  return value.trim().length > 0 ? value : undefined
}

function asOptionalBoolean(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined
}

function asOptionalInteger(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    return undefined
  }

  return value
}

/**
 * 数值型设置：整数照常归一化；TOML 手写的 `__DELETE__` 标记原样保留
 * （否则保存/同步配置时会静默丢掉该标记，见 docs/CONFIG.md「特殊标记值」）。
 */
function asOptionalNumericSetting(value: unknown): NumericSetting | undefined {
  if (value === '__DELETE__') {
    return value
  }

  return asOptionalInteger(value)
}

function normalizeStringList(value: unknown): string[] | undefined {
  if (!Array.isArray(value)) {
    return undefined
  }

  const items = value.filter(
    (item): item is string => typeof item === 'string' && item.trim().length > 0
  )
  return items.length > 0 ? items : undefined
}

function normalizeCustomProps(value: unknown): CustomProps | undefined {
  if (!isRecord(value)) {
    return undefined
  }

  const customProps: CustomProps = {}

  for (const [key, entryValue] of Object.entries(value)) {
    if (typeof entryValue !== 'string' || key.trim().length === 0) {
      continue
    }

    customProps[key] = entryValue
  }

  return Object.keys(customProps).length > 0 ? customProps : undefined
}

function normalizeDeviceInfoFields(source: UnknownRecord): Partial<DeviceInfo> {
  const normalized: Partial<DeviceInfo> = {}

  const manufacturer = asOptionalString(source.manufacturer)
  if (manufacturer !== undefined) normalized.manufacturer = manufacturer

  const brand = asOptionalString(source.brand)
  if (brand !== undefined) normalized.brand = brand

  const model = asOptionalString(source.model)
  if (model !== undefined) normalized.model = model

  const device = asOptionalString(source.device)
  if (device !== undefined) normalized.device = device

  const product = asOptionalString(source.product)
  if (product !== undefined) normalized.product = product

  const hardware = asOptionalString(source.hardware)
  if (hardware !== undefined) normalized.hardware = hardware

  const board = asOptionalString(source.board)
  if (board !== undefined) normalized.board = board

  const socModel = asOptionalString(source.soc_model)
  if (socModel !== undefined) normalized.soc_model = socModel

  const name = asOptionalString(source.name)
  if (name !== undefined) normalized.name = name

  const marketname = asOptionalString(source.marketname)
  if (marketname !== undefined) normalized.marketname = marketname

  const fingerprint = asOptionalString(source.fingerprint)
  if (fingerprint !== undefined) normalized.fingerprint = fingerprint

  const buildId = asOptionalString(source.build_id)
  if (buildId !== undefined) normalized.build_id = buildId

  const displayId = asOptionalString(source.display_id)
  if (displayId !== undefined) normalized.display_id = displayId

  const incremental = asOptionalString(source.incremental)
  if (incremental !== undefined) normalized.incremental = incremental

  const securityPatch = asOptionalString(source.security_patch)
  if (securityPatch !== undefined) normalized.security_patch = securityPatch

  const characteristics = asOptionalString(source.characteristics)
  if (characteristics !== undefined) normalized.characteristics = characteristics

  const androidVersion = asOptionalString(source.android_version)
  if (androidVersion !== undefined) normalized.android_version = androidVersion

  const sdkInt = asOptionalNumericSetting(source.sdk_int)
  if (sdkInt !== undefined) normalized.sdk_int = sdkInt

  const dpi = asOptionalInteger(source.dpi)
  if (dpi !== undefined && dpi >= 120 && dpi <= 640) normalized.dpi = dpi

  const customProps = normalizeCustomProps(source.custom_props)
  if (customProps !== undefined) normalized.custom_props = customProps

  const forceDenylistUnmount = asOptionalBoolean(source.force_denylist_unmount)
  if (forceDenylistUnmount !== undefined) {
    normalized.force_denylist_unmount = forceDenylistUnmount
  }

  const hideMaps = normalizeStringList(source.hide_maps)
  if (hideMaps !== undefined) {
    normalized.hide_maps = hideMaps
  }

  const companionResetprop = asOptionalBoolean(source.companion_resetprop)
  if (companionResetprop !== undefined) {
    normalized.companion_resetprop = companionResetprop
  }

  return normalized
}

export function sanitizeTemplate(input: unknown): Template {
  const source = isRecord(input) ? input : {}
  const normalized: Template = {
    ...normalizeDeviceInfoFields(source),
  }

  const packages = normalizeStringList(source.packages)
  if (packages !== undefined) {
    normalized.packages = packages
  }

  const meta = extractTemplateMeta(source)
  if (meta !== undefined) {
    Object.assign(normalized, meta)
  }

  return normalized
}

export function sanitizeAppConfig(input: unknown): AppConfig | null {
  const source = isRecord(input) ? input : {}
  const packageName = asOptionalString(source.package)

  if (!packageName) {
    return null
  }

  const normalized: AppConfig = {
    package: packageName,
    ...normalizeDeviceInfoFields(source),
  }

  return normalized
}

export function sanitizeConfigForSave(input: Config): Config {
  const normalized: Config = {}

  if (input.default_force_denylist_unmount === true) {
    normalized.default_force_denylist_unmount = true
  }

  const defaultHideMaps = normalizeStringList(input.default_hide_maps)
  if (defaultHideMaps !== undefined) {
    normalized.default_hide_maps = defaultHideMaps
  }

  if (input.debug === true) {
    normalized.debug = true
  }

  if (isRecord(input.templates)) {
    const templates = Object.entries(input.templates).reduce<Record<string, Template>>(
      (result, [name, template]) => {
        const templateName = name.trim()
        if (!templateName) {
          return result
        }

        const sanitizedTemplate = sanitizeTemplate(template)
        if (Object.keys(sanitizedTemplate).length > 0) {
          result[templateName] = sanitizedTemplate
        }

        return result
      },
      {}
    )

    if (Object.keys(templates).length > 0) {
      normalized.templates = templates
    }
  }

  if (Array.isArray(input.apps)) {
    const apps = input.apps
      .map((appConfig) => sanitizeAppConfig(appConfig))
      .filter((appConfig): appConfig is AppConfig => appConfig !== null)

    if (apps.length > 0) {
      normalized.apps = apps
    }
  }

  return normalized
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

export function validateConfigShape(value: unknown): asserts value is Config {
  if (!isRecord(value)) {
    throw new Error('Invalid config root: expected table/object')
  }

  if (
    value.default_force_denylist_unmount !== undefined &&
    typeof value.default_force_denylist_unmount !== 'boolean'
  ) {
    throw new Error('Invalid default_force_denylist_unmount: expected boolean')
  }

  if (value.debug !== undefined && typeof value.debug !== 'boolean') {
    throw new Error('Invalid debug: expected boolean')
  }

  if (value.default_hide_maps !== undefined && !isStringArray(value.default_hide_maps)) {
    throw new Error('Invalid default_hide_maps: expected string array')
  }

  if (value.apps !== undefined) {
    if (!Array.isArray(value.apps)) {
      throw new Error('Invalid apps: expected array')
    }
    for (let i = 0; i < value.apps.length; i += 1) {
      const app = value.apps[i]
      if (!isRecord(app)) {
        throw new Error(`Invalid apps[${i}]: expected object`)
      }
      if (app.package !== undefined && typeof app.package !== 'string') {
        throw new Error(`Invalid apps[${i}].package: expected string`)
      }
      if (app.custom_props !== undefined && !isRecord(app.custom_props)) {
        throw new Error(`Invalid apps[${i}].custom_props: expected object`)
      }
      if (app.hide_maps !== undefined && !isStringArray(app.hide_maps)) {
        throw new Error(`Invalid apps[${i}].hide_maps: expected string array`)
      }
    }
  }

  if (value.templates !== undefined) {
    if (!isRecord(value.templates)) {
      throw new Error('Invalid templates: expected object')
    }
    for (const [name, tpl] of Object.entries(value.templates)) {
      if (!isRecord(tpl)) {
        throw new Error(`Invalid templates.${name}: expected object`)
      }
      if (tpl.packages !== undefined && !isStringArray(tpl.packages)) {
        throw new Error(`Invalid templates.${name}.packages: expected string array`)
      }
      if (tpl.custom_props !== undefined && !isRecord(tpl.custom_props)) {
        throw new Error(`Invalid templates.${name}.custom_props: expected object`)
      }
      if (tpl.hide_maps !== undefined && !isStringArray(tpl.hide_maps)) {
        throw new Error(`Invalid templates.${name}.hide_maps: expected string array`)
      }
    }
  }
}

export type TemplateEntry = { name: string; template: Template }

/**
 * 找出被多个模板同时声明的包名。
 *
 * 运行时（src/config.rs find_template_for_package）只取书写顺序最先的那一个模板，
 * 其余被静默丢弃——这是「明明配了 A 机型却生效了 B 机型」的成因。
 * 返回按包名字母序排列的条目，便于 UI 稳定展示。
 *
 * @param entries 模板条目，**必须按 config.toml 的书写顺序传入**（UI 顺序即运行时优先级）
 */
export function findConflictingPackages(
  entries: readonly TemplateEntry[]
): Array<{ packageName: string; templates: string[] }> {
  const claimants = new Map<string, string[]>()

  entries.forEach(({ name, template }) => {
    for (const pkg of template.packages ?? []) {
      const list = claimants.get(pkg)
      if (list) {
        // 同一模板内重复写同一个包名不算冲突
        if (!list.includes(name)) list.push(name)
      } else {
        claimants.set(pkg, [name])
      }
    }
  })

  return Array.from(claimants.entries())
    .filter(([, names]) => names.length > 1)
    .map(([packageName, templates]) => ({ packageName, templates }))
    .sort((a, b) => a.packageName.localeCompare(b.packageName))
}

/**
 * 某个包名被哪些模板声明（按传入顺序）。长度 > 1 即为配置歧义。
 */
export function templatesClaimingPackage(
  entries: readonly TemplateEntry[],
  packageName: string
): string[] {
  return entries
    .filter(({ template }) => (template.packages ?? []).includes(packageName))
    .map(({ name }) => name)
}

export function mergeTemplateWithExisting(
  existing: Template | undefined,
  next: Template
): Template {
  const merged = {
    ...(existing || {}),
    ...next,
  } as Template

  if (next.custom_props === undefined && existing?.custom_props !== undefined) {
    merged.custom_props = existing.custom_props
  }

  return merged
}

export function mergeAppConfigWithExisting(
  existing: AppConfig | undefined,
  next: AppConfig
): AppConfig {
  const merged = {
    ...(existing || {}),
    ...next,
  } as AppConfig

  if (next.custom_props === undefined && existing?.custom_props !== undefined) {
    merged.custom_props = existing.custom_props
  }

  return merged
}

export function extractTemplateMeta(input: unknown): TemplateMeta | undefined {
  const source = isRecord(input) ? input : {}
  const meta: TemplateMeta = {}

  const version = asOptionalString(source.version)
  if (version !== undefined) {
    meta.version = version
  }

  const versionCode = asOptionalInteger(source.version_code)
  if (versionCode !== undefined) {
    meta.version_code = versionCode
  }

  const author = asOptionalString(source.author)
  if (author !== undefined) {
    meta.author = author
  }

  const description = asOptionalString(source.description)
  if (description !== undefined) {
    meta.description = description
  }

  return Object.keys(meta).length > 0 ? meta : undefined
}

function skipHorizontalWs(input: string, index: number): number {
  let i = index
  while (i < input.length && (input[i] === ' ' || input[i] === '\t')) {
    i += 1
  }
  return i
}

function parseBasicQuotedString(
  input: string,
  startIndex: number
): { value: string; nextIndex: number } | null {
  let i = startIndex + 1
  let out = ''
  while (i < input.length) {
    const ch = input[i]
    if (ch === '"') {
      return { value: out, nextIndex: i + 1 }
    }
    if (ch === '\r' || ch === '\n') {
      return null
    }
    if (ch === '\\') {
      i += 1
      if (i >= input.length) return null
      const esc = input[i]
      switch (esc) {
        case '"':
          out += '"'
          i += 1
          break
        case '\\':
          out += '\\'
          i += 1
          break
        case 'b':
          out += '\b'
          i += 1
          break
        case 't':
          out += '\t'
          i += 1
          break
        case 'n':
          out += '\n'
          i += 1
          break
        case 'f':
          out += '\f'
          i += 1
          break
        case 'r':
          out += '\r'
          i += 1
          break
        case 'u': {
          const hex = input.slice(i + 1, i + 5)
          if (!/^[0-9a-fA-F]{4}$/.test(hex)) return null
          out += String.fromCodePoint(parseInt(hex, 16))
          i += 5
          break
        }
        case 'U': {
          const hex = input.slice(i + 1, i + 9)
          if (!/^[0-9a-fA-F]{8}$/.test(hex)) return null
          out += String.fromCodePoint(parseInt(hex, 16))
          i += 9
          break
        }
        default:
          return null
      }
      continue
    }
    out += ch
    i += 1
  }
  return null
}

function parseLiteralQuotedString(
  input: string,
  startIndex: number
): { value: string; nextIndex: number } | null {
  const end = input.indexOf("'", startIndex + 1)
  if (end === -1) return null
  const value = input.slice(startIndex + 1, end)
  if (value.includes('\n') || value.includes('\r')) return null
  return { value, nextIndex: end + 1 }
}

function parseTomlDottedKey(
  input: string,
  startIndex: number
): { keys: string[]; nextIndex: number } | null {
  const keys: string[] = []
  let i = skipHorizontalWs(input, startIndex)

  while (i < input.length) {
    let seg: string
    if (input[i] === '"') {
      const parsed = parseBasicQuotedString(input, i)
      if (!parsed) return null
      seg = parsed.value
      i = parsed.nextIndex
    } else if (input[i] === "'") {
      const parsed = parseLiteralQuotedString(input, i)
      if (!parsed) return null
      seg = parsed.value
      i = parsed.nextIndex
    } else {
      const start = i
      while (i < input.length && /[A-Za-z0-9_-]/.test(input[i])) {
        i += 1
      }
      if (i === start) return null
      seg = input.slice(start, i)
    }

    keys.push(seg)
    i = skipHorizontalWs(input, i)
    if (i < input.length && input[i] === '.') {
      i = skipHorizontalWs(input, i + 1)
      continue
    }
    break
  }

  return keys.length > 0 ? { keys, nextIndex: i } : null
}

function isTrailingCommentOrWs(line: string, index: number): boolean {
  const i = skipHorizontalWs(line, index)
  return i >= line.length || line[i] === '#'
}

function updateMultilineDelimiter(
  line: string,
  activeDelimiter: '"""' | "'''" | null
): '"""' | "'''" | null {
  let i = 0
  let delim = activeDelimiter

  while (i < line.length) {
    if (delim === '"""') {
      if (line[i] === '\\') {
        i += 2
        continue
      }
      if (line.startsWith('"""', i)) {
        delim = null
        i += 3
        continue
      }
      i += 1
      continue
    }

    if (delim === "'''") {
      if (line.startsWith("'''", i)) {
        delim = null
        i += 3
        continue
      }
      i += 1
      continue
    }

    const ch = line[i]
    if (ch === '#') {
      break
    }
    if (line.startsWith('"""', i)) {
      delim = '"""'
      i += 3
      continue
    }
    if (line.startsWith("'''", i)) {
      delim = "'''"
      i += 3
      continue
    }
    if (ch === '"') {
      const parsed = parseBasicQuotedString(line, i)
      i = parsed ? parsed.nextIndex : line.length
      continue
    }
    if (ch === "'") {
      const parsed = parseLiteralQuotedString(line, i)
      i = parsed ? parsed.nextIndex : line.length
      continue
    }
    i += 1
  }

  return delim
}

interface TomlKeyPathEvent {
  kind: 'table' | 'assign'
  path: string[]
}

function scanTomlKeyPaths(rawToml: string): TomlKeyPathEvent[] {
  const events: TomlKeyPathEvent[] = []
  let currentTable: string[] = []
  let multilineDelim: '"""' | "'''" | null = null

  for (const line of rawToml.split(/\r?\n/)) {
    if (multilineDelim !== null) {
      multilineDelim = updateMultilineDelimiter(line, multilineDelim)
      continue
    }

    const i = skipHorizontalWs(line, 0)
    if (i >= line.length || line[i] === '#') {
      continue
    }

    if (line.startsWith('[[', i)) {
      const parsed = parseTomlDottedKey(line, i + 2)
      if (parsed) {
        const afterKey = skipHorizontalWs(line, parsed.nextIndex)
        if (line.startsWith(']]', afterKey) && isTrailingCommentOrWs(line, afterKey + 2)) {
          currentTable = parsed.keys
        }
      }
      continue
    }

    if (line[i] === '[') {
      const parsed = parseTomlDottedKey(line, i + 1)
      if (parsed) {
        const afterKey = skipHorizontalWs(line, parsed.nextIndex)
        if (line[afterKey] === ']' && isTrailingCommentOrWs(line, afterKey + 1)) {
          currentTable = parsed.keys
          events.push({ kind: 'table', path: parsed.keys })
        }
      }
      continue
    }

    const parsed = parseTomlDottedKey(line, i)
    if (parsed) {
      const afterKey = skipHorizontalWs(line, parsed.nextIndex)
      if (line[afterKey] === '=') {
        events.push({ kind: 'assign', path: [...currentTable, ...parsed.keys] })
        multilineDelim = updateMultilineDelimiter(line.slice(afterKey + 1), null)
        continue
      }
    }

    multilineDelim = updateMultilineDelimiter(line, null)
  }

  return events
}

export function extractTemplateOrderFromToml(rawToml: string): string[] {
  const order: string[] = []
  const seen = new Set<string>()

  for (const event of scanTomlKeyPaths(rawToml)) {
    if (event.path[0] === 'templates' && event.path.length >= 2) {
      const key = event.path[1]
      if (key && !seen.has(key)) {
        seen.add(key)
        order.push(key)
      }
    }
  }

  return order
}

export function extractTopLevelTableOrderFromToml(rawToml: string): string[] {
  const order: string[] = []
  const seen = new Set<string>()

  for (const event of scanTomlKeyPaths(rawToml)) {
    if (event.path.length >= 1) {
      const key = event.path[0]
      if (key && !seen.has(key)) {
        seen.add(key)
        order.push(key)
      }
    }
  }

  return order
}

export function stringifyConfigWithOrder(config: Config, templateOrder: string[]): string {
  const { templates, ...rest } = config
  const sections: string[] = []

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const head = stringifyToml(rest as any).trim()
  if (head) {
    sections.push(head)
  }

  if (templates) {
    const orderedNames: string[] = []
    const seen = new Set<string>()

    for (const name of templateOrder) {
      if (Object.prototype.hasOwnProperty.call(templates, name) && !seen.has(name)) {
        seen.add(name)
        orderedNames.push(name)
      }
    }
    for (const name of Object.keys(templates)) {
      if (!seen.has(name)) {
        seen.add(name)
        orderedNames.push(name)
      }
    }

    for (const name of orderedNames) {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const block = stringifyToml({ templates: { [name]: templates[name] } } as any).trim()
      if (block) {
        sections.push(block)
      }
    }
  }

  return sections.length > 0 ? `${sections.join('\n\n')}\n` : ''
}
