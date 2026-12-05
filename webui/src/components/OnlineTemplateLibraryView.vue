<!--
  SPDX-License-Identifier: GPL-3.0-or-later
  Copyright (c) 2025-2026 Seyud
  Modified by sian (2026) for MorphKit
  Device Faker: https://github.com/Seyud/device_faker
-->

<template>
  <section class="online-library-view">
    <header class="compact-bar">
      <button class="bar-btn" type="button" @click="emit('close')">
        <ArrowLeft :size="16" />
        <span>{{ t('templates.online.back') }}</span>
      </button>

      <div class="bar-title-wrap">
        <h2 class="bar-title">{{ t('templates.online.title') }}</h2>
        <span class="bar-count">{{ compactProgressLabel }}</span>
      </div>

      <div class="bar-actions">
        <button
          v-if="onlineTemplatesStore.failedDetailCount > 0"
          class="bar-icon-btn"
          type="button"
          :title="t('templates.online.retry_failed')"
          :disabled="onlineTemplatesStore.detailsStatus === 'loading'"
          @click="onlineTemplatesStore.retryFailedDetails"
        >
          <RotateCw :size="15" />
        </button>
        <button
          class="bar-icon-btn"
          type="button"
          :title="t('templates.online.refresh')"
          :disabled="onlineTemplatesStore.isRefreshing"
          @click="handleRefresh"
        >
          <RefreshCw :size="15" :class="{ 'spin-icon': onlineTemplatesStore.isRefreshing }" />
        </button>
      </div>
    </header>

    <div v-if="progressPercent > 0 && progressPercent < 100" class="slim-progress">
      <div class="slim-progress-bar" :style="{ width: `${progressPercent}%` }"></div>
    </div>

    <section class="compact-filters">
      <label class="search-shell">
        <Search :size="15" class="search-icon" />
        <input
          v-model="searchInput"
          type="text"
          class="search-input"
          :placeholder="t('templates.online.search_placeholder')"
        />
        <button v-if="searchInput" type="button" class="search-clear" @click="searchInput = ''">
          <X :size="14" />
        </button>
      </label>

      <div class="chip-row" data-page-swipe-ignore>
        <button
          :class="['filter-chip', { active: onlineTemplatesStore.selectedCategory === 'all' }]"
          type="button"
          @click="onlineTemplatesStore.setSelectedCategory('all')"
        >
          {{ t('templates.categories.all') }}
        </button>
        <button
          v-for="(_, category) in onlineTemplatesStore.templateCategories"
          :key="category"
          :class="['filter-chip', { active: onlineTemplatesStore.selectedCategory === category }]"
          type="button"
          @click="onlineTemplatesStore.setSelectedCategory(category)"
        >
          {{ t(`templates.categories.${category}`) }}
        </button>
      </div>

      <div
        v-if="onlineTemplatesStore.availableBrands.length > 0"
        class="chip-row"
        data-page-swipe-ignore
      >
        <button
          :class="['brand-chip', { active: onlineTemplatesStore.selectedBrand === null }]"
          type="button"
          @click="onlineTemplatesStore.setSelectedBrand(null)"
        >
          全部品牌
        </button>
        <button
          v-for="brand in onlineTemplatesStore.availableBrands"
          :key="brand"
          :class="['brand-chip', { active: onlineTemplatesStore.selectedBrand === brand }]"
          type="button"
          @click="onlineTemplatesStore.setSelectedBrand(brand)"
        >
          {{ brand }}
        </button>
      </div>
    </section>

    <div v-if="onlineTemplatesStore.loadError" class="warning-banner">
      <TriangleAlert :size="15" />
      <p>{{ onlineTemplatesStore.loadError }}</p>
      <button class="inline-action" type="button" @click="onlineTemplatesStore.clearLoadError">
        {{ t('common.confirm') }}
      </button>
    </div>

    <div
      v-if="onlineTemplatesStore.indexStatus === 'loading' && !onlineTemplatesStore.hasAnyData"
      class="full-state"
    >
      <div class="state-card">
        <LoaderCircle :size="22" class="spin-icon" />
        <p>{{ t('templates.online.loading') }}</p>
      </div>
    </div>

    <div
      v-else-if="onlineTemplatesStore.indexStatus === 'error' && !onlineTemplatesStore.hasAnyData"
      class="full-state"
    >
      <div class="state-card">
        <CircleAlert :size="22" />
        <p>{{ t('templates.online.errors.no_templates') }}</p>
        <button class="bar-btn" type="button" @click="handleRefresh">
          <RefreshCw :size="15" />
          {{ t('templates.online.refresh') }}
        </button>
      </div>
    </div>

    <div v-else-if="onlineTemplatesStore.filteredRecords.length === 0" class="full-state">
      <div class="state-card">
        <Database :size="22" />
        <p>{{ emptyCopy }}</p>
        <button v-if="hasActiveFilters" class="bar-btn" type="button" @click="clearFilters">
          <X :size="15" />
          {{ t('templates.online.clear_filters') }}
        </button>
      </div>
    </div>

    <div v-else class="result-shell">
      <OnlineTemplateVirtualList
        ref="virtualListRef"
        :items="onlineTemplatesStore.filteredRecords"
        :importing-ids="onlineTemplatesStore.importingIds"
        @retry="onlineTemplatesStore.retryTemplateDetail"
        @import="onlineTemplatesStore.importTemplate"
        @inspect="openPreview"
      />
    </div>

    <!-- M3 完整设备信息预览弹窗（点击任意行即可查看全部字段并导入） -->
    <el-dialog
      v-model="previewVisible"
      :title="previewRecord?.displayName || '设备详情'"
      width="92%"
      :close-on-click-modal="true"
      :append-to-body="true"
      :destroy-on-close="true"
      class="device-preview-dialog"
    >
      <div v-if="previewRecord" class="preview-body">
        <div class="preview-badges">
          <span class="preview-chip">{{
            t(`templates.categories.${previewRecord.category}`)
          }}</span>
          <span v-if="previewRecord.brand" class="preview-chip preview-chip--primary">
            {{ previewRecord.brand }}
          </span>
          <span v-if="previewRecord.detail?.meta?.version" class="preview-chip">
            v{{ previewRecord.detail.meta.version }}
          </span>
        </div>

        <p v-if="previewRecord.detail?.meta?.description" class="preview-desc">
          {{ previewRecord.detail.meta.description }}
        </p>

        <div v-if="previewFields.length > 0" class="spec-table">
          <div v-for="field in previewFields" :key="field.label" class="spec-row">
            <span class="spec-label">{{ field.label }}</span>
            <span class="spec-value mono">{{ field.value }}</span>
          </div>
        </div>
        <p v-else class="preview-loading">
          {{
            previewRecord.detailStatus === 'error'
              ? previewRecord.detailError || t('templates.online.errors.detail_failed')
              : t('templates.online.status.loading')
          }}
        </p>
      </div>

      <template #footer>
        <div class="preview-footer">
          <button
            type="button"
            class="dialog-btn dialog-btn--ghost"
            @click="previewVisible = false"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            v-if="previewRecord"
            type="button"
            class="dialog-btn dialog-btn--primary"
            :disabled="
              previewRecord.detailStatus !== 'ready' ||
              onlineTemplatesStore.importingIds.includes(previewRecord.id)
            "
            @click="importFromPreview"
          >
            <Download :size="15" />
            <span>
              {{
                onlineTemplatesStore.importingIds.includes(previewRecord.id)
                  ? t('templates.online.importing')
                  : t('templates.online.import')
              }}
            </span>
          </button>
        </div>
      </template>
    </el-dialog>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  CircleAlert,
  Database,
  Download,
  LoaderCircle,
  RefreshCw,
  RotateCw,
  Search,
  TriangleAlert,
  X,
} from '@lucide/vue'
import OnlineTemplateVirtualList from './OnlineTemplateVirtualList.vue'
import { useOnlineTemplatesStore } from '../stores/onlineTemplates'
import { useModalHistory } from '../composables/useModalHistory'
import type { OnlineTemplateRecord } from '../types'
import { useI18n } from '../utils/i18n'

