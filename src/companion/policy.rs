// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Modified by sian (2026) for MorphKit

//! 远程控制策略验证器与后台同步器（Ed25519 签名 + 防回放 seq + 严格在线门控）。

use std::{
    collections::{HashMap, HashSet},
    fs,
    io::Read,
    sync::{Condvar, Mutex, OnceLock},
    time::{Duration, SystemTime, UNIX_EPOCH},
};

use ed25519_dalek::{Signature, Verifier, VerifyingKey};
use log::{info, warn};
use prop_rs_android::sys_prop;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};

include!(concat!(env!("OUT_DIR"), "/policy_embedded.rs"));

const DOMAIN_PREFIX: &[u8] = b"MORPHKIT-POLICY-V1\n";
const POLICY_DIR: &str = "/data/adb/morph_kit/policy";
const CACHE_PATH: &str = "/data/adb/morph_kit/policy/cache.json";
const STATE_PATH: &str = "/data/adb/morph_kit/policy/state.json";
const STATUS_PATH: &str = "/data/adb/morph_kit/policy/status.json";
const TRIGGER_PATH: &str = "/data/adb/morph_kit/policy/refresh.trigger";
const DEVICE_SEED_PATH: &str = "/data/adb/morph_kit/policy/device.seed";

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub(super) struct PolicyAnnouncement {
    #[serde(default)]
    pub(super) title: String,
    #[serde(default)]
    pub(super) message: String,
    #[serde(default)]
    pub(super) level: String,
    #[serde(default)]
    pub(super) action_label: String,
    #[serde(default)]
    pub(super) action_url: String,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
struct DevicePolicyRule {
    #[serde(default)]
    action: String,
    #[serde(default)]
    reason: String,
    #[serde(default)]
    expires_at: u64,
    #[serde(default)]
    disabled_features: Vec<String>,
    #[serde(default)]
    announcement: PolicyAnnouncement,
}

fn default_access_mode() -> String {
    "blocklist".to_string()
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct PolicyPayload {
    seq: u64,
    issued_at: u64,
    expires_at: u64,
    #[serde(default = "default_cache_ttl")]
    cache_ttl_secs: u64,
    #[serde(default = "default_refresh_interval")]
    refresh_interval_secs: u64,
    enabled: bool,
    #[serde(default = "default_access_mode")]
    access_mode: String,
    #[serde(default)]
    min_version: String,
    #[serde(default)]
    blocked_versions: Vec<String>,
    #[serde(default)]
    disabled_features: Vec<String>,
    #[serde(default)]
    reason: String,
    #[serde(default)]
    announcement: PolicyAnnouncement,
    #[serde(default)]
    device_rules: HashMap<String, DevicePolicyRule>,
}

fn default_cache_ttl() -> u64 {
    86400
}

fn default_refresh_interval() -> u64 {
    300
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct PolicyEnvelope {
    payload: String,
    sig: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
struct CachedPolicy {
    fetched_at: u64,
    envelope: PolicyEnvelope,
    #[serde(default)]
    mac: u64,
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
struct PolicyState {
    last_verified_seq: u64,
    #[serde(default)]
    mac: u64,
}

#[derive(Clone, Debug, Serialize)]
struct PolicyStatusSnapshot {
    allowed: bool,
    state: String,
    reason: String,
    device_id: String,
    access_mode: String,
    live_mode: bool,
    device_expires_at: u64,
    seq: u64,
    min_version: String,
    current_version: String,
    last_sync_at: u64,
    last_attempt_at: u64,
    sync_gen: u64,
    last_sync_error: String,
    expires_at: u64,
    cache_ttl_secs: u64,
    disabled_features: Vec<String>,
    announcement: PolicyAnnouncement,
}

#[derive(Clone, Debug)]
pub(super) struct PolicyDecision {
    pub(super) allowed: bool,
    pub(super) reason: String,
    pub(super) disabled_features: Vec<String>,
}

impl PolicyDecision {
    pub(super) fn is_feature_disabled(&self, feat: &str) -> bool {
        self.disabled_features.iter().any(|f| f == feat)
    }
}

#[derive(Default)]
struct RuntimePolicy {
    cached: Option<CachedPolicy>,
    payload: Option<PolicyPayload>,
    last_verified_seq: u64,
    initial_sync_done: bool,
    last_allowed: Option<bool>,
    sync_requested: bool,
    live_sync_wanted: bool,
    last_attempt_at: u64,
    sync_gen: u64,
    last_sync_error: String,
}

static RUNTIME: OnceLock<(Mutex<RuntimePolicy>, Condvar)> = OnceLock::new();
static STARTED: OnceLock<()> = OnceLock::new();
static DEVICE_IDENT: OnceLock<(String, String)> = OnceLock::new();

fn compute_device_identity() -> &'static (String, String) {
    DEVICE_IDENT.get_or_init(|| {
        let sys_ready = sys_prop::init().is_ok();
        let mut parts: Vec<String> = Vec::new();
        if sys_ready {
            let serial = sys_prop::get("ro.serialno")
                .or_else(|| sys_prop::get("ro.boot.serialno"))
                .unwrap_or_default();
            if !serial.trim().is_empty() && serial.trim() != "unknown" {
                parts.push(format!("s:{}", serial.trim()));
            }
            if let Some(board) = sys_prop::get("ro.product.board")
                && !board.trim().is_empty()
            {
                parts.push(format!("b:{}", board.trim()));
            }
            if let Some(hw) = sys_prop::get("ro.hardware")
                && !hw.trim().is_empty()
            {
                parts.push(format!("h:{}", hw.trim()));
            }
        }
        if let Ok(mac) = fs::read_to_string("/sys/class/net/wlan0/address") {
            let trimmed = mac.trim();
            if !trimmed.is_empty() && trimmed != "02:00:00:00:00:00" {
                parts.push(format!("m:{trimmed}"));
            }
        }
        if !parts.iter().any(|p| p.starts_with("s:") || p.starts_with("m:")) {
            let seed = match fs::read_to_string(DEVICE_SEED_PATH) {
                Ok(s) if !s.trim().is_empty() => s.trim().to_string(),
                _ => {
                    let mut hasher = Sha256::new();
                    hasher.update(now_secs().to_le_bytes());
                    hasher.update(std::process::id().to_le_bytes());
                    let local_var: u8 = 0;
                    hasher.update(((&local_var as *const u8) as usize).to_le_bytes());
                    let digest = hasher.finalize();
                    let hex: String = digest[..16].iter().map(|b| format!("{b:02x}")).collect();
                    if fs::create_dir_all(POLICY_DIR).is_ok() {
                        let _ = fs::write(DEVICE_SEED_PATH, &hex);
                    }
                    hex
                }
            };
            parts.push(format!("seed:{seed}"));
        }

        let joined = parts.join("|");
        let mut h1 = Sha256::new();
        h1.update(b"MORPHKIT-DEVID-V1:");
        h1.update(joined.as_bytes());
        let d1 = h1.finalize();
        let id_hex: String = d1[..8].iter().map(|b| format!("{b:02X}")).collect();
        let device_id = format!("MK-{id_hex}");

        let mut h2 = Sha256::new();
        h2.update(format!("MORPHKIT-DEVHASH-V1:{device_id}").as_bytes());
        let d2 = h2.finalize();
        let device_hash: String = d2[..16].iter().map(|b| format!("{b:02x}")).collect();

        (device_id, device_hash)
    })
}

fn runtime_pair() -> &'static (Mutex<RuntimePolicy>, Condvar) {
    RUNTIME.get_or_init(|| (Mutex::new(RuntimePolicy::default()), Condvar::new()))
}

fn now_secs() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0)
}

fn fnv1a_64(bytes: &[u8]) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    for &b in bytes {
        hash ^= b as u64;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

fn reconstruct_key_bytes() -> anyhow::Result<[u8; 32]> {
    let mut pk = [0u8; 32];
    for i in 0..16 {
        pk[i] = std::hint::black_box(KEY_PART_A[i]) ^ std::hint::black_box(KEY_MASK_A[i]);
        pk[i + 16] = std::hint::black_box(KEY_PART_B[i]) ^ std::hint::black_box(KEY_MASK_B[i]);
    }
    if fnv1a_64(&pk) != std::hint::black_box(KEY_CHECKSUM) {
        anyhow::bail!("policy key integrity check failed");
    }
    Ok(pk)
}

fn reconstruct_verifying_key() -> anyhow::Result<VerifyingKey> {
    let pk = reconstruct_key_bytes()?;
    VerifyingKey::from_bytes(&pk).map_err(|e| anyhow::anyhow!("invalid policy key: {e}"))
}

fn compute_local_mac(parts: &[&[u8]]) -> u64 {
    let mut hash: u64 = 0xcbf29ce484222325;
    if let Ok(pk) = reconstruct_key_bytes() {
        for &b in &pk {
            hash ^= b as u64;
            hash = hash.wrapping_mul(0x100000001b3);
        }
    }
    for part in parts {
        for &b in *part {
            hash ^= b as u64;
            hash = hash.wrapping_mul(0x100000001b3);
        }
        hash ^= 0xff;
        hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
}

fn decode_mirror_urls() -> Vec<String> {
    POLICY_URLS_ENC
        .iter()
        .enumerate()
        .filter_map(|(idx, enc)| {
            let raw: Vec<u8> = enc
                .iter()
                .enumerate()
                .map(|(i, b)| {
                    b ^ std::hint::black_box(URL_MASK)
                        .wrapping_add((i as u8).wrapping_mul(7))
                        .wrapping_add(idx as u8)
                })
                .collect();
            String::from_utf8(raw).ok()
        })
        .collect()
}

fn decode_hex_64(hex: &str) -> anyhow::Result<[u8; 64]> {
    let s = hex.trim();
    if s.len() != 128 {
        anyhow::bail!("invalid signature hex length");
    }
    let mut out = [0u8; 64];
    for (i, byte) in out.iter_mut().enumerate() {
        *byte = u8::from_str_radix(&s[i * 2..i * 2 + 2], 16)
            .map_err(|_| anyhow::anyhow!("invalid signature hex"))?;
    }
    Ok(out)
}

fn verify_envelope(envelope: &PolicyEnvelope, min_seq: u64) -> anyhow::Result<PolicyPayload> {
    let key = reconstruct_verifying_key()?;
    let sig_bytes = decode_hex_64(&envelope.sig)?;
    let sig = Signature::from_bytes(&sig_bytes);

    let mut msg = Vec::with_capacity(DOMAIN_PREFIX.len() + envelope.payload.len());
    msg.extend_from_slice(DOMAIN_PREFIX);
    msg.extend_from_slice(envelope.payload.as_bytes());

    key.verify(&msg, &sig)
        .map_err(|_| anyhow::anyhow!("ed25519 signature verification failed"))?;

    let payload: PolicyPayload = serde_json::from_str(&envelope.payload)?;
    if payload.seq < min_seq {
        anyhow::bail!(
            "policy rollback detected: seq {} < min_seq {}",
            payload.seq,
            min_seq
        );
    }
    Ok(payload)
}

fn parse_semver(v: &str) -> Option<(u64, u64, u64)> {
    let clean = v.trim().trim_start_matches('v');
    let core = clean.split(['-', '+', ' ']).next()?;
    let mut parts = core.split('.');
    let major = parts.next()?.parse().ok()?;
    let minor = parts.next().unwrap_or("0").parse().ok()?;
    let patch = parts.next().unwrap_or("0").parse().ok()?;
    Some((major, minor, patch))
}

fn version_meets_min(current: &str, min_version: &str) -> bool {
    if min_version.trim().is_empty() {
        return true;
    }
    match (parse_semver(current), parse_semver(min_version)) {
        (Some(c), Some(m)) => c >= m,
        _ => false,
    }
}

fn evaluate_runtime(rt: &RuntimePolicy, now: u64) -> (PolicyDecision, String, PolicyAnnouncement, u64) {
    let current_ver = env!("CARGO_PKG_VERSION");
    let (_, device_hash) = compute_device_identity();

    let (Some(cached), Some(payload)) = (&rt.cached, &rt.payload) else {
        return (
            PolicyDecision {
                allowed: false,
                reason: "尚未完成远程策略验签，请连接网络后重试".to_string(),
                disabled_features: Vec::new(),
            },
            "pending_sync".to_string(),
            PolicyAnnouncement::default(),
            0,
        );
    };

    if now > payload.expires_at {
        return (
            PolicyDecision {
                allowed: false,
                reason: "远程策略签名已过期，请连接网络同步".to_string(),
                disabled_features: Vec::new(),
            },
            "expired".to_string(),
            payload.announcement.clone(),
            0,
        );
    }

    if now.saturating_add(300) < payload.issued_at {
        return (
            PolicyDecision {
                allowed: false,
                reason: "设备系统时间异常，策略校验未通过".to_string(),
                disabled_features: Vec::new(),
            },
            "clock_skew".to_string(),
            payload.announcement.clone(),
            0,
        );
    }

    if payload.cache_ttl_secs == 0 {
        if !rt.last_sync_error.is_empty() {
            return (
                PolicyDecision {
                    allowed: false,
                    reason: "当前为实时在线模式，网络连接失败或未通过验签".to_string(),
                    disabled_features: Vec::new(),
                },
                "offline".to_string(),
                payload.announcement.clone(),
                0,
            );
        }
        let max_live_age = payload.refresh_interval_secs.clamp(15, 3600).saturating_add(15);
        if cached.fetched_at > now.saturating_add(60)
            || cached.fetched_at.saturating_add(300) < payload.issued_at
            || now.saturating_sub(cached.fetched_at) > max_live_age
        {
            return (
                PolicyDecision {
                    allowed: false,
                    reason: "实时在线校验已失效，请联网重新验证".to_string(),
                    disabled_features: Vec::new(),
                },
                "cache_expired".to_string(),
                payload.announcement.clone(),
                0,
            );
        }
    } else if cached.fetched_at > now.saturating_add(60)
        || cached.fetched_at.saturating_add(300) < payload.issued_at
        || now.saturating_sub(cached.fetched_at) > payload.cache_ttl_secs
    {
        return (
            PolicyDecision {
                allowed: false,
                reason: "离线缓存已超期或时间异常，请联网同步最新策略".to_string(),
                disabled_features: Vec::new(),
            },
            "cache_expired".to_string(),
            payload.announcement.clone(),
            0,
        );
    }

    if !payload.enabled {
        let reason = if payload.reason.trim().is_empty() {
            "管理员已远程停用模块".to_string()
        } else {
            payload.reason.clone()
        };
        return (
            PolicyDecision {
                allowed: false,
                reason,
                disabled_features: payload.disabled_features.clone(),
            },
            "disabled".to_string(),
            payload.announcement.clone(),
            0,
        );
    }

    let norm_cur = current_ver.trim().trim_start_matches('v');
    if payload
        .blocked_versions
        .iter()
        .any(|v| v.trim().trim_start_matches('v') == norm_cur)
        || !version_meets_min(current_ver, &payload.min_version)
    {
        let reason = if payload.reason.trim().is_empty() {
            format!("当前版本 v{current_ver} 已被限制，请升级至 v{} 或以上", payload.min_version)
        } else {
            payload.reason.clone()
        };
        return (
            PolicyDecision {
                allowed: false,
                reason,
                disabled_features: payload.disabled_features.clone(),
            },
            "version_blocked".to_string(),
            payload.announcement.clone(),
            0,
        );
    }

    let rule = payload.device_rules.get(device_hash.as_str());
    let effective_ann = rule
        .filter(|r| !r.announcement.title.trim().is_empty() || !r.announcement.message.trim().is_empty())
        .map(|r| r.announcement.clone())
        .unwrap_or_else(|| payload.announcement.clone());
    let device_expires_at = rule.map(|r| r.expires_at).unwrap_or(0);

    if let Some(r) = rule
        && r.action == "block"
        && (r.expires_at == 0 || now <= r.expires_at)
    {
        let reason = if r.reason.trim().is_empty() {
            "当前设备已被管理员远程停用".to_string()
        } else {
            r.reason.clone()
        };
        return (
            PolicyDecision {
                allowed: false,
                reason,
                disabled_features: payload.disabled_features.clone(),
            },
            "device_blocked".to_string(),
            effective_ann,
            device_expires_at,
        );
    }

    if payload.access_mode == "allowlist" {
        match rule.filter(|r| r.action == "allow") {
            None => {
                let reason = if payload.reason.trim().is_empty() {
                    "当前设备未在授权白名单中".to_string()
                } else {
                    payload.reason.clone()
                };
                return (
                    PolicyDecision {
                        allowed: false,
                        reason,
                        disabled_features: payload.disabled_features.clone(),
                    },
                    "device_unlisted".to_string(),
                    effective_ann,
                    0,
                );
            }
            Some(r) if r.expires_at > 0 && now > r.expires_at => {
                let reason = if r.reason.trim().is_empty() {
                    "当前设备授权已过期".to_string()
                } else {
                    r.reason.clone()
                };
                return (
                    PolicyDecision {
                        allowed: false,
                        reason,
                        disabled_features: payload.disabled_features.clone(),
                    },
                    "device_expired".to_string(),
                    effective_ann,
                    device_expires_at,
                );
            }
            Some(_) => {}
        }
    }

    let mut features: HashSet<String> = payload.disabled_features.iter().cloned().collect();
    if let Some(r) = rule {
        for f in &r.disabled_features {
            features.insert(f.clone());
        }
    }

    (
        PolicyDecision {
            allowed: true,
            reason: String::new(),
            disabled_features: features.into_iter().collect(),
        },
        "active".to_string(),
        effective_ann,
        device_expires_at,
    )
}

fn write_status_snapshot(rt: &RuntimePolicy, now: u64) {
    let (decision, state, announcement, device_expires_at) = evaluate_runtime(rt, now);
    let (device_id, _) = compute_device_identity();
    let cache_ttl_secs = rt.payload.as_ref().map(|p| p.cache_ttl_secs).unwrap_or(0);
    let snapshot = PolicyStatusSnapshot {
        allowed: decision.allowed,
        state,
        reason: decision.reason,
        device_id: device_id.clone(),
        access_mode: rt
            .payload
            .as_ref()
            .map(|p| p.access_mode.clone())
            .unwrap_or_else(default_access_mode),
        live_mode: cache_ttl_secs == 0,
        device_expires_at,
        seq: rt.payload.as_ref().map(|p| p.seq).unwrap_or(0),
        min_version: rt
            .payload
            .as_ref()
            .map(|p| p.min_version.clone())
            .unwrap_or_default(),
        current_version: env!("CARGO_PKG_VERSION").to_string(),
        last_sync_at: rt.cached.as_ref().map(|c| c.fetched_at).unwrap_or(0),
        last_attempt_at: rt.last_attempt_at,
        sync_gen: rt.sync_gen,
        last_sync_error: rt.last_sync_error.clone(),
        expires_at: rt.payload.as_ref().map(|p| p.expires_at).unwrap_or(0),
        cache_ttl_secs,
        disabled_features: decision.disabled_features,
        announcement,
    };

    if fs::create_dir_all(POLICY_DIR).is_ok()
        && let Ok(json) = serde_json::to_string_pretty(&snapshot)
    {
        let tmp = format!("{STATUS_PATH}.tmp");
        if fs::write(&tmp, json).is_ok() {
            let _ = fs::rename(&tmp, STATUS_PATH);
        }
    }
}

fn load_disk_cache(rt: &mut RuntimePolicy) {
    if let Ok(state_str) = fs::read_to_string(STATE_PATH)
        && let Ok(st) = serde_json::from_str::<PolicyState>(&state_str)
    {
        let seq_bytes = st.last_verified_seq.to_le_bytes();
        if st.mac == compute_local_mac(&[b"state", &seq_bytes]) {
            rt.last_verified_seq = st.last_verified_seq;
        } else {
            warn!("Policy state MAC mismatch; ignoring tampered state");
        }
    }

    if let Ok(cache_str) = fs::read_to_string(CACHE_PATH)
        && let Ok(cached) = serde_json::from_str::<CachedPolicy>(&cache_str)
    {
        let ts_bytes = cached.fetched_at.to_le_bytes();
        let expected_mac = compute_local_mac(&[
            b"cache",
            &ts_bytes,
            cached.envelope.payload.as_bytes(),
            cached.envelope.sig.as_bytes(),
        ]);
        if cached.mac != expected_mac {
            warn!("Cached remote policy MAC mismatch; discarding");
            return;
        }
        match verify_envelope(&cached.envelope, rt.last_verified_seq) {
            Ok(payload) => {
                rt.last_verified_seq = rt.last_verified_seq.max(payload.seq);
                rt.payload = Some(payload);
                rt.cached = Some(cached);
            }
            Err(e) => {
                warn!("Cached remote policy rejected: {e}");
            }
        }
    }
}

fn persist_disk_cache(cached: &CachedPolicy, seq: u64) {
    if fs::create_dir_all(POLICY_DIR).is_err() {
        return;
    }
    if let Ok(cache_json) = serde_json::to_string(cached) {
        let tmp = format!("{CACHE_PATH}.tmp");
        if fs::write(&tmp, cache_json).is_ok() {
            let _ = fs::rename(&tmp, CACHE_PATH);
        }
    }
    let state = PolicyState {
        last_verified_seq: seq,
        mac: compute_local_mac(&[b"state", &seq.to_le_bytes()]),
    };
    if let Ok(state_json) = serde_json::to_string(&state) {
        let tmp = format!("{STATE_PATH}.tmp");
        if fs::write(&tmp, state_json).is_ok() {
            let _ = fs::rename(&tmp, STATE_PATH);
        }
    }
}

fn fetch_remote_envelope(min_seq: u64) -> anyhow::Result<(PolicyEnvelope, PolicyPayload)> {
    let agent = ureq::AgentBuilder::new()
        .timeout_connect(Duration::from_secs(3))
        .timeout(Duration::from_secs(5))
        .build();
    let urls = decode_mirror_urls();
    let mut last_err: Option<anyhow::Error> = None;

    let now = now_secs();
    for url in urls {
        let sep = if url.contains('?') { '&' } else { '?' };
        let req_url = format!("{url}{sep}_t={now}");
        match agent
            .get(&req_url)
            .set("User-Agent", concat!("MorphKit/", env!("CARGO_PKG_VERSION")))
            .set("Cache-Control", "no-cache")
            .call()
        {
            Ok(resp) => {
                let mut body = String::new();
                if let Err(e) = resp.into_reader().take(512 * 1024).read_to_string(&mut body) {
                    last_err = Some(anyhow::anyhow!("{url}: read failed: {e}"));
                    continue;
                }
                match serde_json::from_str::<PolicyEnvelope>(&body) {
                    Ok(env) => match verify_envelope(&env, min_seq) {
                        Ok(payload) => return Ok((env, payload)),
                        Err(e) => {
                            warn!("Remote policy mirror rejected ({url}): {e}");
                            last_err = Some(e);
                        }
                    },
                    Err(e) => {
                        last_err = Some(anyhow::anyhow!("{url}: invalid json: {e}"));
                    }
                }
            }
            Err(e) => {
                last_err = Some(anyhow::anyhow!("{url}: {e}"));
            }
        }
    }

    Err(last_err.unwrap_or_else(|| anyhow::anyhow!("no policy mirror reachable")))
}

fn sync_once() {
    let min_seq = {
        let (lock, _) = runtime_pair();
        lock.lock()
            .unwrap_or_else(|p| p.into_inner())
            .last_verified_seq
    };

    let fetch_res = fetch_remote_envelope(min_seq);
    let now = now_secs();
    let mut became_blocked = false;

    let (lock, cv) = runtime_pair();
    {
        let mut rt = lock.lock().unwrap_or_else(|p| p.into_inner());
        let prev_allowed = rt.last_allowed.unwrap_or(false);

        rt.last_attempt_at = now;
        rt.sync_gen = rt.sync_gen.wrapping_add(1);
        match fetch_res {
            Ok((envelope, payload)) => {
                if payload.seq >= rt.last_verified_seq {
                    let seq = payload.seq;
                    let mac = compute_local_mac(&[
                        b"cache",
                        &now.to_le_bytes(),
                        envelope.payload.as_bytes(),
                        envelope.sig.as_bytes(),
                    ]);
                    let cached = CachedPolicy {
                        fetched_at: now,
                        envelope,
                        mac,
                    };
                    persist_disk_cache(&cached, seq);
                    rt.last_verified_seq = rt.last_verified_seq.max(seq);
                    rt.payload = Some(payload);
                    rt.cached = Some(cached);
                    rt.last_sync_error.clear();
                    info!("Remote policy synced & verified (seq={seq})");
                } else {
                    let msg = format!(
                        "Remote policy seq {} < current {}",
                        payload.seq, rt.last_verified_seq
                    );
                    warn!("{msg}");
                    rt.last_sync_error = msg;
                }
            }
            Err(e) => {
                rt.last_sync_error = e.to_string();
            }
        }

        rt.initial_sync_done = true;
        rt.sync_requested = false;
        rt.live_sync_wanted = false;
        let (decision, _, _, _) = evaluate_runtime(&rt, now);
        if prev_allowed && !decision.allowed {
            became_blocked = true;
        }
        rt.last_allowed = Some(decision.allowed);
        write_status_snapshot(&rt, now);
        cv.notify_all();
    }

    if became_blocked {
        super::session::deactivate_active_session("remote-policy-disabled");
    }
}

fn read_trigger_token() -> Option<(Option<SystemTime>, String)> {
    let mtime = fs::metadata(TRIGGER_PATH).ok()?.modified().ok();
    let content = fs::read_to_string(TRIGGER_PATH)
        .unwrap_or_default()
        .trim()
        .to_string();
    Some((mtime, content))
}

pub(super) fn ensure_started() {
    STARTED.get_or_init(|| {
        let (lock, _) = runtime_pair();
        {
            let mut rt = lock.lock().unwrap_or_else(|p| p.into_inner());
            load_disk_cache(&mut rt);
            let now = now_secs();
            let (decision, _, _, _) = evaluate_runtime(&rt, now);
            rt.last_allowed = Some(decision.allowed);
            write_status_snapshot(&rt, now);
        }

        std::thread::Builder::new()
            .name("mk-policy".to_string())
            .spawn(|| {
                let mut last_trigger = read_trigger_token();
                sync_once();
                let mut last_sync = std::time::Instant::now();

                loop {
                    let interval_secs = {
                        let (lock, _) = runtime_pair();
                        let rt = lock.lock().unwrap_or_else(|p| p.into_inner());
                        rt.payload
                            .as_ref()
                            .map(|p| {
                                if p.cache_ttl_secs == 0 {
                                    p.refresh_interval_secs.clamp(15, 30)
                                } else {
                                    p.refresh_interval_secs.clamp(15, 3600)
                                }
                            })
                            .unwrap_or(30)
                    };

                    let (lock, cv) = runtime_pair();
                    let (requested, live_wanted) = {
                        let guard = lock.lock().unwrap_or_else(|p| p.into_inner());
                        let (guard, _) = cv
                            .wait_timeout(guard, Duration::from_secs(1))
                            .unwrap_or_else(|p| p.into_inner());
                        (guard.sync_requested, guard.live_sync_wanted)
                    };

                    let cur_trigger = read_trigger_token();
                    let trigger_changed = cur_trigger.is_some() && cur_trigger != last_trigger;
                    let on_demand = requested && last_sync.elapsed() >= Duration::from_secs(10);
                    if live_wanted
                        || trigger_changed
                        || on_demand
                        || last_sync.elapsed() >= Duration::from_secs(interval_secs)
                    {
                        last_trigger = cur_trigger;
                        sync_once();
                        last_sync = std::time::Instant::now();
                    }
                }
            })
            .ok();
    });
}

pub(super) fn is_currently_allowed() -> bool {
    let (lock, cv) = runtime_pair();
    let mut rt = lock.lock().unwrap_or_else(|p| p.into_inner());
    let now = now_secs();
    let is_live = rt.payload.as_ref().map(|p| p.cache_ttl_secs == 0).unwrap_or(false);
    if is_live && now.saturating_sub(rt.last_attempt_at) >= 5 {
        rt.live_sync_wanted = true;
        cv.notify_all();
    }
    evaluate_runtime(&rt, now).0.allowed
}

pub(super) fn check_access() -> PolicyDecision {
    ensure_started();
    let (lock, cv) = runtime_pair();
    let mut rt = lock.lock().unwrap_or_else(|p| p.into_inner());

    if !rt.initial_sync_done && rt.cached.is_none() {
        let (guard, _) = cv
            .wait_timeout_while(rt, Duration::from_secs(4), |r| !r.initial_sync_done)
            .unwrap_or_else(|p| p.into_inner());
        rt = guard;
    }

    let now = now_secs();
    let (_, state, _, _) = evaluate_runtime(&rt, now);
    let is_live = rt.payload.as_ref().map(|p| p.cache_ttl_secs == 0).unwrap_or(true);
    let need_live_wait = (is_live && now.saturating_sub(rt.last_attempt_at) >= 2)
        || (matches!(state.as_str(), "offline" | "cache_expired" | "pending_sync")
            && now.saturating_sub(rt.last_attempt_at) >= 3);

    if need_live_wait {
        let target_gen = rt.sync_gen.wrapping_add(1);
        rt.live_sync_wanted = true;
        cv.notify_all();
        let (guard, _) = cv
            .wait_timeout_while(rt, Duration::from_secs(5), |r| r.sync_gen < target_gen)
            .unwrap_or_else(|p| p.into_inner());
        rt = guard;
    }

    let now = now_secs();
    let (decision, _, _, _) = evaluate_runtime(&rt, now);
    if rt.last_allowed != Some(decision.allowed) {
        rt.last_allowed = Some(decision.allowed);
        write_status_snapshot(&rt, now);
    }
    decision
}
