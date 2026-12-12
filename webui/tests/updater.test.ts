// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Modified by sian (2026) for MorphKit

import test from 'node:test'
import assert from 'node:assert/strict'
import {
  compareSemver,
  downloadAndInstallUpdate,
  isUpdateAvailable,
  parseGithubReleasePayload,
  parseSemver,
  parseUpdateManifest,
} from '../src/utils/updater.ts'

test('parseSemver and compareSemver handle release tags and build suffixes', () => {
  assert.deepEqual(parseSemver('v1.2.2 (01e795c-release)'), [1, 2, 2])
  assert.deepEqual(parseSemver('1.2.3-beta+1'), [1, 2, 3])
  assert.equal(parseSemver('unknown'), null)
  assert.equal(compareSemver('v1.2.3', 'v1.2.2 (01e795c-release)'), 1)
  assert.equal(compareSemver('v1.2.2', '1.2.2'), 0)
  assert.equal(compareSemver('v1.2.1', 'v1.2.2'), -1)
})

test('isUpdateAvailable prioritizes semver over legacy versionCode', () => {
  const remoteSame = {
    version: 'v1.2.2',
    versionCode: 100010202,
    zipUrl: 'https://example.com/a.zip',
  }
  // Legacy date-based versionCode (20261212) vs semver 100010202 on same version must NOT trigger
  assert.equal(isUpdateAvailable('v1.2.2 (01e795c-release)', 20261212, remoteSame), false)

  const remoteNew = { ...remoteSame, version: 'v1.2.3', versionCode: 100010203 }
  assert.equal(isUpdateAvailable('v1.2.2 (01e795c-release)', 20261212, remoteNew), true)

  // Non-semver fallback uses versionCode
  assert.equal(
    isUpdateAvailable('custom', 100, {
      version: 'nightly',
      versionCode: 101,
      zipUrl: 'https://example.com/b.zip',
    }),
    true
  )
})

test('parseUpdateManifest and parseGithubReleasePayload validate HTTPS and SHA-256', () => {
  const valid = parseUpdateManifest({
    version: 'v1.2.3',
    versionCode: 100010203,
    zipUrl:
      'https://github.com/wbsian/MorphKit/releases/download/v1.2.3/MorphKit-v1.2.3-release.zip',
    sha256: 'A'.repeat(64),
    notes: 'fix',
  })
  assert.ok(valid)
  assert.equal(valid.sha256, 'a'.repeat(64))

  assert.equal(
    parseUpdateManifest({
      version: 'v1.2.3',
      zipUrl: 'http://insecure.example.com/a.zip',
    }),
    null
  )

  const gh = parseGithubReleasePayload({
    tag_name: 'v1.2.3',
    body: 'release notes',
    assets: [
      {
        name: 'MorphKit-v1.2.3-release.zip',
        browser_download_url:
          'https://github.com/wbsian/MorphKit/releases/download/v1.2.3/MorphKit-v1.2.3-release.zip',
        digest: `sha256:${'b'.repeat(64)}`,
      },
    ],
  })
  assert.ok(gh)
  assert.equal(gh.sha256, 'b'.repeat(64))
  assert.equal(gh.notes, 'release notes')
})

test('downloadAndInstallUpdate verifies SHA-256 and flashes with MORPHKIT_KEEP_CONFIG=1', async () => {
  const commands: string[] = []
  const expectedSha = 'c'.repeat(64)
  globalThis.__MORPHKIT_TEST_KSU__ = {
    exec: async (cmd: string) => {
      commands.push(cmd)
      if (cmd.includes('dd if=')) return { errno: 0, stdout: 'PK', stderr: '' }
      if (cmd.includes('sha256sum'))
        return { errno: 0, stdout: `${expectedSha}  /tmp/u.zip\n`, stderr: '' }
      if (cmd.includes('ksud:/data/adb/ksud'))
        return { errno: 0, stdout: 'ksud:/data/adb/ksud\n', stderr: '' }
      return { errno: 0, stdout: '', stderr: '' }
    },
  }

  const res = await downloadAndInstallUpdate({
    version: 'v1.2.3',
    versionCode: 100010203,
    zipUrl:
      'https://github.com/wbsian/MorphKit/releases/download/v1.2.3/MorphKit-v1.2.3-release.zip',
    sha256: expectedSha,
  })
  assert.equal(res.installed, true)
  assert.equal(res.manager, 'ksud')
  assert.ok(commands.some((c) => c.includes('touch ') && c.includes('.keep_config')))
  assert.ok(
    commands.some((c) => c.includes('MORPHKIT_KEEP_CONFIG=1') && c.includes('module install'))
  )
  assert.ok(commands.some((c) => c.includes('rm -f ') && c.includes('.keep_config')))

  // Mismatch must abort before installing
  commands.length = 0
  globalThis.__MORPHKIT_TEST_KSU__ = {
    exec: async (cmd: string) => {
      commands.push(cmd)
      if (cmd.includes('dd if=')) return { errno: 0, stdout: 'PK', stderr: '' }
      if (cmd.includes('sha256sum'))
        return { errno: 0, stdout: `${'d'.repeat(64)}  /tmp/u.zip\n`, stderr: '' }
      return { errno: 0, stdout: '', stderr: '' }
    },
  }

  await assert.rejects(
    () =>
      downloadAndInstallUpdate({
        version: 'v1.2.3',
        versionCode: 100010203,
        zipUrl:
          'https://github.com/wbsian/MorphKit/releases/download/v1.2.3/MorphKit-v1.2.3-release.zip',
        sha256: expectedSha,
      }),
    /SHA-256 checksum mismatch/
  )
  assert.ok(!commands.some((c) => c.includes('module install')))
})
