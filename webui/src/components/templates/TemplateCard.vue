<!--
  SPDX-License-Identifier: GPL-3.0-or-later
  Copyright (c) 2025-2026 Seyud
  Modified by sian (2026) for MorphKit
  Device Faker: https://github.com/Seyud/device_faker
-->

<template>
  <div class="template-card">
    <div class="template-top">
      <div class="template-info">
        <div class="template-title-row">
          <h3 class="template-name">{{ name }}</h3>
          <span v-if="template.packages && template.packages.length > 0" class="pkg-count">
            {{ template.packages.length }} {{ t('templates.labels.count_suffix') }}
          </span>
        </div>
        <p class="template-device">
          {{
            [template.brand, template.model].filter(Boolean).join(' ') || template.device || '--'
          }}
        </p>
      </div>

      <div class="template-actions">
        <button
          class="icon-btn"
          type="button"
          :title="t('templates.actions.export')"
          :aria-label="t('templates.actions.export')"
          @click="emit('export', name, template)"
        >
          <Copy :size="15" />
        </button>
        <button
          class="icon-btn"
          type="button"
          :title="t('common.edit')"
          :aria-label="t('common.edit')"
          @click="emit('edit', name, template)"
        >
          <PenLine :size="15" />
        </button>
        <button
          class="icon-btn danger"
          type="button"
          :title="t('common.delete')"
          :aria-label="t('common.delete')"
          @click="emit('delete', name)"
        >
          <Trash :size="15" />
        </button>
      </div>
    </div>

    <div v-if="compactTags.length > 0" class="template-tags">
      <span v-for="tag in compactTags" :key="tag" class="meta-tag">{{ tag }}</span>
    </div>
  </div>
</template>

<script setup lang="ts">
import { Copy, PenLine, Trash } from '@lucide/vue'
import { computed, toRefs } from 'vue'
import { useI18n } from '../../utils/i18n'
import type { Template } from '../../types'

const props = defineProps<{ name: string; template: Template }>()
const { name, template } = toRefs(props)
const emit = defineEmits<{
  export: [string, Template]
  edit: [string, Template]
  delete: [string]
}>()

const { t } = useI18n()

const compactTags = computed(() => {
  const tags: string[] = []
  if (template.value.manufacturer) tags.push(template.value.manufacturer)
  if (template.value.device && template.value.device !== template.value.model) {
    tags.push(template.value.device)
  }
  if (template.value.build_id) tags.push(template.value.build_id)
  if (template.value.dpi) tags.push(`DPI ${template.value.dpi}`)
  if (template.value.companion_resetprop) tags.push('Resetprop')
  if (template.value.force_denylist_unmount) tags.push('Unmount')
  return tags
})
</script>

<style scoped>
.template-card {
  padding: 0.75rem 0.875rem;
  border-radius: 0.75rem;
  background: var(--card-bg);
  border: 1px solid var(--border);
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  contain: layout style paint;
}

.template-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.625rem;
  width: 100%;
}

.template-info {
  flex: 1;
  min-width: 0;
}

.template-title-row {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
}

.template-name {
  font-size: 0.9375rem;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.3;
}

.pkg-count {
  flex-shrink: 0;
  font-size: 0.6875rem;
  font-weight: 500;
  padding: 0.1rem 0.4rem;
  border-radius: 5px;
  background: var(--md-tertiary-container);
  color: var(--md-on-tertiary-container);
  border: none;
}

.template-device {
  font-size: 0.78125rem;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  margin-top: 0.125rem;
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
}

.template-actions {
  display: flex;
  gap: 0.3rem;
  flex-shrink: 0;
}

.icon-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  background: var(--md-surface-container);
  border: none;
  border-radius: 11px;
  color: var(--text);
  cursor: pointer;
  transition:
    background-color 0.15s ease,
    color 0.15s ease,
    transform 0.12s ease;
  -webkit-tap-highlight-color: transparent;
}

.icon-btn:hover {
  background: var(--md-primary-container);
  color: var(--md-on-primary-container);
}

.icon-btn:active {
  background: var(--primary);
  color: var(--primary-contrast);
  transform: scale(0.95);
}

.icon-btn.danger:hover {
  background: var(--md-error-container);
  color: var(--md-on-error-container);
}

.icon-btn.danger:active {
  background: var(--md-error);
  color: #ffffff;
}

.template-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.3rem;
}

.meta-tag {
  font-size: 0.6875rem;
  color: var(--text-secondary);
  background: var(--background);
  border: 1px solid var(--border);
  border-radius: 5px;
  padding: 0.1rem 0.4rem;
  line-height: 1.35;
  max-width: 100%;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
