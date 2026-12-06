// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

//! 前台门控会话状态机（D1/D4）：多包登记表、按前台焦点激活/恢复、死亡回收。
//!
//! 关键不变量：
//! - 全局同一时刻最多只有 1 个 `active` 会话写入系统属性与 DPI；
//! - `originals` 备份与 `is_patch_only_key` 存在性过滤均在 `activate_session`
//!   （`active == None`，即全局基线完全干净）时采样，避免脏读与后台冷启动抢占前台会话。

use std::{
    collections::{HashMap, HashSet},
    sync::Mutex,
};

use log::{error, info};

use super::{
    density::{query_density_override, restore_density, set_density},
    procs::session_process_alive,
    props::{
        apply_props_batch, backup_property, property_exists, restore_props_batch,
    },
    watch::{generation_stale, invalidate, spawn_session_watch},
};

#[derive(Default)]
pub(super) struct SessionTable {
    pub(super) entries: HashMap<String, Session>,
    pub(super) active: Option<String>,
}

pub(super) static SESSIONS: Mutex<Option<SessionTable>> = Mutex::new(None);

/// 单个前台门控会话：Apply 登记，FG 事件驱动激活/恢复。
pub(super) struct Session {
    pub(super) package: String,
    /// 同包所有已登记的存活进程 `(pid, starttime)`：多进程应用（如 `:push` + 主进程）
    /// 只有当全部进程均退出时才判定会话死亡，避免辅助进程退出提前撤销前台主进程伪装。
    pub(super) pids: Vec<(u32, Option<u64>)>,
    /// 本次伪装规格（来自 Apply 请求）
    pub(super) spec: SessionSpec,
    /// 激活时采样的原始值备份（`Some` = 当前已激活）
    pub(super) originals: Option<Originals>,
}

impl Session {
    pub(super) fn prune_and_is_alive(&mut self) -> bool {
        self.pids
            .retain(|&(pid, start)| session_process_alive(pid, start));
        !self.pids.is_empty()
    }

    pub(super) fn primary_pid(&self) -> Option<(u32, Option<u64>)> {
        self.pids.first().copied()
    }
}

#[derive(PartialEq, Eq)]
pub(super) struct SessionSpec {
    pub(super) props: HashMap<String, String>,
    pub(super) explicit_props: HashSet<String>,
    pub(super) delete_props: Vec<String>,
    pub(super) density: Option<u32>,
}

pub(super) struct Originals {
    pub(super) prop_backups: HashMap<String, String>,
    /// 备份时真机上不存在的 key：restore 时执行 `delete` 而不是写成空串，避免制造幽灵属性。
    pub(super) absent_props: HashSet<String>,
    pub(super) orig_density: Option<u32>,
}

pub(super) fn handle_fg_event(top: &[String]) {
    let mut guard = SESSIONS
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let Some(table) = guard.as_mut() else {
        return;
    };
    reconcile_fg(table, top);
}

/// 在已持有 `SESSIONS` 锁的前提下，根据当前 TOP 包集合收敛所有会话（回收死进程 / 失活 / 激活）。
pub(super) fn reconcile_fg(table: &mut SessionTable, top: &[String]) {
    // 1. 回收所有进程均已退出的会话
    let mut dead_pkgs: Vec<String> = Vec::new();
    for (pkg, sess) in table.entries.iter_mut() {
        if !sess.prune_and_is_alive() {
            dead_pkgs.push(pkg.clone());
        }
    }

    for pkg in dead_pkgs {
        if let Some(mut sess) = table.entries.remove(&pkg) {
            if table.active.as_deref() == Some(pkg.as_str()) {
                info!(
                    "FG reap: active session '{}' has no live processes; restoring props",
                    sess.package
                );
                deactivate_session(&mut sess, "-");
                table.active = None;
            } else {
                info!("Reaping dead session '{}'", sess.package);
            }
        }
    }

    if top.is_empty() {
        // 过渡态/未知：保持现状，等下一次真正的 TOP 事件。
        return;
    }

    // 2. 若当前已激活会话仍在 TOP 集合内，保持激活；否则先失活恢复基线
    if let Some(active_pkg) = table.active.clone() {
        if top.iter().any(|p| p == &active_pkg) {
            return;
        }
        let label = top.join(",");
        if let Some(sess) = table.entries.get_mut(&active_pkg) {
            deactivate_session(sess, &label);
        }
        table.active = None;
    }

    // 3. 全局已处于干净基线：检查当前 TOP 集合中是否有已登记会话需要激活
    for pkg in top {
        if let Some(sess) = table.entries.get_mut(pkg) {
            activate_session(sess);
            table.active = Some(pkg.clone());
            break;
        }
    }
}