type VirtualListExpose = {
  scrollToTop: () => void
}

const emit = defineEmits<{
  close: []
}>()

const onlineTemplatesStore = useOnlineTemplatesStore()
const { t } = useI18n()
const searchInput = ref(onlineTemplatesStore.keyword)
const virtualListRef = ref<VirtualListExpose | null>(null)
const previewVisible = ref(false)
const previewRecordId = ref<string | null>(null)
useModalHistory(previewVisible, () => {
  previewVisible.value = false
})

const previewRecord = computed<OnlineTemplateRecord | null>(() => {
  if (!previewRecordId.value) return null
  return (
    onlineTemplatesStore.filteredRecords.find((item) => item.id === previewRecordId.value) ?? null
  )
})

const previewFields = computed(() => {
  const detail = previewRecord.value?.detail
  if (!detail) return []
  const tpl = detail.template
  const rows: Array<{ label: string; value: string }> = []
  const push = (label: string, val: unknown) => {
    if (val === undefined || val === null || val === '') return
    rows.push({ label, value: String(val) })
  }

  push('Manufacturer', tpl.manufacturer)
  push('Brand', tpl.brand)
  push('Market Name', tpl.marketname)
  push('Model', tpl.model)
  push('Device', tpl.device)
  push('Product', tpl.product)
  push('Board', tpl.board)
  push('Hardware', tpl.hardware)
  push('SoC Model', tpl.soc_model)
  push('Build ID', tpl.build_id)
  push('Display ID', tpl.display_id)
  push('Incremental', tpl.incremental)
  push('Android Version', tpl.android_version)
  push('SDK Int', tpl.sdk_int)
  push('Security Patch', tpl.security_patch)
  push('Characteristics', tpl.characteristics)
  push('DPI', tpl.dpi)
  push('Fingerprint', tpl.fingerprint)
  if (tpl.custom_props && Object.keys(tpl.custom_props).length > 0) {
    push(
      'Custom Props',
      Object.entries(tpl.custom_props)
        .map(([k, v]) => `${k}=${v}`)
        .join('\n')
    )
  }
  push('作者', detail.meta?.author)
  push('版本代码', detail.meta?.version_code)
  return rows
})

