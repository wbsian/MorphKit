<!--
  SPDX-License-Identifier: GPL-3.0-or-later
  Copyright (c) 2025-2026 Seyud
  Modified by sian (2026) for MorphKit
  Device Faker: https://github.com/Seyud/device_faker
-->

<template>
  <div class="status-page">
    <!-- 远程公告栏 -->
    <section
      v-if="hasAnnouncement"
      :class="['policy-banner', `policy-banner--${announcementLevel}`]"
    >
      <div class="policy-banner-head">
        <Megaphone :size="16" />
        <strong>{{ announcement?.title || t('status.policy.announcement_title') }}</strong>
      </div>
      <p v-if="announcement?.message" class="policy-banner-msg">{{ announcement.message }}</p>
      <button
        v-if="announcement?.action_url"
        type="button"
        class="policy-banner-action"
        @click="handleAnnouncementAction"
      >
        {{ announcement.action_label || t('status.policy.open_link') }}
      </button>
    </section>

    <!-- 远程控制拦截提示 -->
    <section
      v-if="policyStatus && !policyStatus.allowed"
      class="policy-banner policy-banner--error"
    >
      <div class="policy-banner-head">
        <ShieldAlert :size="16" />
        <strong>{{ policyStateLabel }}</strong>
      </div>
      <p class="policy-banner-msg">{{ policyStatus.reason }}</p>
      <button
        type="button"
        class="policy-banner-action"
        :disabled="policyRefreshing"
        @click="handleRefreshPolicy"
      >
        {{ policyRefreshing ? t('status.policy.syncing') : t('status.policy.sync_now') }}
      </button>
    </section>

    <!-- M3 Tonal Hero Card -->
    <section class="hero-card">
      <div class="hero-header">
        <div class="hero-badge">
          <Shield :size="20" />
        </div>
        <div class="hero-titles">
          <div class="hero-title-row">
            <h2 class="hero-name">{{ MODULE_NAME }}</h2>
            <span class="version-chip">
              <template v-if="moduleMetaReady">{{ moduleVersionDisplay }}</template>
              <template v-else>--</template>
            </span>
          </div>
          <p class="hero-subtitle">by {{ MODULE_AUTHOR }} · Zygisk COW Engine</p>
        </div>
      </div>

      <p class="hero-desc">{{ t('status.description') }}</p>

      <div class="capability-tags">
        <span class="cap-tag">Build JNI</span>
        <span class="cap-tag">{{ t('status.cow_properties') }}</span>
        <span class="cap-tag">Resetprop</span>
        <span class="cap-tag">{{ t('status.dynamic_dpi') }}</span>
        <span class="cap-tag">{{ t('status.unload_after_setup') }}</span>
      </div>
    </section>

    <!-- M3 Tonal Clickable KPI Tiles -->
    <section class="kpi-grid">
      <button type="button" class="kpi-card kpi-card--apps" @click="goTo('apps')">
        <div class="kpi-header">
          <span class="kpi-icon kpi-icon--tertiary"><Smartphone :size="18" /></span>
          <ChevronRight :size="16" class="kpi-arrow" />
        </div>
        <div class="kpi-value">
          <template v-if="configReady">{{ deviceFakerCountDisplay }}</template>
          <span v-else class="kpi-skeleton"></span>
        </div>
        <div class="kpi-label">{{ t('status.items.impersonated_apps_count') }}</div>
      </button>

      <button type="button" class="kpi-card kpi-card--templates" @click="goTo('templates')">
        <div class="kpi-header">
          <span class="kpi-icon kpi-icon--primary"><FileText :size="18" /></span>
          <ChevronRight :size="16" class="kpi-arrow" />
        </div>
        <div class="kpi-value">
          <template v-if="configReady">{{ templateCountDisplay }}</template>
          <span v-else class="kpi-skeleton"></span>
        </div>
        <div class="kpi-label">{{ t('status.items.templates_count') }}</div>
      </button>
    </section>

    <!-- M3 Grouped Preference Card -->
    <section class="info-group">
      <div class="info-row">
        <div class="info-row-left">
          <span class="info-icon-pill"><Fingerprint :size="17" /></span>
          <div class="info-text">
            <span class="info-title">{{ t('status.policy.device_id') }}</span>
            <span class="info-sub mono">{{ policyStore.deviceId || '--' }}</span>
          </div>
        </div>
        <button
          v-if="policyStore.deviceId"
          type="button"
          class="policy-refresh-btn"
          :title="t('status.policy.copy_device_id')"
          @click="copyDeviceId"
        >
          <Copy :size="14" />
        </button>
      </div>

      <div class="info-row">
        <div class="info-row-left">
          <span class="info-icon-pill"><FolderCog :size="17" /></span>
          <div class="info-text">
            <span class="info-title">{{ t('status.config_path') }}</span>
            <span class="info-sub mono">{{ MODULE_CONFIG_PATH }}</span>
          </div>
        </div>
      </div>

      <div v-if="moduleVersionBuild" class="info-row">
        <div class="info-row-left">
          <span class="info-icon-pill"><Cpu :size="17" /></span>
          <div class="info-text">
            <span class="info-title">{{ t('status.build_id') }}</span>
            <span class="info-sub mono">{{ moduleVersionBuild }}</span>
          </div>
        </div>
      </div>

      <div class="info-row">
        <div class="info-row-left">
          <span class="info-icon-pill"><Radio :size="17" /></span>
          <div class="info-text">
            <span class="info-title">{{ t('status.policy.title') }}</span>
            <span class="info-sub">{{ policySummaryText }}</span>
          </div>
        </div>
        <div class="policy-row-right">
          <span
            :class="[
              'policy-pill',
              policyStatus?.allowed ? 'policy-pill--ok' : 'policy-pill--warn',
            ]"
          >
            {{ policyStateLabel }}
          </span>
          <button
            type="button"
            class="policy-refresh-btn"
            :title="t('status.policy.sync_now')"
            :disabled="policyRefreshing"
            @click="handleRefreshPolicy"
          >
            <RefreshCw :size="15" :class="{ 'spin-icon': policyRefreshing }" />
          </button>
        </div>
      </div>

      <button type="button" class="info-row info-row--clickable" @click="handleCheckUpdate">
        <div class="info-row-left">
          <span class="info-icon-pill info-icon-pill--primary"><ArrowUpCircle :size="17" /></span>
          <div class="info-text">
            <span class="info-title">{{ t('status.update.row_title') }}</span>
            <span class="info-sub">{{ updateSubtitle }}</span>
          </div>
        </div>
        <div class="policy-row-right">
          <span v-if="updaterStore.hasUpdate" class="policy-pill policy-pill--ok">
            {{ t('status.update.badge_new') }}
          </span>
          <RefreshCw v-else-if="updaterStore.status === 'checking'" :size="15" class="spin-icon" />
          <ChevronRight v-else :size="16" class="row-arrow" />
        </div>
      </button>

      <button
        type="button"
        class="info-row info-row--clickable"
        @click="followDialogVisible = true"
      >
        <div class="info-row-left">
          <span class="info-icon-pill info-icon-pill--primary"><Info :size="17" /></span>
          <div class="info-text">
            <span class="info-title">{{ t('status.about', { name: MODULE_NAME }) }}</span>
            <span class="info-sub">{{ t('status.about_details', { author: MODULE_AUTHOR }) }}</span>
          </div>
        </div>
        <ChevronRight :size="16" class="row-arrow" />
      </button>
    </section>

    <FollowDialog v-if="followDialogVisible" v-model="followDialogVisible" />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, inject, onMounted, ref, watch } from 'vue'
