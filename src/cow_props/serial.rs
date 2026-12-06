// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

//! `properties_serial` 的进程私有载体。
//!
//! `MmapPropArea::update()` 需要一个可写的 `serial_pa` 来 bump 全局 serial；
//! 用匿名区承载这次 bump，真实 `/dev/__properties__/properties_serial` 保持 `r--s`。

use std::ops::{Deref, DerefMut};

use prop_rs_android::mmap_prop_area::MmapPropArea;

use super::area::open_area;
use super::inplace::ensure_prop_area_private;
use super::mappings::PropAreaMapping;

// ── Serial area ──────────────────────────────────────────────────────────

/// `serial_pa` 包装：私有匿名区用完随作用域 drop 自动 `munmap`（不泄漏无名 `rw-p` VMA）；
/// 降级原地 COW 映射由 bionic 持有，须 `ManuallyDrop` 保持映射存活。
pub(super) enum SerialArea {
    Owned(MmapPropArea),
    Borrowed(std::mem::ManuallyDrop<MmapPropArea>),
}

impl Deref for SerialArea {
    type Target = MmapPropArea;

    fn deref(&self) -> &Self::Target {
        match self {
            Self::Owned(area) => area,
            Self::Borrowed(area) => area,
        }
    }
}

impl DerefMut for SerialArea {
    fn deref_mut(&mut self) -> &mut Self::Target {
        match self {
            Self::Owned(area) => area,
            Self::Borrowed(area) => area,
        }
    }
}

/// 准备 `MmapPropArea::update()` 需要的 `serial_pa`。
///
/// - `private = true`（私有副本路径）：用一个**临时进程私有匿名区**承载 serial bump，
///   真实 `/dev/__properties__/properties_serial` 映射保持 `r--s`；patch 结束自动 drop 回收。
/// - 降级：沿用原地 COW remap。
pub(super) fn prepare_serial_area(
    mappings: &[PropAreaMapping],
    private: bool,
) -> anyhow::Result<SerialArea> {
    if !private {
        return cow_serial_area(mappings);
    }

    let serial_mapping = mappings
        .iter()
        .find(|m| m.path.ends_with("/properties_serial"))
        .ok_or_else(|| anyhow::anyhow!("properties_serial mapping not found"))?;

    // 只读访问原区（仅用于取 pa_size），实际写入落在临时匿名副本上，用完即 munmap。
    let src = open_area(
        serial_mapping.start,
        serial_mapping.end - serial_mapping.start,
    )?;
    Ok(SerialArea::Owned(MmapPropArea::new_anon_from(&src)?))
}

/// 找到 `properties_serial` mapping 并 COW remap，构造 `MmapPropArea`（降级路径）。
fn cow_serial_area(mappings: &[PropAreaMapping]) -> anyhow::Result<SerialArea> {
    let serial_mapping = mappings
        .iter()
        .find(|m| m.path.ends_with("/properties_serial"))
        .ok_or_else(|| anyhow::anyhow!("properties_serial mapping not found"))?;

    ensure_prop_area_private(serial_mapping.start as *const u8, mappings)?;

    let size = serial_mapping.end - serial_mapping.start;
    Ok(SerialArea::Borrowed(open_area(serial_mapping.start, size)?))
}
