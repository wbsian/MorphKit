<!--
  SPDX-License-Identifier: GPL-3.0-or-later
  Copyright (c) 2025-2026 Seyud
  Modified by sian (2026) for MorphKit
  Device Faker: https://github.com/Seyud/device_faker
-->

<template>
  <el-dialog
    v-model="visible"
    :title="t('status.about', { name: MODULE_NAME })"
    width="90%"
    :close-on-click-modal="true"
    :append-to-body="true"
    :destroy-on-close="true"
    :z-index="2001"
    class="follow-dialog"
    modal-class="follow-dialog-modal"
  >
    <div class="about-content">
      <div class="about-summary">
        <div class="about-logo">
          <Shield :size="22" />
        </div>
        <div class="about-meta">
          <div class="about-name">{{ MODULE_NAME }}</div>
          <div class="about-desc">{{ t('status.description') }}</div>
        </div>
      </div>

      <div class="about-list">
        <button type="button" class="about-item" @click="openExternalUrl(MODULE_AUTHOR_URL)">
          <div class="about-item-left">
            <User :size="18" class="about-item-icon" />
            <div class="about-item-text">
              <span class="about-item-label">{{ t('status.follow.author') }}</span>
              <span class="about-item-value">{{ MODULE_AUTHOR }} (github.com/wbsian)</span>
            </div>
          </div>
          <ExternalLink :size="15" class="about-item-arrow" />
        </button>

        <button type="button" class="about-item" @click="openExternalUrl(MODULE_REPO_URL)">
          <div class="about-item-left">
            <Code2 :size="18" class="about-item-icon" />
            <div class="about-item-text">
              <span class="about-item-label">{{ t('status.follow.repository') }}</span>
              <span class="about-item-value mono">wbsian/MorphKit</span>
            </div>
          </div>
          <ExternalLink :size="15" class="about-item-arrow" />
        </button>

        <button type="button" class="about-item" @click="openExternalUrl(MODULE_UPSTREAM_URL)">
          <div class="about-item-left">
            <Scale :size="18" class="about-item-icon" />
            <div class="about-item-text">
              <span class="about-item-label">{{ t('status.license_upstream') }}</span>
              <span class="about-item-value">
                GPL-3.0-or-later · {{ t('status.based_on', { name: 'Seyud/device_faker' }) }}
              </span>
            </div>
          </div>
          <ExternalLink :size="15" class="about-item-arrow" />
        </button>
      </div>
    </div>

    <template #footer>
      <button type="button" class="dialog-close-btn" @click="visible = false">
        {{ t('common.cancel') }}
      </button>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { Code2, ExternalLink, Scale, Shield, User } from '@lucide/vue'
import {
  MODULE_AUTHOR,
  MODULE_AUTHOR_URL,
  MODULE_NAME,
  MODULE_REPO_URL,
  MODULE_UPSTREAM_URL,
} from '../../constants/module'
import { useI18n } from '../../utils/i18n'
import { execCommand } from '../../utils/ksu'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()
const { t } = useI18n()

const visible = computed({
  get: () => props.modelValue,
  set: (value: boolean) => emit('update:modelValue', value),
})

function quoteShellArg(value: string) {
  return `'${value.replace(/'/g, "'\\''")}'`
}

async function openExternalUrl(url: string) {
  try {
    await execCommand(`am start -a android.intent.action.VIEW -d ${quoteShellArg(url)}`)
  } catch {
    window.open(url, '_blank', 'noopener,noreferrer')
  }
}
</script>

<style scoped>
.about-content {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.about-summary {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 0.875rem;
  border-radius: 12px;
  background: var(--background);
  border: 1px solid var(--border);
}

.about-logo {
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: var(--primary);
  color: var(--primary-contrast);
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.about-meta {
  display: flex;
  flex-direction: column;
  gap: 0.15rem;
}

.about-name {
  font-size: 1rem;
  font-weight: 600;
  color: var(--text);
}

.about-desc {
  font-size: 0.8125rem;
  color: var(--text-secondary);
}

.about-list {
  display: flex;
  flex-direction: column;
  border: 1px solid var(--border);
  border-radius: 12px;
  overflow: hidden;
  background: var(--card-bg);
}

.about-item {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.75rem;
  padding: 0.875rem 0.9375rem;
  background: transparent;
  border: none;
  border-bottom: 1px solid var(--border);
  cursor: pointer;
  text-align: left;
  transition: background-color 0.15s ease;
  -webkit-tap-highlight-color: transparent;
}

.about-item:last-child {
  border-bottom: none;
}

.about-item:active {
  background: var(--surface-subtle);
}

.about-item-left {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  min-width: 0;
}

.about-item-icon {
  color: var(--text-secondary);
  flex-shrink: 0;
}

.about-item-text {
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  min-width: 0;
}

.about-item-label {
  font-size: 0.875rem;
  font-weight: 500;
  color: var(--text);
}

.about-item-value {
  font-size: 0.78125rem;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.mono {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
}

.about-item-arrow {
  color: var(--text-secondary);
  flex-shrink: 0;
}

.dialog-close-btn {
  padding: 0.5rem 1.25rem;
  border-radius: 8px;
  border: 1px solid var(--border);
  background: var(--surface-subtle);
  color: var(--text);
  font-size: 0.875rem;
  font-weight: 500;
  cursor: pointer;
}
</style>