import {
  ArrowUpCircle,
  ChevronRight,
  Copy,
  Cpu,
  FileText,
  Fingerprint,
  FolderCog,
  Info,
  Megaphone,
  Radio,
  RefreshCw,
  Shield,
  ShieldAlert,
  Smartphone,
} from '@lucide/vue'
import { toast } from 'kernelsu-alt'
import { openExternalUrl } from '../utils/policy'
import { copyTextToClipboard } from '../utils/templateTransfer'
import {
  MODULE_AUTHOR,
  MODULE_CONFIG_PATH,
  MODULE_NAME,
  NAVIGATE_TO_PAGE_KEY,
} from '../constants/module'
import type { PageId } from '../stores/navigation'
import { useConfigStore } from '../stores/config'
import { usePolicyStore } from '../stores/policy'
import { useUpdaterStore } from '../stores/updater'
import { useI18n } from '../utils/i18n'

const FollowDialog = defineAsyncComponent(() => import('../components/status/FollowDialog.vue'))

const configStore = useConfigStore()
const policyStore = usePolicyStore()
const updaterStore = useUpdaterStore()
const { t } = useI18n()
const navigateToPage = inject(NAVIGATE_TO_PAGE_KEY, undefined)
const followDialogVisible = ref(false)
const policyStatus = computed(() => policyStore.status)
const policyRefreshing = computed(() => policyStore.verifying)

