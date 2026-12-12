// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import test from 'node:test'
import assert from 'node:assert/strict'
import { parse as parseToml } from 'smol-toml'
import {
  sanitizeConfigForSave,
  sanitizeTemplate,
  validateConfigShape,
} from '../src/utils/config.ts'
import type { Config } from '../src/types/index.ts'

test('validateConfigShape rejects malformed root, apps, and templates (BUG-18)', () => {
  assert.throws(() => validateConfigShape(parseToml('apps = "abc"')), /Invalid apps/)
  assert.throws(() => validateConfigShape(parseToml('templates = "oops"')), /Invalid templates/)
  assert.throws(
    () => validateConfigShape(parseToml('[templates]\nfoo = "bar"')),
    /Invalid templates\.foo/
  )
  assert.throws(() => validateConfigShape(null), /Invalid config root/)
})

test('sanitizeConfigForSave drops empty templates and handles malformed inputs safely (BUG-17)', () => {
  const result = sanitizeConfigForSave({
    templates: {
      Empty: {},
    },
  })
  assert.deepEqual(result, {})
  assert.equal(Object.keys(sanitizeTemplate({})).length, 0)

  // Defensive check against runtime-malformed inputs
  const malformed = { apps: 'not-an-array', templates: 'not-an-object' } as unknown as Config
  assert.deepEqual(sanitizeConfigForSave(malformed), {})
})

test('sanitizeTemplate preserves __DELETE__ for sdk_int', () => {
  const tpl = sanitizeTemplate({ sdk_int: '__DELETE__', model: 'Pixel' })
  assert.equal(tpl.sdk_int, '__DELETE__')
  assert.equal(tpl.model, 'Pixel')
})