function openPreview(record: OnlineTemplateRecord) {
  previewRecordId.value = record.id
  previewVisible.value = true
}

async function importFromPreview() {
  if (!previewRecord.value) return
  await onlineTemplatesStore.importTemplate(previewRecord.value.id)
  previewVisible.value = false
}

const hasActiveFilters = computed(() => {
  return Boolean(
    searchInput.value.trim() ||
    onlineTemplatesStore.selectedBrand ||
    onlineTemplatesStore.selectedCategory !== 'all'
  )
})

const progressPercent = computed(() => {
  if (onlineTemplatesStore.progress.total === 0) return 0
  return Math.round(
    (onlineTemplatesStore.progress.resolved / onlineTemplatesStore.progress.total) * 100
  )
})

const compactProgressLabel = computed(() => {
  const shown = onlineTemplatesStore.filteredRecords.length
  const total = onlineTemplatesStore.progress.total
  if (total === 0) return '--'
  if (!onlineTemplatesStore.allDetailsResolved) {
    return `${onlineTemplatesStore.progress.resolved}/${total}`
  }
  return `${shown}`
})

const emptyCopy = computed(() => {
  if (hasActiveFilters.value) {
    return t('templates.online.empty_filtered')
  }
  return t('templates.online.empty_library')
})

function handleRefresh() {
  void onlineTemplatesStore.reloadCatalog()
}

function clearFilters() {
  searchInput.value = ''
  onlineTemplatesStore.setKeyword('')
  onlineTemplatesStore.setSelectedBrand(null)
  onlineTemplatesStore.setSelectedCategory('all')
}

watch(searchInput, (value) => {
  onlineTemplatesStore.setKeyword(value)
})

watch(
  () => [
    onlineTemplatesStore.keyword,
    onlineTemplatesStore.selectedCategory,
    onlineTemplatesStore.selectedBrand,
  ],
  () => {
    virtualListRef.value?.scrollToTop()
  }
)

onMounted(() => {
  void onlineTemplatesStore.ensureCatalogLoaded()
})
</script>

<style scoped>
.online-library-view {
  display: flex;
  flex-direction: column;
  gap: 0.55rem;
  height: calc(100dvh - 10.5rem);
  min-height: 24rem;
}

.compact-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.25rem 0;
}

.bar-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  height: 34px;
  padding: 0 0.75rem;
  border-radius: 999px;
  border: none;
  background: var(--md-surface-container);
  color: var(--md-on-surface);
  font-size: 0.8125rem;
  font-weight: 500;
  cursor: pointer;
  flex-shrink: 0;
}

.bar-title-wrap {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
  flex: 1;
  justify-content: center;
}

.bar-title {
  font-size: 0.95rem;
  font-weight: 600;
  color: var(--md-on-surface);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bar-count {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 0.12rem 0.45rem;
  border-radius: 999px;
  background: var(--md-primary-container);
  color: var(--md-on-primary-container);
  flex-shrink: 0;
}

.bar-actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
}

.bar-icon-btn {
  width: 34px;
  height: 34px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  border: none;
  background: var(--md-surface-container);
  color: var(--md-on-surface);
  cursor: pointer;
}

