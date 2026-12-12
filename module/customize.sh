#!/system/bin/sh
# SPDX-License-Identifier: GPL-3.0-or-later
# Copyright (c) 2025-2026 Seyud
# MorphKit: https://github.com/Seyud/device_faker

# Language detection: Chinese if the system locale starts with "zh", otherwise English.
LOCALE_VALUE=""
for _locale_prop in persist.sys.locale ro.product.locale persist.sys.language ro.product.locale.language; do
    _locale_val=$(getprop "$_locale_prop" 2>/dev/null)
    if [ -n "$_locale_val" ]; then
        LOCALE_VALUE="$_locale_val"
        break
    fi
done

case "$LOCALE_VALUE" in
    zh*) LANG_CN=true ;;
    *)   LANG_CN=false ;;
esac

tr_print() {
    if $LANG_CN; then
        ui_print "$1"
    else
        ui_print "$2"
    fi
}

check_zygisk() {
    # libzygisk.so: ZygiskNext etc.; libzygisk64.so: YukiZygisk
    if find /data/adb/modules /data/adb/modules_update /data/adb/ksu/lib \( -name "libzygisk.so" -o -name "libzygisk64.so" \) 2>/dev/null | grep -q .; then
        return 0
    fi

    if $LANG_CN; then
        abort "! 未检测到 Zygisk 实现。请安装 ZygiskNext 模块（不支持 Magisk 自带 Zygisk）"
    else
        abort "! No Zygisk implementation found. Please install ZygiskNext (Magisk built-in Zygisk is not supported)"
    fi
}

check_zygisk

CONFIG_DIR="/data/adb/morph_kit/config"
CONFIG_FILE="$CONFIG_DIR/config.toml"
KEEP_CONFIG_FLAG="/data/adb/morph_kit/cache/.keep_config"

chooseport() {
    local deadline=$(($(date +%s) + 10))
    while [ "$(date +%s)" -lt "$deadline" ]; do
        local remain=$((deadline - $(date +%s)))
        [ "$remain" -le 0 ] && break
        # 持续读取并只过滤按键事件，避免触摸/传感器事件立刻打断计数循环
        local key_event=$(timeout "$remain" getevent -l 2>/dev/null | grep -m 1 -E "KEY_VOLUME(UP|DOWN)[[:space:]]+DOWN")
        if [ -n "$key_event" ]; then
            echo "$key_event" | grep -q "KEY_VOLUMEUP" && return 0 || return 1
        fi
    done
    return 1
}

tr_print "- 安装 MorphKit 模块" "- Installing MorphKit module"
mkdir -p "$CONFIG_DIR"
chmod 755 "$CONFIG_DIR"

SHOULD_COPY_CONFIG=true

if [ -f "$CONFIG_FILE" ]; then
    if [ -f "$KEEP_CONFIG_FLAG" ] || [ "${MORPHKIT_KEEP_CONFIG:-0}" = "1" ]; then
        rm -f "$KEEP_CONFIG_FLAG"
        tr_print "- 在线更新：自动保留现有配置" "- In-app update: keeping existing config"
        SHOULD_COPY_CONFIG=false
    else
        tr_print "- 检测到已有配置文件" "- Existing config file detected"
        tr_print "- 请选择配置文件处理方式：" "- Choose how to handle config:"
        tr_print "  [音量+] 使用模块默认配置（备份原有配置）" "  [Vol+] Use default config (backup existing)"
        tr_print "  [音量-] 使用现有配置" "  [Vol-] Keep existing config"
        tr_print "- 10秒内未选择将保留现有配置" "- Existing config will be kept if no choice within 10s"

        if chooseport; then
            tr_print "- 已选择：使用模块默认配置" "- Selected: use default config"
            BACKUP_FILE="$CONFIG_DIR/$(date +%Y%m%d_%H%M%S)_config.toml.bak"
            tr_print "- 备份旧配置到: $BACKUP_FILE" "- Backup saved to: $BACKUP_FILE"
            cp -f "$CONFIG_FILE" "$BACKUP_FILE"
            chmod 644 "$CONFIG_FILE" "$BACKUP_FILE"
        else
            tr_print "- 已选择：使用现有配置" "- Selected: keep existing config"
            SHOULD_COPY_CONFIG=false
        fi
    fi
fi

if [ "$SHOULD_COPY_CONFIG" = true ]; then
    cp -f "$MODPATH/config.toml" "$CONFIG_FILE"
    chmod 644 "$CONFIG_FILE"
fi


rm -f "$MODPATH/config.toml"

tr_print "- 配置文件位置: $CONFIG_FILE" "- Config file location: $CONFIG_FILE"
tr_print "- 编辑配置文件添加需要伪装的应用" "- Edit config file to add apps for spoofing"
tr_print "- 修改配置后无需重启，仅需重启对应应用" "- No reboot needed, just restart the target app"

set_perm_recursive "$MODPATH" 0 0 0755 0644
set_perm_recursive "$MODPATH/zygisk" 0 0 0755 0644

tr_print "- 安装完成！" "- Installation complete!"
tr_print "- 重启设备后生效" "- Reboot device to take effect"
