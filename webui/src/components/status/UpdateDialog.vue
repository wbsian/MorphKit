<!--
  SPDX-License-Identifier: GPL-3.0-or-later
  Copyright (c) 2025-2026 Seyud
  Modified by sian (2026) for MorphKit
-->

<template>
  <el-dialog
    v-model="visible"
    :title="t('status.update.dialog_title')"
    width="90%"
    :close-on-click-modal="!isBusy"
    :close-on-press-escape="!isBusy"
    :show-close="!isBusy"
    :append-to-body="true"
    :destroy-on-close="true"
    :z-index="2005"
    class="update-dialog"
    modal-class="update-dialog-modal"
  >
    <div v-if="latest" class="update-content">
      <div class="update-version-row">
        <span class="version-pill mono">{{ currentVerDisplay }}</span>
        <ArrowRight :size="15" class="version-arrow" />
        <span class="version-pill version-pill--new mono">{{ latest.version }}</span>
        <span v-if="latest.sha256" class="sha-badge">
          <ShieldCheck :size="13" />
          <span>SHA-256</span>
        </span>
      </div>

      <div v-if="latest.notes" class="update-notes">
        {{ latest.notes }}
      </div>

      <div v-if="stageText" class="update-stage">
        <RefreshCw v-if="isBusy" :size="15" class="spin-icon" />
        <CheckCircle2 v-else-if="status === 'installed' || status === 'manual_saved'" :size="15" />
        <span>{{ stageText }}</span>
      </div>

      <p v-if="status === 'manual_saved' && manualSavedPath" class="update-saved-path mono">
        {{ t('status.update.saved_to', { path: manualSavedPath }) }}
      </p>

      <p v-if="status === 'error' && error" class="update-error mono">
        {{ error }}
      </p>
    </div>

    <template #footer>
      <div class="update-footer">
        <template v-if="status === 'installed'">
          <button type="button" class="upd-btn" @click="visible = false">
            {{ t('status.update.reboot_later') }}
          </button>
          <button type="button" class="upd-btn upd-btn--primary" @click="handleReboot">
            {{ t('status.update.reboot_now') }}
          </button>
        </template>
        <template v-else>
          <button type="button" class="upd-btn" :disabled="isBusy" @click="visible = false">
            {{ t('common.cancel') }}
          </button>
          <button
            v-if="latest?.zipUrl"
            type="button"
            class="upd-btn"
            :disabled="isBusy"
            @click="openBrowserDownload"
          >
            {{ t('status.update.browser_download') }}
          </button>
          <button
            type="button"
            class="upd-btn upd-btn--primary"
            :disabled="isBusy || !latest"
            @click="updaterStore.installUpdate()"
          >
            {{ isBusy ? stageText : t('status.update.install_now') }}
          </button>
        </template>
      </div>
    </template>
  </el-dialog>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { ArrowRight, CheckCircle2, RefreshCw, ShieldCheck } from '@lucide/vue'
import { toast } from 'kernelsu-alt'
import { useConfigStore } from '../../stores/config'
import { useUpdaterStore } from '../../stores/updater'
import { useI18n } from '../../utils/i18n'
import { openExternalUrl } from '../../utils/policy'

const props = defineProps<{ modelValue: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [boolean] }>()

const configStore = useConfigStore()
const updaterStore = useUpdaterStore()
const { t } = useI18n()

const visible = computed({
  get: () => props.modelValue,
  set: (v: boolean) => emit('update:modelValue', v),
})

const latest = computed(() => updaterStore.latest)
const status = computed(() => updaterStore.status)
const error = computed(() => updaterStore.error)
const manualSavedPath = computed(() => updaterStore.manualSavedPath)

const isBusy = computed(
  () =>
    status.value === 'downloading' || status.value === 'verifying' || status.value === 'installing'
)

const currentVerDisplay = computed(() => {
  const raw = configStore.moduleVersion.trim()
  if (!raw) return '--'
  const idx = raw.indexOf('(')
  return idx > 0 ? raw.substring(0, idx).trim() : raw
})

const stageText = computed(() => {
  if (status.value === 'downloading') return t('status.update.stage_downloading')
  if (status.value === 'verifying') return t('status.update.stage_verifying')
  if (status.value === 'installing') return t('status.update.stage_installing')
  if (status.value === 'installed') return t('status.update.stage_installed')
  if (status.value === 'manual_saved') return t('status.update.stage_manual')
  return ''
})

async function openBrowserDownload() {
  if (latest.value?.zipUrl) {
    await openExternalUrl(latest.value.zipUrl)
  }
}

async function handleReboot() {
  try {
    await updaterStore.rebootNow()
  } catch (err) {
    toast(err instanceof Error ? err.message : String(err))
  }
}
</script>

<style scoped>
.update-content {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
}

.update-version-row {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.version-pill {
  padding: 0.2rem 0.6rem;
  border-radius: 999px;
  font-size: 0.8rem;
  font-weight: 600;
  background: var(--md-surface-container);
  color: var(--text);
}

.version-pill--new {
  background: var(--md-primary-container);
  color: var(--md-on-primary-container);
}

.version-arrow {
  color: var(--text-secondary);
}

.sha-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-size: 0.72rem;
  font-weight: 600;
  padding: 0.16rem 0.5rem;
  border-radius: 999px;
  background: color-mix(in srgb, #16a34a 14%, transparent);
  color: #16a34a;
}

.update-notes {
  max-height: 12rem;
  overflow-y: auto;
  padding: 0.75rem 0.875rem;
  border-radius: 0.75rem;
  background: var(--md-surface-container-low);
  border: 1px solid var(--border);
  font-size: 0.82rem;
  line-height: 1.55;
  color: var(--text);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.update-stage {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.82rem;
  font-weight: 500;
  color: var(--md-primary);
}

.update-saved-path,
.update-error {
  margin: 0;
  font-size: 0.76rem;
  overflow-wrap: anywhere;
}

.update-error {
  color: var(--md-error);
}

.update-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.upd-btn {
  padding: 0.5rem 0.95rem;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--md-surface-container);
  color: var(--text);
  font-size: 0.84rem;
  font-weight: 500;
  cursor: pointer;
}

.upd-btn--primary {
  background: var(--md-primary);
  border-color: var(--md-primary);
  color: var(--md-on-primary);
}

.upd-btn:disabled {
  opacity: 0.55;
  cursor: default;
}

.mono {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
}

.spin-icon {
  animation: upd-spin 0.9s linear infinite;
}

@keyframes upd-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
