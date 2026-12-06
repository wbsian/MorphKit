// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

use anyhow::Context;
use jni::{
    Env, EnvUnowned, jni_sig, jni_str,
    objects::{JClass, JValue},
    strings::JNIStr,
};
use log::debug;

use crate::config::{MergedAppConfig, NumberSetting};

/// Build 字段的有效伪装值：与 config::field_value 相同的归一化——
/// 未设置/空串/`__DELETE__` 返回 None（跳过伪装），`__EMPTY__` 归一化为空串。
fn field_str(field: &Option<String>) -> Option<&str> {
    match field.as_deref() {
        Some(value) if !value.is_empty() && value != "__DELETE__" => {
            Some(if value == "__EMPTY__" { "" } else { value })
        }
        _ => None,
    }
}

/// 根据合并配置伪装 android.os.Build 的静态字段。
pub fn fake_build_fields(
    env: &mut EnvUnowned,
    merged_config: &MergedAppConfig,
) -> anyhow::Result<()> {
    let err: Option<anyhow::Error> = env
        .with_env(|jenv| -> Result<Option<anyhow::Error>, jni::errors::Error> {
            let res = (|| -> anyhow::Result<()> {
                let build_class = jenv
                    .find_class(jni_str!("android/os/Build"))
                    .context("Failed to find android/os/Build")?;

                let required_fields: &[(&JNIStr, &Option<String>)] = &[
                    (jni_str!("MANUFACTURER"), &merged_config.manufacturer),
                    (jni_str!("BRAND"), &merged_config.brand),
                    (jni_str!("MODEL"), &merged_config.model),
                    (jni_str!("DEVICE"), &merged_config.device),
                    (jni_str!("PRODUCT"), &merged_config.product),
                    (jni_str!("HARDWARE"), &merged_config.hardware),
                    (jni_str!("BOARD"), &merged_config.board),
                    (jni_str!("FINGERPRINT"), &merged_config.fingerprint),
                    (jni_str!("ID"), &merged_config.build_id),
                    (jni_str!("DISPLAY"), &merged_config.display_id),
                ];

                for &(field_name, raw_value) in required_fields {
                    if let Some(value) = field_str(raw_value) {
                        set_build_field(jenv, &build_class, field_name, value)?;
                    }
                }

                // SOC_MODEL 在 API 31 (Android 12) 引入，低版本不存在时静默跳过，避免中断后续字段
                set_optional_build_field(
                    jenv,
                    &build_class,
                    jni_str!("SOC_MODEL"),
                    field_str(&merged_config.soc_model),
                )?;

                fake_attestation_fields(jenv, &build_class, merged_config)?;
                fake_version_fields(jenv, &build_class, merged_config)?;
                Ok(())
            })();
            Ok(res.err())
        })
        .resolve::<jni::errors::ThrowRuntimeExAndDefault>();
    match err {
        Some(e) => Err(e),
        None => Ok(()),
    }
}

/// 伪装 Android 15+ 的 attestation 身份字段（`Build.*_FOR_ATTESTATION`）。
///
/// 这组字段由 zygote 预初始化 `android.os.Build` 时按 `ro.product.*_for_attestation`
/// （缺失时回落 `ro.product.vendor.*`）算好、fork 后继承；而该属性落在
/// `build_attestation_prop` 上下文——app 域连 area 都不映射，属性侧 COW 改不动 app 看到的
/// 字段值，因此只能在 Java 层改写。字段在本 ROM 上不存在（Android < 15 或 ROM 未导出）
/// 时静默跳过。
///
/// 值与公开身份字段同源：`MANUFACTURER` ← manufacturer、`BRAND` ← brand、
/// `DEVICE` ← device、`MODEL` ← model、`PRODUCT` ← product（回落 name）。
fn fake_attestation_fields(
    env: &mut Env,
    build_class: &JClass,
    merged_config: &MergedAppConfig,
) -> anyhow::Result<()> {
    let fields: &[(&JNIStr, Option<&str>)] = &[
        (
            jni_str!("MANUFACTURER_FOR_ATTESTATION"),
            field_str(&merged_config.manufacturer),
        ),
        (
            jni_str!("BRAND_FOR_ATTESTATION"),
            field_str(&merged_config.brand),
        ),
        (
            jni_str!("DEVICE_FOR_ATTESTATION"),
            field_str(&merged_config.device),
        ),
        (
            jni_str!("MODEL_FOR_ATTESTATION"),
            field_str(&merged_config.model),
        ),
        (
            jni_str!("PRODUCT_FOR_ATTESTATION"),
            field_str(&merged_config.product).or_else(|| field_str(&merged_config.name)),
        ),
    ];

    for &(field_name, value) in fields {
        set_optional_build_field(env, build_class, field_name, value)?;
    }

    Ok(())
}