const announcement = computed(() => policyStatus.value?.announcement)
const hasAnnouncement = computed(() =>
  Boolean(announcement.value && (announcement.value.title || announcement.value.message))
)
const announcementLevel = computed(() => {
  const lv = announcement.value?.level
  return lv === 'warning' || lv === 'error' ? lv : 'info'
})

const policyStateLabel = computed(() => {
  const st = policyStatus.value?.state
  if (!st) return t('status.policy.state_unknown')
  const key = `status.policy.state_${st}`
  const translated = t(key)
  return translated === key ? st : translated
})

const policySummaryText = computed(() => {
  if (!policyStatus.value) return t('status.policy.not_synced_yet')
  const seq = policyStatus.value.seq
  const ttl = policyStatus.value.cache_ttl_secs
  const ttlText =
    ttl === 0
      ? t('status.policy.live_mode_label')
      : ttl % 3600 === 0
        ? t('status.policy.ttl_hours', { n: ttl / 3600 })
        : t('status.policy.ttl_seconds', { n: ttl })
  const syncAt = policyStatus.value.last_sync_at
    ? new Date(policyStatus.value.last_sync_at * 1000).toLocaleString()
    : '--'
  return `seq #${seq} · ${ttlText} · ${syncAt}`
})

async function refreshPolicySnapshot() {
  await policyStore.refreshSnapshot()
}

async function handleRefreshPolicy() {
  if (policyRefreshing.value) return
  const res = await policyStore.verifyNow()
  if (res.outcome === 'updated') {
    toast(t('status.policy.sync_success'))
  } else if (res.outcome === 'failed') {
    toast(t('status.policy.sync_failed', { error: res.error || 'unknown' }))
  } else if (res.outcome === 'timeout') {
    toast(t('status.policy.sync_timeout'))
  } else if (res.outcome === 'trigger_error') {
    toast(t('status.policy.trigger_failed', { error: res.error || 'unknown' }))
  }
}

async function copyDeviceId() {
  if (!policyStore.deviceId) return
  if (await copyTextToClipboard(policyStore.deviceId)) {
    toast(t('status.policy.device_id_copied'))
  }
}

async function handleAnnouncementAction() {
  const url = announcement.value?.action_url
  if (url) {
    await openExternalUrl(url)
  }
}

const updateSubtitle = computed(() => {
  if (updaterStore.status === 'checking') return t('status.update.checking')
  if (updaterStore.hasUpdate && updaterStore.latest) {
    return t('status.update.available_desc', { version: updaterStore.latest.version })
  }
  if (updaterStore.status === 'up_to_date') return t('status.update.up_to_date')
  return t('status.update.tap_to_check')
})

async function handleCheckUpdate() {
  if (updaterStore.hasUpdate && updaterStore.latest) {
    updaterStore.dialogVisible = true
    return
  }
  const found = await updaterStore.checkForUpdates({ openDialogIfAvailable: true })
  if (found) return
  if (updaterStore.status === 'up_to_date') {
    toast(t('status.update.up_to_date'))
  } else if (updaterStore.status === 'error') {
    toast(t('status.update.check_failed', { error: updaterStore.error || 'unknown' }))
  }
}

watch(
  () => configStore.moduleMetaReady,
  (ready) => {
    if (ready) {
      void updaterStore.autoCheckOnce()
    }
  },
  { immediate: true }
)

