// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse as parseToml } from 'smol-toml'
import {
  sanitizeConfigForSave,
  sanitizeTemplate,
  stringifyConfigWithOrder,
  validateConfigShape,
} from '../src/utils/config.ts'
import type { BuiltinTemplateBundle, Template } from '../src/types/index.ts'

test('all 916 builtin templates preserve metadata and round-trip cleanly (BUG-11)', () => {
  const raw = readFileSync(new URL('../src/data/builtinTemplates.json', import.meta.url), 'utf8')
  const bundle = JSON.parse(raw) as BuiltinTemplateBundle
  assert.equal(bundle.items.length, 916)

  const templates: Record<string, Template> = {}
  const order: string[] = []
  let missingAuthorCount = 0

  for (const item of bundle.items) {
    const sanitized = sanitizeTemplate({
      ...item.template,
      ...(item.meta ?? {}),
    })
    assert.ok(Object.keys(sanitized).length > 0, `Empty sanitized template: ${item.name}`)
    if (item.meta?.author && sanitized.author !== item.meta.author) {
      missingAuthorCount += 1
    }
    templates[item.name] = sanitized
    order.push(item.name)
  }

  assert.equal(missingAuthorCount, 0)

  const toml = stringifyConfigWithOrder(sanitizeConfigForSave({ templates }), order)
  const reparsed = parseToml(toml)
  validateConfigShape(reparsed)
  assert.equal(Object.keys(reparsed.templates || {}).length, 916)
})
