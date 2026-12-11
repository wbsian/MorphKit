// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

//! 属性机械层：resetprop 写入/删除、批量备份采样、按需属性区 rebuild。

use std::collections::{HashMap, HashSet};

use log::{info, warn};
use prop_rs_android::{resetprop::ResetProp, sys_prop};

use super::protocol::RestoreRequest;

/// Rebuild property areas for ALL distinct contexts touched by the given keys.
pub(super) fn rebuild_all_contexts<'a>(keys_iter: impl Iterator<Item = &'a str>) {
    let mut contexts: HashSet<String> = HashSet::new();
    for key in keys_iter {
        if let Ok(ctx) = sys_prop::get_context(key) {
            contexts.insert(ctx);
        }
    }
    for ctx in &contexts {
        if let Err(e) = sys_prop::rebuild(ctx, false, false) {
            warn!("prop area rebuild for {ctx} failed (non-fatal): {e}");
        }
        if let Err(e) = sys_prop::rebuild(ctx, false, true) {
            warn!("appcompat prop area rebuild for {ctx} failed (non-fatal): {e}");
        }
    }
}

pub(super) fn restore_properties(request: RestoreRequest) -> anyhow::Result<()> {
    if request.props.is_empty() {
        return Ok(());
    }

    let rp = new_resetprop()?;
    let mut first_err: Option<anyhow::Error> = None;
    let mut rebuild_keys: Vec<&str> = Vec::new();

    for (key, value) in &request.props {
        match apply_resetprop_with(&rp, key, value) {
            Ok(need_rebuild) => {
                if need_rebuild {
                    rebuild_keys.push(key.as_str());
                }
            }
            Err(e) => {
                warn!("restore_properties: failed to restore '{key}': {e}");
                if first_err.is_none() {
                    first_err = Some(e);
                }
            }
        }
    }

    if !rebuild_keys.is_empty() {
        rebuild_all_contexts(rebuild_keys.into_iter());
    }

    match first_err {
        Some(e) => Err(e),
        None => Ok(()),
    }
}

/// 属性在真机是否存在。返回 `None` = 无法判定（bionic 符号加载失败），调用方保守放行。
///
/// 走 `sys_prop::find`（本进程直接查属性区）——**不 fork/exec `getprop`**。
pub(super) fn property_exists(key: &str) -> Option<bool> {
    sys_prop::init().ok()?;
    Some(sys_prop::find(key).is_some())
}

/// 批量备份多个属性的当前全局值，并识别真机上确认不存在的 `absent_props`。
///
/// 快路径：`sys_prop::get` 在本进程直接读属性区（零 fork）。
/// 回落：若存在 `sys_prop::get` 未命中的 key，仅 fork 一次 `getprop`（无参数）
/// 解析 `[key]: [value]` 快照，避免逐 key fork 带来的延迟。
pub(super) fn backup_properties<'a>(
    keys: impl IntoIterator<Item = &'a str>,
) -> (HashMap<String, String>, HashSet<String>) {
    let sys_ready = sys_prop::init().is_ok();
    let mut backups = HashMap::new();
    let mut absent_props = HashSet::new();
    let mut missed: Vec<&str> = Vec::new();

    for key in keys {
        if backups.contains_key(key) {
            continue;
        }
        if sys_ready && let Some(val) = sys_prop::get(key) {
            backups.insert(key.to_string(), val);
        } else {
            missed.push(key);
        }
    }

    if missed.is_empty() {
        return (backups, absent_props);
    }

    match read_all_getprop_snapshot() {
        Ok(snapshot) => {
            for key in missed {
                if let Some(val) = snapshot.get(key) {
                    backups.insert(key.to_string(), val.clone());
                } else {
                    backups.insert(key.to_string(), String::new());
                    if sys_ready && sys_prop::find(key).is_none() {
                        absent_props.insert(key.to_string());
                    }
                }
            }
        }
        Err(e) => {
            warn!("backup_properties: batch getprop fallback failed: {e}");
            for key in missed {
                backups.insert(key.to_string(), String::new());
            }
        }
    }

    (backups, absent_props)
}

