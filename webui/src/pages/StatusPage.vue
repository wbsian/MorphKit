<!--
  SPDX-License-Identifier: GPL-3.0-or-later
  Copyright (c) 2025-2026 Seyud
  Modified by sian (2026) for MorphKit
  Device Faker: https://github.com/Seyud/device_faker
-->

<template>
  <div class="status-page">
    <!-- 模块概览与介绍卡片 -->
    <section class="hero-card">
      <div class="hero-top">
        <div class="hero-identity">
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
      </div>

      <p class="hero-desc">
        进程级设备身份与系统属性伪装工具。通过内存写时复制（COW）与按需 Companion 调度实现应用隔离伪装，模块注入完成即卸载，配置保存后重启目标应用即可生效。
      </p>

      <div class="capability-tags">
        <span class="cap-tag">Build JNI</span>
        <span class="cap-tag">COW 属性</span>
        <span class="cap-tag">Resetprop</span>
        <span class="cap-tag">动态 DPI</span>
        <span class="cap-tag">零驻留</span>
      </div>
    </section>

    <!-- 可点击核心数据磁贴：一步直达应用/模板管理 -->
    <section class="kpi-grid">
      <button type="button" class="kpi-card" @click="goTo('apps')">
        <div class="kpi-header">
          <span class="kpi-icon"><Smartphone :size="18" /></span>
          <ChevronRight :size="16" class="kpi-arrow" />
        </div>
        <div class="kpi-value">
          <template v-if="configReady">{{ deviceFakerCountDisplay }}</template>
          <span v-else class="kpi-skeleton"></span>
        </div>
        <div class="kpi-label">{{ t('status.items.impersonated_apps_count') }}</div>
      </button>

      <button type="button" class="kpi-card" @click="goTo('templates')">
        <div class="kpi-header">
          <span class="kpi-icon"><FileText :size="18" /></span>
          <ChevronRight :size="16" class="kpi-arrow" />
        </div>
        <div class="kpi-value">
          <template v-if="configReady">{{ templateCountDisplay }}</template>
          <span v-else class="kpi-skeleton"></span>
        </div>
        <div class="kpi-label">{{ t('status.items.templates_count') }}</div>
      </button>
    </section>

    <!-- 原生设置风格信息与快捷入口列表 -->
    <section class="info-group">
      <div class="info-row">
        <div class="info-row-left">
          <FolderCog :size="18" class="info-icon" />
          <div class="info-text">
            <span class="info-title">配置文件路径</span>
            <span class="info-sub mono">{{ MODULE_CONFIG_PATH }}</span>
          </div>
        </div>
      </div>

      <div v-if="moduleVersionBuild" class="info-row">
        <div class="info-row-left">
          <Cpu :size="18" class="info-icon" />
          <div class="info-text">
            <span class="info-title">构建标识</span>
            <span class="info-sub mono">{{ moduleVersionBuild }}</span>
          </div>
        </div>
      </div>

      <button type="button" class="info-row info-row--clickable" @click="followDialogVisible = true">
        <div class="info-row-left">
          <Info :size="18" class="info-icon" />
          <div class="info-text">
            <span class="info-title">关于 {{ MODULE_NAME }}</span>
            <span class="info-sub">作者 {{ MODULE_AUTHOR }} · 开源仓库与许可说明</span>
          </div>
        </div>
        <ChevronRight :size="16" class="row-arrow" />
      </button>

      <button
        type="button"
        class="info-row info-row--clickable"
        @click="translatorsDialogVisible = true"
      >
        <div class="info-row-left">
          <Languages :size="18" class="info-icon" />
          <div class="info-text">
            <span class="info-title">{{ t('status.translators.title') }}</span>
            <span class="info-sub">{{ t('status.translators.action') }}</span>
          </div>
        </div>
        <ChevronRight :size="16" class="row-arrow" />
      </button>
    </section>

    <FollowDialog v-if="followDialogVisible" v-model="followDialogVisible" />
    <TranslatorsDialog v-if="translatorsDialogVisible" v-model="translatorsDialogVisible" />
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, inject, onActivated, ref } from 'vue'
import {
  ChevronRight,
  Cpu,
  FileText,
  FolderCog,
  Info,
  Languages,
  Shield,
  Smartphone,
} from '@lucide/vue'
import {
  MODULE_AUTHOR,
  MODULE_CONFIG_PATH,
  MODULE_NAME,
  NAVIGATE_TO_PAGE_KEY,
} from '../constants/module'
import type { PageId } from '../stores/navigation'
import { useConfigStore } from '../stores/config'
import { useI18n } from '../utils/i18n'