onMounted(() => {
  void refreshPolicySnapshot()
})

const moduleVersion = computed(() => configStore.moduleVersion)
const configReady = computed(() => configStore.configReady)
const moduleMetaReady = computed(() => configStore.moduleMetaReady)

const moduleVersionMain = computed(() => {
  const v = moduleVersion.value
  const idx = v.indexOf('(')
  return idx > 0 ? v.substring(0, idx).trim() : v
})

const moduleVersionDisplay = computed(() =>
  moduleMetaReady.value && moduleVersionMain.value ? moduleVersionMain.value : '--'
)

const moduleVersionBuild = computed(() => {
  if (!moduleMetaReady.value) return ''
  const v = moduleVersion.value
  const match = v.match(/\((.+)\)/)
  return match ? match[1] : ''
})

const deviceFakerCountDisplay = computed(() =>
  configReady.value ? String(configStore.deviceFakerCount) : '--'
)

const templateCountDisplay = computed(() =>
  configReady.value ? String(configStore.templateCount) : '--'
)

function goTo(pageId: PageId) {
  navigateToPage?.(pageId)
}
</script>

<style scoped>
.status-page {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  padding-top: 0.25rem;
  padding-bottom: 1rem;
}

.hero-card {
  background:
    radial-gradient(
      circle at 92% 14%,
      color-mix(in srgb, var(--md-primary) 16%, transparent) 0%,
      transparent 55%
    ),
    var(--md-primary-container);
  color: var(--md-on-primary-container);
  border: 1px solid color-mix(in srgb, var(--md-primary) 18%, transparent);
  border-radius: 1.25rem;
  padding: 1.25rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;
}

.hero-header {
  display: flex;
  align-items: center;
  gap: 0.75rem;
}

.hero-badge {
  width: 44px;
  height: 44px;
  border-radius: 14px;
  background: var(--md-primary);
  color: var(--md-on-primary);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.hero-titles {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  min-width: 0;
}

.hero-title-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.hero-name {
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--md-on-primary-container);
  line-height: 1.2;
}

.version-chip {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 0.14rem 0.5rem;
  border-radius: 999px;
  background: var(--md-surface-container-low);
  color: var(--md-primary);
}

.hero-subtitle {
  font-size: 0.8rem;
  color: var(--md-on-primary-container);
  opacity: 0.82;
}

.hero-desc {
  font-size: 0.84rem;
  line-height: 1.6;
  color: var(--md-on-primary-container);
  opacity: 0.9;
}

.capability-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.cap-tag {
  font-size: 0.72rem;
  font-weight: 500;
  padding: 0.22rem 0.6rem;
  border-radius: 999px;
  background: color-mix(in srgb, var(--md-surface-container-low) 88%, transparent);
  border: 1px solid color-mix(in srgb, var(--md-primary) 14%, transparent);
  color: var(--md-on-surface);
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.75rem;
}

.kpi-card {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0.35rem;
  padding: 1.05rem;
  background: var(--md-surface-container-low);
  border: 1px solid var(--md-outline-variant);
  border-radius: 1.125rem;
  cursor: pointer;
  text-align: left;
  transition:
    background-color 0.15s ease,
    border-color 0.15s ease,
    transform 0.12s ease;
  -webkit-tap-highlight-color: transparent;
}

.policy-banner {
  padding: 0.85rem 1rem;
  border-radius: 1.125rem;
  border: 1px solid var(--md-outline-variant);
  background: var(--md-surface-container-low);
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
}

.policy-banner--info {
  border-color: color-mix(in srgb, var(--md-primary) 35%, var(--md-outline-variant));
  background: color-mix(in srgb, var(--md-primary) 8%, var(--md-surface-container-low));
}