fn read_all_getprop_snapshot() -> anyhow::Result<HashMap<String, String>> {
    let output = std::process::Command::new("getprop").output()?;
    if !output.status.success() {
        anyhow::bail!("getprop failed with status {}", output.status);
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    let mut map = HashMap::new();
    for line in stdout.lines() {
        let line = line.trim_end_matches('\r');
        let Some(rest) = line.strip_prefix('[') else {
            continue;
        };
        let Some((key, val_part)) = rest.split_once("]: [") else {
            continue;
        };
        let Some(val) = val_part.strip_suffix(']') else {
            continue;
        };
        map.insert(key.to_string(), val.to_string());
    }
    Ok(map)
}

pub(super) fn new_resetprop() -> anyhow::Result<ResetProp> {
    sys_prop::init()
        .map_err(|e| anyhow::anyhow!("failed to initialize system property API: {e}"))?;

    Ok(ResetProp {
        skip_svc: true,
        persistent: false,
        persist_only: false,
        verbose: false,
        show_context: false,
        rebuild: false,
    })
}

fn apply_resetprop_with(rp: &ResetProp, key: &str, value: &str) -> anyhow::Result<bool> {
    rp.set(key, value)
        .map_err(|e| anyhow::anyhow!("resetprop set failed for {key}: {e}"))
}

fn resetprop_delete_with(rp: &ResetProp, key: &str) -> anyhow::Result<bool> {
    match rp.delete(key) {
        Ok(true) => Ok(true),
        Ok(false) => {
            info!("resetprop delete: '{key}' not present, treating as deleted");
            Ok(false)
        }
        Err(_) => anyhow::bail!("resetprop delete failed for {key}"),
    }
}

pub(super) fn apply_props_batch(
    props: &HashMap<String, String>,
    delete_props: &[String],
) -> anyhow::Result<()> {
    if props.is_empty() && delete_props.is_empty() {
        return Ok(());
    }

    let rp = new_resetprop()?;
    let mut first_err: Option<anyhow::Error> = None;
    let mut rebuild_keys: Vec<&str> = Vec::new();

    for (key, value) in props {
        match apply_resetprop_with(&rp, key, value) {
            Ok(need_rebuild) => {
                if need_rebuild {
                    rebuild_keys.push(key.as_str());
                }
            }
            Err(e) => {
                warn!("apply_props_batch: failed to set '{key}': {e}");
                if first_err.is_none() {
                    first_err = Some(e);
                }
            }
        }
    }

    for key in delete_props {
        match resetprop_delete_with(&rp, key) {
            Ok(deleted) => {
                if deleted {
                    rebuild_keys.push(key.as_str());
                }
            }
            Err(e) => {
                warn!("apply_props_batch: failed to delete '{key}': {e}");
                if first_err.is_none() {
                    first_err = Some(e);
                }
            }
        }
    }

    if !rebuild_keys.is_empty() {
        rebuild_all_contexts(rebuild_keys.into_iter());
    }

    match first_err {
        Some(e) => Err(e),
        None => Ok(()),
    }
}

pub(super) fn restore_props_batch(
    backups: &HashMap<String, String>,
    absent_props: &HashSet<String>,
) -> anyhow::Result<()> {
    if backups.is_empty() {
        return Ok(());
    }

    let rp = new_resetprop()?;
    let mut first_err: Option<anyhow::Error> = None;
    let mut rebuild_keys: Vec<&str> = Vec::new();

    for (key, value) in backups {
        if absent_props.contains(key) {
            match resetprop_delete_with(&rp, key) {
                Ok(deleted) => {
                    if deleted {
                        rebuild_keys.push(key.as_str());
                    }
                }
                Err(e) => {
                    warn!("restore: delete of originally-absent '{key}' failed: {e}");
                }
            }
        } else {
            match apply_resetprop_with(&rp, key, value) {
                Ok(need_rebuild) => {
                    if need_rebuild {
                        rebuild_keys.push(key.as_str());
                    }
                }
                Err(e) => {
                    warn!("restore: failed to restore '{key}': {e}");
                    if first_err.is_none() {
                        first_err = Some(e);
                    }
                }
            }
        }
    }

    if !rebuild_keys.is_empty() {
        rebuild_all_contexts(rebuild_keys.into_iter());
    }

    match first_err {
        Some(e) => Err(e),
        None => Ok(()),
    }
}