const FollowDialog = defineAsyncComponent(() => import('../components/status/FollowDialog.vue'))
const TranslatorsDialog = defineAsyncComponent(
  () => import('../components/status/TranslatorsDialog.vue')
)

const configStore = useConfigStore()
const { t } = useI18n()
const navigateToPage = inject(NAVIGATE_TO_PAGE_KEY, undefined)

const followDialogVisible = ref(false)
const translatorsDialogVisible = ref(false)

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

onActivated(() => {
  // KeepAlive hook
})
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
  background: var(--card-bg);
  border: 1px solid var(--border);
  border-radius: 1rem;
  padding: 1.125rem;
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.hero-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
}

.hero-identity {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.hero-badge {
  width: 42px;
  height: 42px;
  border-radius: 12px;
  background: var(--primary);
  color: var(--primary-contrast);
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
  font-weight: 600;
  color: var(--text);
  line-height: 1.2;
}

.version-chip {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
  font-size: 0.75rem;
  font-weight: 500;
  padding: 0.15rem 0.5rem;
  border-radius: 6px;
  background: var(--surface-subtle);
  color: var(--text);
  border: 1px solid var(--border);
}

.hero-subtitle {
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.hero-desc {
  font-size: 0.875rem;
  line-height: 1.6;
  color: var(--text-secondary);
}

.capability-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.cap-tag {
  font-size: 0.75rem;
  font-weight: 500;
  padding: 0.2rem 0.55rem;
  border-radius: 6px;
  background: var(--background);
  color: var(--text);
  border: 1px solid var(--border);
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
  gap: 0.375rem;
  padding: 1rem;
  background: var(--card-bg);
  border: 1px solid var(--border);
  border-radius: 1rem;
  cursor: pointer;
  text-align: left;
  transition: background-color 0.15s ease, transform 0.12s ease;
  -webkit-tap-highlight-color: transparent;
}

.kpi-card:active {
  background: var(--surface-subtle);
  transform: scale(0.985);
}

.kpi-header {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 0.25rem;
}

.kpi-icon {
  width: 34px;
  height: 34px;
  border-radius: 9px;
  background: var(--surface-subtle);
  color: var(--text);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.kpi-arrow {
  color: var(--text-secondary);
}

.kpi-value {
  font-size: 1.625rem;
  font-weight: 700;
  color: var(--text);
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
}

.kpi-skeleton {
  display: inline-block;
  width: 2.25rem;
  height: 1.4rem;
  border-radius: 6px;
  background: var(--surface-subtle);
}

.kpi-label {
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.info-group {
  background: var(--card-bg);
  border: 1px solid var(--border);
  border-radius: 1rem;
  overflow: hidden;
}

.info-row {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.9375rem 1rem;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--border);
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

.info-row--clickable:active {
  background: var(--surface-subtle);
}

.info-row-left {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  min-width: 0;
  flex: 1;
}

.info-icon {
  color: var(--text-secondary);
  flex-shrink: 0;
}

.info-text {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  min-width: 0;
}

.info-title {
  font-size: 0.9375rem;
  font-weight: 500;
  color: var(--text);
}

.info-sub {
  font-size: 0.78125rem;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.mono {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
}

.row-arrow {
  color: var(--text-secondary);
  flex-shrink: 0;
}
</style>