.policy-banner--warning {
  border-color: color-mix(in srgb, #d97706 40%, var(--md-outline-variant));
  background: color-mix(in srgb, #d97706 10%, var(--md-surface-container-low));
}

.policy-banner--error {
  border-color: color-mix(in srgb, var(--md-error) 45%, var(--md-outline-variant));
  background: color-mix(in srgb, var(--md-error) 10%, var(--md-surface-container-low));
}

.policy-banner-head {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  font-size: 0.9rem;
  color: var(--md-on-surface);
}

.policy-banner-msg {
  margin: 0;
  font-size: 0.8125rem;
  line-height: 1.45;
  color: var(--md-on-surface-variant);
}

.policy-banner-action {
  align-self: flex-start;
  padding: 0.35rem 0.75rem;
  border-radius: 999px;
  border: 1px solid var(--md-outline-variant);
  background: var(--md-surface);
  color: var(--md-primary);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.policy-row-right {
  display: flex;
  align-items: center;
  gap: 0.45rem;
  flex-shrink: 0;
}

.policy-pill {
  font-size: 0.72rem;
  font-weight: 600;
  padding: 0.16rem 0.55rem;
  border-radius: 999px;
}

.policy-pill--ok {
  background: color-mix(in srgb, #16a34a 14%, transparent);
  color: #16a34a;
}

.policy-pill--warn {
  background: color-mix(in srgb, var(--md-error) 14%, transparent);
  color: var(--md-error);
}

.policy-refresh-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  border-radius: 999px;
  border: 1px solid var(--md-outline-variant);
  background: transparent;
  color: var(--md-on-surface-variant);
  cursor: pointer;
}

.spin-icon {
  animation: status-spin 0.9s linear infinite;
}

@keyframes status-spin {
  to {
    transform: rotate(360deg);
  }
}

.kpi-card:hover {
  border-color: color-mix(in srgb, var(--md-primary) 45%, var(--md-outline-variant));
}

.kpi-card:hover .kpi-arrow {
  transform: translateX(2px);
  color: var(--md-primary);
}

.kpi-card:active {
  background: var(--md-surface-container);
  transform: scale(0.985);
}

.kpi-header {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.2rem;
}

.kpi-icon {
  width: 36px;
  height: 36px;
  border-radius: 11px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.kpi-icon--tertiary {
  background: var(--md-tertiary-container);
  color: var(--md-on-tertiary-container);
}

.kpi-icon--primary {
  background: var(--md-primary-container);
  color: var(--md-on-primary-container);
}

.kpi-arrow {
  color: var(--md-on-surface-variant);
  transition:
    transform 0.15s ease,
    color 0.15s ease;
}

.kpi-value {
  font-size: 1.625rem;
  font-weight: 700;
  color: var(--md-on-surface);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.kpi-skeleton {
  display: inline-block;
  width: 2.25rem;
  height: 1.4rem;
  border-radius: 6px;
  background: var(--md-surface-container);
}

.kpi-label {
  font-size: 0.8125rem;
  color: var(--md-on-surface-variant);
}

.info-group {
  background: var(--md-surface-container-low);
  border: 1px solid var(--md-outline-variant);
  border-radius: 1.125rem;
  overflow: hidden;
}

.info-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.875rem 1rem;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--md-outline-variant);
  text-align: left;
  -webkit-tap-highlight-color: transparent;
}

.info-row:last-child {
  border-bottom: none;
}

.info-row--clickable {
  cursor: pointer;
  transition: background-color 0.15s ease;
}

.info-row--clickable:hover {
  background: color-mix(in srgb, var(--md-surface-container) 65%, transparent);
}

.info-row--clickable:active {
  background: var(--md-surface-container);
}

.info-row-left {
  display: flex;
  align-items: center;
  gap: 0.8rem;
  min-width: 0;
  flex: 1;
}

.info-icon-pill {
  width: 34px;
  height: 34px;
  border-radius: 10px;
  background: var(--md-surface-container);
  color: var(--md-on-surface-variant);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.info-icon-pill--primary {
  background: var(--md-primary-container);
  color: var(--md-on-primary-container);
}

.info-text {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  min-width: 0;
}

.info-title {
  font-size: 0.9rem;
  font-weight: 500;
  color: var(--md-on-surface);
}

.info-sub {
  font-size: 0.76rem;
  color: var(--md-on-surface-variant);
  overflow-wrap: anywhere;
}

.mono {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
}

.row-arrow {
  color: var(--md-on-surface-variant);
  flex-shrink: 0;
}
</style>
