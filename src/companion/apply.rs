// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

//! Apply 编排：去重、按包登记会话，并结合当前 TOP 快照收敛激活状态。

use std::collections::{HashMap, HashSet};

use log::info;

use super::{
    fgsource::{current_top, fg_ready, spawn_fg_observer_once, warn_fg_unavailable},
    logfile::sync_log_level,
    procs::process_start_time,
    protocol::ResetpropSessionRequest,
    session::{
        SESSIONS, Session, SessionSpec, SessionTable, deactivate_session, reconcile_fg,
    },
};

use crate::config::{DPI_MAX, DPI_MIN};

/// Apply 请求处理器：在 `SessionTable` 中按包登记规格，不破坏其他前台活跃会话；
/// 原始基线采样与激活由 `reconcile_fg` 在全局干净时统一执行。
pub(super) fn apply_resetprop_session(
    request: ResetpropSessionRequest,
) -> anyhow::Result<HashMap<String, String>> {
    sync_log_level(request.debug);

    if request.props.is_empty() && request.delete_props.is_empty() && request.density.is_none() {
        return Ok(HashMap::new());
    }

    if let Some(density) = request.density
        && !(DPI_MIN..=DPI_MAX).contains(&density)
    {
        anyhow::bail!(
            "DPI {} is outside the supported range {}..={}",
            density,
            DPI_MIN,
            DPI_MAX
        );
    }

    // 首次 Apply 时惰性启动前台源（UidObserver 事件驱动；失败退 0.5s 轮询）。
    spawn_fg_observer_once();

    if !fg_ready() {
        warn_fg_unavailable();
        info!(
            "Apply for '{}' session will be registered; awaiting fg source ready to activate",
            request.package_name
        );
    }

    let explicit_props: HashSet<String> = request.explicit_props.into_iter().collect();
    let new_spec = SessionSpec {
        props: request.props,
        explicit_props,
        delete_props: request.delete_props,
        density: request.density,
    };

    let mut guard = SESSIONS
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let table = guard.get_or_insert_with(SessionTable::default);

    let req_pid = (request.pid, process_start_time(request.pid));

    // 同包去重：同包 + 仍有存活进程 + 完整规格未变 → 记录新 PID 后幂等返回。
    if let Some(sess) = table.entries.get_mut(&request.package_name)
        && sess.prune_and_is_alive()
        && sess.spec == new_spec
    {
        if !sess.pids.iter().any(|&(p, _)| p == request.pid) {
            sess.pids.push(req_pid);
        }
        info!(
            "Skipping duplicate Apply for '{}' (pid {}), tracked {} process(es)",
            request.package_name,
            request.pid,
            sess.pids.len()
        );
        return Ok(HashMap::new());
    }

    // 若本包当前正在激活态且配置发生了更新，先失活恢复基线，确保随后按新配置重新采样激活。
    if table.active.as_deref() == Some(request.package_name.as_str()) {
        if let Some(old) = table.entries.get_mut(&request.package_name) {
            info!(
                "Updating active session '{}' for new pid {}",
                old.package, request.pid
            );
            deactivate_session(old, &request.package_name);
        }
        table.active = None;
    }

    info!(
        "Apply registered session for '{}' (pid {}, density={:?}, {} props, {} deletes)",
        request.package_name,
        request.pid,
        new_spec.density,
        new_spec.props.len(),
        new_spec.delete_props.len(),
    );

    table.entries.insert(
        request.package_name.clone(),
        Session {
            package: request.package_name,
            pids: vec![req_pid],
            spec: new_spec,
            originals: None,
        },
    );

    // 在同一把 SESSIONS 锁内读取当前 TOP 并收敛，关闭「事件先于 Apply / 释放锁后快照过期」竞态，
    // 同时不会干扰其他正在前台运行的活跃会话。
    let top = current_top();
    reconcile_fg(table, &top);

    Ok(HashMap::new())
}
