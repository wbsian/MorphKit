// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

/**
 * 最小 ZIP 读取器：只为「从 Magisk 模块 ZIP 里取出 system.prop」这一件事服务。
 *
 * 不依赖设备、不落盘——ZIP 在 WebView 里直接解析，因此不需要把用户的 zip
 * 上传到 /data/local/tmp 再 fork `device_faker_cli`。
 *
 * 支持 stored(0) 与 deflate(8) 两种存储方式（模块 zip 只会用这两种）；
 * ZIP64 直接报错（模块 zip 远不会超过 4 GiB）。
 */

const SIG_EOCD = 0x06054b50
const SIG_CENTRAL_DIR = 0x02014b50
const SIG_LOCAL_FILE = 0x04034b50
const EOCD_MIN_SIZE = 22
const MAX_COMMENT = 0xffff
const CENTRAL_HEADER_SIZE = 46
const LOCAL_HEADER_SIZE = 30
const MAX_PROPERTY_SIZE = 1024 * 1024

const METHOD_STORED = 0
const METHOD_DEFLATE = 8

function findEndOfCentralDirectory(view: DataView): number {
  for (let offset = view.byteLength - EOCD_MIN_SIZE; offset >= 0; offset -= 1) {
    if (
      view.getUint32(offset, true) === SIG_EOCD &&
      offset + EOCD_MIN_SIZE + view.getUint16(offset + 20, true) === view.byteLength
    ) {
      return offset
    }
  }
  throw new Error('not a ZIP archive (missing end of central directory)')
}

async function inflateRaw(data: Blob, size: number): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('this WebView cannot inflate deflate entries (no DecompressionStream)')
  }

  const reader = data.stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const output = new Uint8Array(size)
  let written = 0
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      if (written + value.length > size) {
        await reader.cancel()
        throw new Error('system.prop exceeds its declared size')
      }
      output.set(value, written)
      written += value.length
    }
  } finally {
    reader.releaseLock()
  }
  if (written !== size) throw new Error('truncated system.prop')
  return output
}

/** 只解压中央目录中首个匹配的 system.prop，保留原有的归档顺序。 */
export async function readZipSystemProp(file: Blob): Promise<string> {
  const tailOffset = Math.max(0, file.size - EOCD_MIN_SIZE - MAX_COMMENT)
  const tail = new DataView(await file.slice(tailOffset).arrayBuffer())
  const eocd = findEndOfCentralDirectory(tail)

  const totalEntries = tail.getUint16(eocd + 10, true)
  const centralDirSize = tail.getUint32(eocd + 12, true)
  const centralDirOffset = tail.getUint32(eocd + 16, true)

  if (totalEntries === 0xffff || centralDirSize === 0xffffffff || centralDirOffset === 0xffffffff) {
    throw new Error('ZIP64 archives are not supported')
  }

  if (
    tail.getUint16(eocd + 4, true) !== 0 ||
    tail.getUint16(eocd + 6, true) !== 0 ||
    tail.getUint16(eocd + 8, true) !== totalEntries ||
    centralDirOffset + centralDirSize > tailOffset + eocd
  ) {
    throw new Error('invalid ZIP central directory')
  }

  const decoder = new TextDecoder()
  const buffer = await file.slice(centralDirOffset, centralDirOffset + centralDirSize).arrayBuffer()
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  let cursor = 0

  for (let index = 0; index < totalEntries; index += 1) {
    if (
      cursor + CENTRAL_HEADER_SIZE > bytes.length ||
      view.getUint32(cursor, true) !== SIG_CENTRAL_DIR
    ) {
      throw new Error('corrupted ZIP (bad central directory signature)')
    }

    const flags = view.getUint16(cursor + 8, true)
    const method = view.getUint16(cursor + 10, true)
    const compressedSize = view.getUint32(cursor + 20, true)
    const size = view.getUint32(cursor + 24, true)
    const nameLength = view.getUint16(cursor + 28, true)
    const extraLength = view.getUint16(cursor + 30, true)
    const commentLength = view.getUint16(cursor + 32, true)
    const localOffset = view.getUint32(cursor + 42, true)
    const nameStart = cursor + CENTRAL_HEADER_SIZE
    const nameEnd = nameStart + nameLength
    cursor = nameEnd + extraLength + commentLength
    if (cursor > bytes.length) {
      throw new Error('truncated ZIP central directory')
    }
    const name = decoder.decode(bytes.subarray(nameStart, nameEnd))
    if (name.slice(name.lastIndexOf('/') + 1).toLowerCase() !== 'system.prop') continue

    if ((flags & 1) !== 0 || size > MAX_PROPERTY_SIZE || compressedSize > MAX_PROPERTY_SIZE * 2) {
      throw new Error('system.prop is encrypted or too large')
    }
    if (localOffset + LOCAL_HEADER_SIZE > centralDirOffset) {
      throw new Error('invalid system.prop offset')
    }
    const local = new DataView(
      await file.slice(localOffset, localOffset + LOCAL_HEADER_SIZE).arrayBuffer()
    )
    if (local.getUint32(0, true) !== SIG_LOCAL_FILE || local.getUint16(8, true) !== method) {
      throw new Error(`corrupted ZIP (bad local header for ${name})`)
    }

    const dataOffset =
      localOffset + LOCAL_HEADER_SIZE + local.getUint16(26, true) + local.getUint16(28, true)
    if (dataOffset + compressedSize > centralDirOffset) {
      throw new Error('truncated system.prop data')
    }
    const raw = file.slice(dataOffset, dataOffset + compressedSize)

    if (method === METHOD_STORED) {
      if (compressedSize !== size) throw new Error('invalid stored system.prop size')
      return decoder.decode(await raw.arrayBuffer())
    }
    if (method === METHOD_DEFLATE) return decoder.decode(await inflateRaw(raw, size))
    throw new Error(`unsupported compression method ${method} in ${name}`)
  }

  throw new Error('system.prop not found in ZIP archive')
}
