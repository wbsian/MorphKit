// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import test from 'node:test'
import assert from 'node:assert/strict'
import { parse as parseToml } from 'smol-toml'
import { extractTemplateOrderFromToml, stringifyConfigWithOrder } from '../src/utils/config.ts'
import type { Config } from '../src/types/index.ts'

test('extractTemplateOrderFromToml preserves numeric template names after alpha names', () => {
  const toml = `
[templates.Alpha]
model = "one"

[templates.123]
model = "two"

[templates.Beta]
model = "three"
`
  assert.deepEqual(extractTemplateOrderFromToml(toml), ['Alpha', '123', 'Beta'])

  const parsed = parseToml(toml) as Config
  const serialized = stringifyConfigWithOrder(parsed, ['Alpha', '123', 'Beta'])
  assert.deepEqual(extractTemplateOrderFromToml(serialized), ['Alpha', '123', 'Beta'])
})

test('extractTemplateOrderFromToml captures subtable-only templates (BUG-19)', () => {
  const config: Config = {
    templates: {
      A: { custom_props: { a: 'b' } },
      '123': { model: 'd' },
      C: { model: 's' },
    },
  }
  const serialized = stringifyConfigWithOrder(config, ['A', '123', 'C'])
  assert.match(serialized, /\[templates\.A\.custom_props\]/)
  assert.deepEqual(extractTemplateOrderFromToml(serialized), ['A', '123', 'C'])
})

test('extractTemplateOrderFromToml handles brackets, dots, and quotes in template names (BUG-21)', () => {
  const toml = `
[templates.A]
model = "a"

[templates."B]1"]
model = "b"

[templates.'[测试]设备']
model = "c"

[templates."Device [2026]"]
model = "d"

[templates."Samsung [Ultra]".custom_props]
"ro.test" = "1"

[templates."My.Device"]
model = "e"

[templates."设备 \\"特别版\\""]
model = "f"
`
  assert.deepEqual(extractTemplateOrderFromToml(toml), [
    'A',
    'B]1',
    '[测试]设备',
    'Device [2026]',
    'Samsung [Ultra]',
    'My.Device',
    '设备 "特别版"',
  ])
})

test('extractTemplateOrderFromToml ignores headers inside multiline strings and [[apps]]', () => {
  const toml = `
[[apps]]
package = "com.example.app"
model = "ignored"

[templates.RealFirst]
fingerprint = """
[templates.FakeInsideMultiline]
model = "nope"
"""

[templates.RealSecond]
model = "ok"
`
  assert.deepEqual(extractTemplateOrderFromToml(toml), ['RealFirst', 'RealSecond'])
})