pub(super) fn activate_session(sess: &mut Session) {
    // 在干净基线上过滤「本机不存在」的自动展开属性（patch-only key）
    let mut effective_props = sess.spec.props.clone();
    if effective_props
        .keys()
        .any(|key| crate::config::is_patch_only_key(key))
    {
        let mut dropped_keys: Vec<String> = Vec::new();
        effective_props.retain(|key, _| {
            let keep = !crate::config::is_patch_only_key(key)
                || sess.spec.explicit_props.contains(key)
                || property_exists(key) != Some(false);
            if !keep {
                dropped_keys.push(key.clone());
            }
            keep
        });
        if !dropped_keys.is_empty() {
            info!(
                "FG activation for '{}': dropped {} keys absent on this ROM: {}",
                sess.package,
                dropped_keys.len(),
                dropped_keys.join(", ")
            );
        }
    }

    // 采样原始值基线：先走 backup_property（含 getprop 回退），仅当 sys_prop 与 getprop
    // 均确认不存在（空串且 property_exists == Some(false)）时才记入 absent_props，
    // 防止真机存在但 sys_prop 未命中的属性在恢复时被误删。
    let mut prop_backups = HashMap::new();
    let mut absent_props = HashSet::new();
    for key in effective_props.keys().chain(sess.spec.delete_props.iter()) {
        if prop_backups.contains_key(key) {
            continue;
        }
        match backup_property(key) {
            Ok(val) => {
                if val.is_empty() && property_exists(key) == Some(false) {
                    absent_props.insert(key.clone());
                }
                prop_backups.insert(key.clone(), val);
            }
            Err(e) => {
                error!(
                    "FG activation: backup failed for '{key}' ('{}'): {e}",
                    sess.package
                );
            }
        }
    }

    let orig_density = if sess.spec.density.is_some() {
        match query_density_override() {
            Ok(d) => d,
            Err(e) => {
                error!(
                    "FG activation: query_density_override failed for '{}': {e}",
                    sess.package
                );
                None
            }
        }
    } else {
        None
    };

    if let Err(e) = apply_props_batch(&effective_props, &sess.spec.delete_props) {
        error!(
            "FG activation: prop batch failed for '{}': {e}",
            sess.package
        );
    }
    if let Some(density) = sess.spec.density
        && let Err(e) = set_density(Some(density))
    {
        error!("FG activation: density failed for '{}': {e}", sess.package);
    }

    sess.originals = Some(Originals {
        prop_backups,
        absent_props,
        orig_density,
    });
    info!(
        "FG == {}: density/props activated ({} set, {} delete, dpi={:?})",
        sess.package,
        effective_props.len(),
        sess.spec.delete_props.len(),
        sess.spec.density
    );
    if let Some((pid, start_time)) = sess.primary_pid() {
        spawn_session_watch(pid, start_time, sess.package.clone());
    }
}

pub(super) fn deactivate_session(sess: &mut Session, focused: &str) {
    let Some(originals) = sess.originals.take() else {
        return;
    };

    if let Err(e) = restore_props_batch(&originals.prop_backups, &originals.absent_props) {
        error!(
            "FG handoff: prop restore failed for '{}': {e}",
            sess.package
        );
    }
    // 只有本次会话真的改过密度（spec 里有 dpi）才需要还原
    if sess.spec.density.is_some()
        && let Err(e) = restore_density(originals.orig_density)
    {
        error!(
            "FG handoff: density restore failed for '{}': {e}",
            sess.package
        );
    }
    invalidate();
    info!(
        "FG -> {focused}: density/props restored for '{}' (deactivated, orig_density={:?}, {} props)",
        sess.package,
        originals.orig_density,
        originals.prop_backups.len()
    );
}

/// 会话进程已退出时的收口动作：若同包仍有其它存活进程则续接监视，否则恢复全局属性。
pub(super) fn reap_dead_session(generation: u64, pid: u32, package: &str) {
    let mut guard = SESSIONS
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if generation_stale(generation) {
        return;
    }
    let Some(table) = guard.as_mut() else {
        return;
    };
    if table.active.as_deref() != Some(package) {
        return;
    }
    let Some(sess) = table.entries.get_mut(package) else {
        return;
    };
    if sess.originals.is_none() {
        return;
    }
    sess.pids.retain(|&(p, _)| p != pid);
    if sess.prune_and_is_alive() {
        if let Some((next_pid, next_start)) = sess.primary_pid() {
            info!(
                "FG reap (watcher): '{package}' pid {pid} exited, continuing watch on pid {next_pid}"
            );
            spawn_session_watch(next_pid, next_start, package.to_string());
        }
        return;
    }
    if let Some(mut taken) = table.entries.remove(package) {
        info!("FG reap (watcher): session '{package}' last process (pid {pid}) is gone; restoring props");
        deactivate_session(&mut taken, "-");
        table.active = None;
    }
}
