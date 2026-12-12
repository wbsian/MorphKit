// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

function getMock() {
  return globalThis.__MORPHKIT_TEST_KSU__ || {}
}

export async function exec(cmd) {
  const fn = getMock().exec
  if (typeof fn === 'function') return fn(cmd)
  return { errno: 0, stdout: '', stderr: '' }
}

export function toast(msg) {
  const fn = getMock().toast
  if (typeof fn === 'function') fn(msg)
}

export async function listPackages(type) {
  const fn = getMock().listPackages
  if (typeof fn === 'function') return fn(type)
  return []
}

export async function getPackagesInfo(pkgs) {
  const fn = getMock().getPackagesInfo
  if (typeof fn === 'function') return fn(pkgs)
  return []
}

export const pm = {
  get support() {
    return Boolean(getMock().pm?.support)
  },
  async listPackages(type) {
    const fn = getMock().pm?.listPackages
    return typeof fn === 'function' ? fn(type) : []
  },
  async getPackagesInfo(pkgs) {
    const fn = getMock().pm?.getPackagesInfo
    return typeof fn === 'function' ? fn(pkgs) : []
  },
}

export const io = {
  get support() {
    return Boolean(getMock().io?.support)
  },
  File(p) {
    const fn = getMock().io?.File
    if (typeof fn === 'function') return fn(p)
    return {
      isFile: () => false,
      exists: () => false,
      mkdirs: () => true,
      delete: () => true,
      renameTo: () => false,
    }
  },
  FileInputStream() {
    const fn = getMock().io?.FileInputStream
    if (typeof fn === 'function') return fn()
    return { open: () => null, read: () => null, close: () => {} }
  },
  FileOutputStream() {
    const fn = getMock().io?.FileOutputStream
    if (typeof fn === 'function') return fn()
    return { open: () => null, write: () => false, flush: () => {}, close: () => {} }
  },
}