.slim-progress {
  width: 100%;
  height: 3px;
  border-radius: 999px;
  background: var(--md-surface-container);
  overflow: hidden;
  flex-shrink: 0;
}

.slim-progress-bar {
  height: 100%;
  background: var(--md-primary);
  transition: width 0.2s ease;
}

.compact-filters {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;
  flex-shrink: 0;
}

.search-shell {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  height: 38px;
  padding: 0 0.85rem;
  border-radius: 999px;
  background: var(--md-surface-container);
  border: 1px solid transparent;
}

.search-shell:focus-within {
  border-color: var(--md-primary);
  background: var(--md-surface-container-low);
}

.search-icon {
  color: var(--md-on-surface-variant);
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--md-on-surface);
  font-size: 0.84rem;
  outline: none;
}

.search-input::placeholder {
  color: var(--md-on-surface-variant);
}

.search-clear {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: none;
  background: var(--md-surface-container-high);
  color: var(--md-on-surface-variant);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.chip-row {
  display: flex;
  flex-wrap: nowrap;
  gap: 0.35rem;
  overflow-x: auto;
  padding-bottom: 0.1rem;
  -webkit-overflow-scrolling: touch;
}

.filter-chip,
.brand-chip {
  flex-shrink: 0;
  height: 30px;
  padding: 0 0.7rem;
  border-radius: 8px;
  border: 1px solid var(--md-outline-variant);
  background: var(--md-surface-container-low);
  color: var(--md-on-surface-variant);
  font-size: 0.76rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
}

.filter-chip.active,
.brand-chip.active {
  background: var(--md-primary-container);
  color: var(--md-on-primary-container);
  border-color: transparent;
  font-weight: 600;
}

.warning-banner {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.55rem 0.75rem;
  border-radius: 12px;
  background: var(--md-error-container);
  color: var(--md-on-error-container);
  font-size: 0.78rem;
  flex-shrink: 0;
}

.warning-banner p {
  flex: 1;
  min-width: 0;
}

.inline-action {
  padding: 0.2rem 0.55rem;
  border-radius: 999px;
  border: none;
  background: var(--md-surface-container-low);
  color: var(--md-on-surface);
  font-size: 0.75rem;
  cursor: pointer;
}

.full-state {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.state-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.625rem;
  padding: 1.5rem;
  border-radius: 16px;
  background: var(--md-surface-container-low);
  border: 1px solid var(--md-outline-variant);
  color: var(--md-on-surface-variant);
  font-size: 0.85rem;
  text-align: center;
}

.result-shell {
  flex: 1;
  min-height: 0;
  overflow: hidden;
}

.preview-body {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.preview-badges {
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
}

.preview-chip {
  font-size: 0.74rem;
  font-weight: 500;
  padding: 0.18rem 0.55rem;
  border-radius: 8px;
  background: var(--md-surface-container);
  color: var(--md-on-surface-variant);
}

.preview-chip--primary {
  background: var(--md-primary-container);
  color: var(--md-on-primary-container);
}

.preview-desc {
  font-size: 0.84rem;
  line-height: 1.55;
  color: var(--md-on-surface-variant);
}

.spec-table {
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  border: 1px solid var(--md-outline-variant);
  border-radius: 14px;
  overflow: hidden;
  background: var(--md-surface);
}

.spec-row {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
  padding: 0.625rem 0.85rem;
  border-bottom: 1px solid var(--md-outline-variant);
}

.spec-row:last-child {
  border-bottom: none;
}

.spec-label {
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--md-on-surface-variant);
}

.spec-value {
  font-size: 0.8rem;
  color: var(--md-on-surface);
  white-space: pre-wrap;
  word-break: break-all;
}

.mono {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
}

.preview-loading {
  font-size: 0.85rem;
  color: var(--md-on-surface-variant);
  text-align: center;
  padding: 1rem 0;
}

.preview-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
}

.dialog-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  height: 36px;
  padding: 0 1rem;
  border-radius: 999px;
  border: none;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
}

.dialog-btn--ghost {
  background: var(--md-surface-container);
  color: var(--md-on-surface);
}

.dialog-btn--primary {
  background: var(--md-primary);
  color: var(--md-on-primary);
}

.dialog-btn--primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.spin-icon {
  animation: spin 1s linear infinite;
}

@keyframes spin {
  from {
    transform: rotate(0deg);
  }
  to {
    transform: rotate(360deg);
  }
}
</style>
