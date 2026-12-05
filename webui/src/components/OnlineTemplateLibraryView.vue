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
        <button
          v-if="searchInput"
          type="button"
          class="search-clear"
          @click="searchInput = ''"
        >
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
      />
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import {
  ArrowLeft,
  CircleAlert,
  Database,
  LoaderCircle,
  RefreshCw,
  RotateCw,
  Search,
  TriangleAlert,
  X,
} from '@lucide/vue'
import OnlineTemplateVirtualList from './OnlineTemplateVirtualList.vue'
import { useOnlineTemplatesStore } from '../stores/onlineTemplates'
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
  gap: 0.5rem;
  height: calc(100dvh - 10.5rem);
  min-height: 24rem;
}

.compact-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.5rem;
  padding: 0.375rem 0;
}

.bar-btn {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  height: 32px;
  padding: 0 0.625rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--card-bg);
  color: var(--text);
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
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.bar-count {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
  font-size: 0.72rem;
  padding: 0.1rem 0.4rem;
  border-radius: 5px;
  background: var(--surface-subtle);
  color: var(--text-secondary);
  border: 1px solid var(--border);
  flex-shrink: 0;
}

.bar-actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
}

.bar-icon-btn {
  width: 32px;
  height: 32px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--card-bg);
  color: var(--text);
  cursor: pointer;
}

.slim-progress {
  width: 100%;
  height: 2px;
  border-radius: 999px;
  background: var(--surface-subtle);
  overflow: hidden;
  flex-shrink: 0;
}

.slim-progress-bar {
  height: 100%;
  background: var(--primary);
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
  gap: 0.45rem;
  height: 36px;
  padding: 0 0.7rem;
  border-radius: 8px;
  background: var(--card-bg);
  border: 1px solid var(--border);
}

.search-icon {
  color: var(--text-secondary);
  flex-shrink: 0;
}

.search-input {
  flex: 1;
  min-width: 0;
  border: none;
  background: transparent;
  color: var(--text);
  font-size: 0.84rem;
  outline: none;
}

.search-input::placeholder {
  color: var(--text-secondary);
}

.search-clear {
  width: 20px;
  height: 20px;
  border-radius: 50%;
  border: none;
  background: var(--surface-subtle);
  color: var(--text-secondary);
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
  height: 28px;
  padding: 0 0.65rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--card-bg);
  color: var(--text-secondary);
  font-size: 0.75rem;
  font-weight: 500;
  cursor: pointer;
  white-space: nowrap;
  -webkit-tap-highlight-color: transparent;
}

.filter-chip.active,
.brand-chip.active {
  background: var(--primary);
  color: var(--primary-contrast);
  border-color: var(--primary);
}

.warning-banner {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.5rem 0.75rem;
  border-radius: 8px;
  background: var(--card-bg);
  border: 1px solid var(--border);
  color: var(--text);
  font-size: 0.78rem;
  flex-shrink: 0;
}

.warning-banner p {
  flex: 1;
  min-width: 0;
}

.inline-action {
  padding: 0.2rem 0.5rem;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--surface-subtle);
  color: var(--text);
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
  border-radius: 12px;
  background: var(--card-bg);
  border: 1px solid var(--border);
  color: var(--text-secondary);
  font-size: 0.85rem;
  text-align: center;
}

.result-shell {
  flex: 1;
  min-height: 0;
  overflow: hidden;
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
