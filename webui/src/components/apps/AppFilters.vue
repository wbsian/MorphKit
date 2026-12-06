<!--
  SPDX-License-Identifier: GPL-3.0-or-later
  Copyright (c) 2025-2026 Seyud
  Device Faker: https://github.com/Seyud/device_faker
-->

<template>
  <div class="page-header">
    <div class="page-header-top">
      <h2 class="page-title">{{ t('apps.title') }}</h2>
      <el-button class="system-toggle-btn" plain size="small" @click="toggleSystemApps">
        {{ showSystemApps ? t('apps.actions.hide_system') : t('apps.actions.show_system') }}
      </el-button>
    </div>
    <el-input
      v-model="searchModel"
      :placeholder="t('apps.search_placeholder')"
      clearable
      class="search-input"
      data-app-search
    >
      <template #prefix>
        <Search :size="15" class="search-prefix-icon" />
      </template>
    </el-input>
  </div>

  <div class="filter-tabs">
    <button :class="['filter-tab', { active: filterType === 'all' }]" @click="setFilter('all')">
      {{ t('apps.tabs.all') }} <span v-if="!loading">({{ totalCount }})</span>
    </button>
    <button
      :class="['filter-tab', { active: filterType === 'configured' }]"
      @click="setFilter('configured')"
    >
      {{ t('apps.tabs.configured') }} ({{ configuredCount }})
    </button>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Search } from '@lucide/vue'
import { useI18n } from '../../utils/i18n'

type FilterType = 'all' | 'configured'

const props = defineProps<{
  searchQuery: string
  filterType: FilterType
  totalCount: number
  configuredCount: number
  showSystemApps: boolean
  loading?: boolean
}>()

const emit = defineEmits<{
  'update:searchQuery': [string]
  'update:filterType': [FilterType]
  'update:showSystemApps': [boolean]
}>()

const { t } = useI18n()

const searchModel = computed({
  get: () => props.searchQuery,
  set: (val: string) => emit('update:searchQuery', val),
})

const setFilter = (type: FilterType) => emit('update:filterType', type)
const toggleSystemApps = () => emit('update:showSystemApps', !props.showSystemApps)
</script>

<style scoped>
.page-header {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 0.5rem;
}

.page-header-top {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 0.75rem;
  width: 100%;
  min-width: 0;
}

.page-title {
  flex: 1 1 auto;
  min-width: 0;
  margin: 0;
  font-size: 1.5rem;
  font-weight: 600;
  color: var(--text);
  line-height: 1.2;
}

.system-toggle-btn {
  flex: 0 1 11rem;
  min-width: 0;
  height: auto;
  margin-left: auto;
  padding: 0.5rem 0.875rem;
  border-radius: 0.75rem;
  border-color: var(--border);
  background: var(--card-bg);
  color: var(--text);
  box-shadow: 0 2px 6px var(--shadow);
  transition:
    transform 0.16s ease,
    opacity 0.16s ease,
    color 0.2s ease,
    border-color 0.2s ease,
    box-shadow 0.2s ease;
}

.system-toggle-btn :deep(span) {
  white-space: normal;
  text-align: center;
  line-height: 1.2;
}

.system-toggle-btn:hover,
.system-toggle-btn:focus-visible {
  border-color: var(--primary);
  color: var(--primary);
}

.system-toggle-btn:active {
  transform: scale(0.97);
  opacity: 0.88;
  box-shadow: 0 1px 3px var(--shadow);
}

.search-input {
  width: 100%;
  max-width: 100%;
}

.search-prefix-icon {
  color: var(--md-on-surface-variant);
}

.filter-tabs {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.25rem;
  padding: 0.25rem;
  margin-bottom: 0.625rem;
  background: var(--md-surface-container);
  border: 1px solid var(--md-outline-variant);
  border-radius: 0.875rem;
  max-width: 32rem;
}

.filter-tab {
  padding: 0.5rem 0.75rem;
  background: transparent;
  border: 1px solid transparent;
  border-radius: 0.625rem;
  color: var(--text-secondary);
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    transform 0.12s ease;
  white-space: nowrap;
  text-align: center;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  -webkit-user-select: none;
}

.filter-tab:active {
  transform: scale(0.97);
}

.filter-tab.active {
  background: var(--md-primary-container);
  color: var(--md-on-primary-container);
  border-color: transparent;
  font-weight: 600;
}
</style>
