// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import { register } from 'node:module'

const hooksSource = `
import { accessSync } from 'node:fs'
import { fileURLToPath, pathToFileURL } from 'node:url'
import path from 'node:path'

const mockKsuUrl = ${JSON.stringify(new URL('./mockKsuAlt.mjs', import.meta.url).href)}

export async function resolve(specifier, context, nextResolve) {
  if (specifier === 'kernelsu-alt') {
    return { url: mockKsuUrl, shortCircuit: true }
  }
  if ((specifier.startsWith('./') || specifier.startsWith('../')) && !path.extname(specifier)) {
    const parentPath = context.parentURL ? fileURLToPath(context.parentURL) : process.cwd()
    const base = path.resolve(path.dirname(parentPath), specifier)
    for (const ext of ['.ts', '.mts', '.js', '.mjs']) {
      try {
        accessSync(base + ext)
        return { url: pathToFileURL(base + ext).href, shortCircuit: true }
      } catch {
        // try next
      }
    }
  }
  return nextResolve(specifier, context)
}
`

register(`data:text/javascript,${encodeURIComponent(hooksSource)}`)