/// 写入「本 ROM 可能不存在」的 Build 字段（如 API 31+ `SOC_MODEL`、API 35+ `*_FOR_ATTESTATION`）：
/// 未配置值或字段缺失时只记 debug 日志并跳过。
///
/// `get_static_field_id` 内部会捕获并清除 `NoSuchFieldError`（jni crate 行为），
/// 因此探测失败不会给后续 JNI 调用留下挂起异常。
fn set_optional_build_field(
    env: &mut Env,
    build_class: &JClass,
    field_name: &JNIStr,
    value: Option<&str>,
) -> anyhow::Result<()> {
    let Some(value) = value else {
        return Ok(());
    };

    if env
        .get_static_field_id(build_class, field_name, jni_sig!("Ljava/lang/String;"))
        .is_err()
    {
        debug!(
            "Build.{} absent on this ROM, field fake skipped",
            field_name.to_str()
        );
        return Ok(());
    }

    set_build_field(env, build_class, field_name, value)
}

fn fake_version_fields(
    env: &mut Env,
    _build_class: &JClass,
    merged_config: &MergedAppConfig,
) -> anyhow::Result<()> {
    let version_class = env
        .find_class(jni_str!("android/os/Build$VERSION"))
        .context("Failed to find Build.VERSION class")?;

    if let Some(android_version) = field_str(&merged_config.android_version) {
        set_build_field(env, &version_class, jni_str!("RELEASE"), android_version)?;
    }

    // `__DELETE__`（NumberSetting::Delete）不伪装该字段：与字符串字段的
    // `__DELETE__` 语义一致——只由 delete_props 列表在 companion 侧删除属性，
    // Java 层字段保持系统原值。
    if let Some(sdk_int) = merged_config.sdk_int.and_then(NumberSetting::value) {
        set_build_int_field(env, &version_class, jni_str!("SDK_INT"), sdk_int as i32)?;
    }

    // Build.VERSION.INCREMENTAL 的属性来源是 ro.build.version.incremental
    if let Some(incremental) = field_str(&merged_config.incremental) {
        set_build_field(env, &version_class, jni_str!("INCREMENTAL"), incremental)?;
    }

    // Build.VERSION.SECURITY_PATCH 的属性来源是 ro.build.version.security_patch
    if let Some(security_patch) = field_str(&merged_config.security_patch) {
        set_build_field(
            env,
            &version_class,
            jni_str!("SECURITY_PATCH"),
            security_patch,
        )?;
    }

    Ok(())
}

fn set_build_field(
    env: &mut Env,
    build_class: &JClass,
    field_name: &JNIStr,
    value: &str,
) -> anyhow::Result<()> {
    let _field_id = env
        .get_static_field_id(build_class, field_name, jni_sig!("Ljava/lang/String;"))
        .with_context(|| "Failed to get field ID".to_string())?;

    let new_value = env
        .new_string(value)
        .with_context(|| format!("Failed to create string for {value}"))?;

    env.set_static_field(
        build_class,
        field_name,
        jni_sig!("Ljava/lang/String;"),
        JValue::Object(&new_value),
    )
    .with_context(|| "Failed to set field".to_string())?;

    Ok(())
}

fn set_build_int_field(
    env: &mut Env,
    build_class: &JClass,
    field_name: &JNIStr,
    value: i32,
) -> anyhow::Result<()> {
    let _field_id = env
        .get_static_field_id(build_class, field_name, jni_sig!("I"))
        .with_context(|| "Failed to get field ID".to_string())?;

    env.set_static_field(build_class, field_name, jni_sig!("I"), JValue::Int(value))
        .with_context(|| "Failed to set field".to_string())?;

    Ok(())
}
