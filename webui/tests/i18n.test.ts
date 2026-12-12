// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import test from 'node:test'
import assert from 'node:assert/strict'
import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { messages } from '../src/utils/i18n.ts'

function collectSourceFiles(dir: string): string[] {
  const files: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry)
    if (statSync(full).isDirectory()) {
      files.push(...collectSourceFiles(full))
    } else if (full.endsWith('.ts') || full.endsWith('.vue')) {
      files.push(full)
    }
  }
  return files
}

function getPath(obj: unknown, keyPath: string): unknown {
  return keyPath.split('.').reduce<unknown>((acc, part) => {
    if (acc && typeof acc === 'object') {
      return (acc as Record<string, unknown>)[part]
    }
    return undefined
  }, obj)
}

test('all static t() keys exist and are non-empty in zh, en, and tr', () => {
  const srcDir = fileURLToPath(new URL('../src', import.meta.url))
  const keyRe = /\bt\(\s*'([a-zA-Z0-9_.]+)'/g
  const keys = new Set<string>()

  for (const file of collectSourceFiles(srcDir)) {
    const content = readFileSync(file, 'utf8')
    for (const match of content.matchAll(keyRe)) {
      keys.add(match[1])
    }
  }

  const missing: string[] = []
  for (const locale of ['zh', 'en', 'tr'] as const) {
    for (const key of keys) {
      const val = getPath(messages[locale], key)
      if (typeof val !== 'string' || val.length === 0) {
        missing.push(`${locale}:${key}`)
      }
    }
  }

  assert.deepEqual(missing, [])
})
