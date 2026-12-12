// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  parseFirstTemplateFromToml,
  parseTemplatesFromToml,
  stringifyTemplatesToToml,
} from '../src/utils/templateTransfer.ts'

test('parseTemplatesFromToml and stringifyTemplatesToToml preserve numeric order (BUG-20)', () => {
  const input = `
[templates.Alpha]
model = "A"

[templates.123]
model = "B"

[templates."C]1"]
model = "C"
`
  const parsed = parseTemplatesFromToml(input)
  assert.deepEqual(parsed.order, ['Alpha', '123', 'C]1'])

  const exported = stringifyTemplatesToToml(parsed.templates, parsed.order)
  const reparsed = parseTemplatesFromToml(exported)
  assert.deepEqual(reparsed.order, ['Alpha', '123', 'C]1'])
})

test('parseFirstTemplateFromToml respects TOML order even when first key is non-numeric after numeric', () => {
  const input = `
[templates.Alpha]
model = "First"

[templates.123]
model = "Second"
`
  const first = parseFirstTemplateFromToml(input)
  assert.equal(first.defaultName, 'Alpha')
  assert.equal(first.templateData.model, 'First')
})

test('parseTemplatesFromToml preserves bare-table order', () => {
  const input = `
[Zebra]
model = "Z"

[100]
model = "N"
`
  const parsed = parseTemplatesFromToml(input)
  assert.deepEqual(parsed.order, ['Zebra', '100'])
})
