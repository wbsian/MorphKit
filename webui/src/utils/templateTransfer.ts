// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import { parse as parseToml } from 'smol-toml'
import {
  extractTemplateOrderFromToml,
  extractTopLevelTableOrderFromToml,
  sanitizeConfigForSave,
  sanitizeTemplate,
  stringifyConfigWithOrder,
} from './config'
import type { Template } from '../types'

export interface ParsedTemplates {
  templates: Record<string, Template>
  order: string[]
}

const TEMPLATE_SIGNAL_KEYS = [
  'manufacturer',
  'brand',
  'model',
  'device',
  'product',
  'hardware',
  'board',
  'soc_model',
  'name',
  'marketname',
  'fingerprint',
  'build_id',
  'display_id',
  'incremental',
  'security_patch',
  'characteristics',
  'android_version',
  'sdk_int',
  'dpi',
  'custom_props',
  'force_denylist_unmount',
  'hide_maps',
  'companion_resetprop',
]

type UnknownRecord = Record<string, unknown>

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function hasTemplatePayload(value: unknown): boolean {
  if (!isRecord(value)) {
    return false
  }

  return TEMPLATE_SIGNAL_KEYS.some((key) => value[key] !== undefined)
}

function collectTemplates(source: UnknownRecord, preferredOrder: string[]): ParsedTemplates {
  const templates: Record<string, Template> = {}
  const order: string[] = []
  const seen = new Set<string>()

  const pushEntry = (rawName: string, value: unknown) => {
    const normalizedName = rawName.trim()
    if (!normalizedName || seen.has(normalizedName) || !hasTemplatePayload(value)) {
      return
    }
    const template = sanitizeTemplate(value)
    if (Object.keys(template).length > 0) {
      seen.add(normalizedName)
      templates[normalizedName] = template
      order.push(normalizedName)
    }
  }

  for (const name of preferredOrder) {
    if (Object.prototype.hasOwnProperty.call(source, name)) {
      pushEntry(name, source[name])
    }
  }
  for (const [name, value] of Object.entries(source)) {
    pushEntry(name, value)
  }

  return { templates, order }
}

export function parseTemplatesFromToml(content: string): ParsedTemplates {
  const trimmed = content.trim()
  if (!trimmed) {
    throw new Error('TOML content is empty')
  }

  let parsed: unknown
  try {
    parsed = parseToml(trimmed)
  } catch {
    throw new Error('Invalid TOML content')
  }

  if (isRecord(parsed) && isRecord(parsed.templates)) {
    const result = collectTemplates(parsed.templates, extractTemplateOrderFromToml(trimmed))
    if (result.order.length > 0) {
      return result
    }
  }

  if (hasTemplatePayload(parsed)) {
    const template = sanitizeTemplate(parsed)
    if (Object.keys(template).length > 0) {
      return {
        templates: { imported_template: template },
        order: ['imported_template'],
      }
    }
  }

  if (isRecord(parsed)) {
    const result = collectTemplates(parsed, extractTopLevelTableOrderFromToml(trimmed))
    if (result.order.length > 0) {
      return result
    }
  }

  throw new Error('No valid templates found in TOML content')
}

export function parseFirstTemplateFromToml(content: string): {
  templateData: Template
  defaultName: string
} {
  const { templates, order } = parseTemplatesFromToml(content)
  const defaultName = order[0]
  const templateData = defaultName ? templates[defaultName] : undefined

  if (!defaultName || !templateData) {
    throw new Error('No valid template data found')
  }

  return {
    templateData,
    defaultName,
  }
}

export function stringifyTemplatesToToml(
  templates: Record<string, Template>,
  order?: string[]
): string {
  if (Object.keys(templates).length === 0) {
    throw new Error('No templates selected')
  }

  const config = sanitizeConfigForSave({
    templates,
  })

  if (!config.templates || Object.keys(config.templates).length === 0) {
    throw new Error('No valid templates selected')
  }

  return stringifyConfigWithOrder(config, order ?? Object.keys(config.templates))
}

export async function copyTextToClipboard(text: string) {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard?.writeText &&
    typeof window !== 'undefined' &&
    window.isSecureContext
  ) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // fall through to legacy copy path
    }
  }

  if (typeof document === 'undefined') {
    return false
  }

  const textarea = document.createElement('textarea')
  textarea.value = text
  textarea.setAttribute('readonly', '')
  textarea.style.position = 'fixed'
  textarea.style.top = '-9999px'
  textarea.style.left = '-9999px'
  document.body.appendChild(textarea)

  try {
    textarea.select()
    textarea.setSelectionRange(0, text.length)
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    document.body.removeChild(textarea)
  }
}
