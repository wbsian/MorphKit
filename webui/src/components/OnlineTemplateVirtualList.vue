<!--
  SPDX-License-Identifier: GPL-3.0-or-later
  Copyright (c) 2025-2026 Seyud
  Modified by sian (2026) for MorphKit
  Device Faker: https://github.com/Seyud/device_faker
-->

<template>
  <div ref="viewportRef" class="virtual-list" @scroll="handleScroll">
    <div class="virtual-spacer" :style="{ height: `${totalHeight}px` }">
      <article
        v-for="entry in visibleEntries"
        :key="entry.item.id"
        class="virtual-row"
        :style="{ top: `${entry.top}px`, height: `${entry.height}px` }"
      >
        <div class="device-row">
          <div class="device-main">
            <div class="device-title-line">
              <h3 class="device-title">{{ entry.item.displayName }}</h3>
              <span v-if="entry.item.brand" class="device-brand">{{ entry.item.brand }}</span>
            </div>

            <p v-if="entry.item.detailStatus === 'ready' && entry.item.detail" class="device-sub">
              {{ getCompactSubtext(entry.item.detail) }}
            </p>
            <p v-else-if="entry.item.detailStatus === 'error'" class="device-sub device-sub--error">
              {{ entry.item.detailError || t('templates.online.errors.detail_failed') }}
            </p>
            <p v-else class="device-sub">
              {{ t('templates.online.status.loading') }}
            </p>
          </div>

          <div class="device-action">
            <button
              v-if="entry.item.detailStatus === 'error'"
              class="row-btn row-btn--ghost"
              type="button"
              @click="emit('retry', entry.item.id)"
            >
              <RefreshCw :size="14" />
              <span>{{ t('templates.online.retry_detail') }}</span>
            </button>
            <button
              v-else
              class="row-btn row-btn--primary"
              type="button"
              :disabled="
                entry.item.detailStatus !== 'ready' || importingIds.includes(entry.item.id)
              "
              @click="emit('import', entry.item.id)"
            >
              <LoaderCircle
                v-if="
                  importingIds.includes(entry.item.id) || entry.item.detailStatus !== 'ready'
                "
                :size="14"
                class="spin-icon"
              />
              <Download v-else :size="14" />
              <span>
                {{
                  importingIds.includes(entry.item.id)
                    ? t('templates.online.importing')
                    : t('templates.online.import')
                }}
              </span>
            </button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { Download, LoaderCircle, RefreshCw } from '@lucide/vue'
import type { OnlineTemplateDetail, OnlineTemplateRecord } from '../types'
import { useI18n } from '../utils/i18n'

const DEFAULT_OVERSCAN = 6
const DEFAULT_ROW_HEIGHT = 68
const ROW_GAP = 6

const props = defineProps<{
  items: OnlineTemplateRecord[]
  importingIds: string[]
  itemHeight?: number
  overscan?: number
}>()

const emit = defineEmits<{
  retry: [string]
  import: [string]
}>()

const { t } = useI18n()
const viewportRef = ref<HTMLElement | null>(null)
const viewportHeight = ref(0)
const scrollTop = ref(0)
let cleanupResizeObserver: (() => void) | null = null

const rowHeight = computed(() => props.itemHeight ?? DEFAULT_ROW_HEIGHT)
const rowStride = computed(() => rowHeight.value + ROW_GAP)
const overscan = computed(() => props.overscan ?? DEFAULT_OVERSCAN)

const totalHeight = computed(() => {
  if (props.items.length === 0) return 0
  return props.items.length * rowStride.value - ROW_GAP
})

const visibleEntries = computed(() => {
  if (props.items.length === 0) return []
  const height = viewportHeight.value || 600
  const start = Math.max(0, Math.floor(scrollTop.value / rowStride.value) - overscan.value)
  const end = Math.min(
    props.items.length,
    Math.ceil((scrollTop.value + height) / rowStride.value) + overscan.value
  )

  const result: Array<{ item: OnlineTemplateRecord; top: number; height: number }> = []
  for (let i = start; i < end; i++) {
    const item = props.items[i]
    if (!item) continue
    result.push({
      item,
      top: i * rowStride.value,
      height: rowHeight.value,
    })
  }
  return result
})

function getCompactSubtext(detail: OnlineTemplateDetail) {
  const parts = [
    detail.template.manufacturer,
    detail.template.model,
    detail.template.device && detail.template.device !== detail.template.model
      ? detail.template.device
      : '',
    detail.meta?.author ? `by ${detail.meta.author}` : '',
  ].filter(Boolean)

  return parts.join(' · ') || '--'
}

function syncViewportSize() {
  if (!viewportRef.value) return
  viewportHeight.value = viewportRef.value.clientHeight
}

function handleScroll() {
  if (!viewportRef.value) return
  scrollTop.value = viewportRef.value.scrollTop
}

function scrollToTop() {
  if (viewportRef.value) {
    viewportRef.value.scrollTop = 0
  }
  scrollTop.value = 0
}

watch(
  () => props.items.length,
  () => {
    syncViewportSize()
  }
)

onMounted(() => {
  syncViewportSize()
  if (typeof ResizeObserver !== 'undefined' && viewportRef.value) {
    const observer = new ResizeObserver(() => syncViewportSize())
    observer.observe(viewportRef.value)
    cleanupResizeObserver = () => observer.disconnect()
  } else {
    window.addEventListener('resize', syncViewportSize)
    cleanupResizeObserver = () => window.removeEventListener('resize', syncViewportSize)
  }
})

onUnmounted(() => {
  cleanupResizeObserver?.()
})

defineExpose({
  scrollToTop,
})
</script>

<style scoped>
.virtual-list {
  height: 100%;
  overflow-y: auto;
  overflow-x: hidden;
  -webkit-overflow-scrolling: touch;
}

.virtual-spacer {
  position: relative;
  width: 100%;
}

.virtual-row {
  position: absolute;
  left: 0;
  right: 0;
}

.device-row {
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.625rem;
  padding: 0 0.75rem;
  border-radius: 10px;
  background: var(--card-bg);
  border: 1px solid var(--border);
}

.device-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.device-title-line {
  display: flex;
  align-items: center;
  gap: 0.4rem;
  min-width: 0;
}

.device-title {
  font-size: 0.875rem;
  font-weight: 600;
  color: var(--text);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.25;
}

.device-brand {
  flex-shrink: 0;
  font-size: 0.6875rem;
  font-weight: 500;
  padding: 0.08rem 0.38rem;
  border-radius: 4px;
  background: var(--surface-subtle);
  color: var(--text-secondary);
  border: 1px solid var(--border);
}

.device-sub {
  font-size: 0.75rem;
  color: var(--text-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
}

.device-sub--error {
  color: #dc2626;
}

.device-action {
  flex-shrink: 0;
}

.row-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  height: 32px;
  padding: 0 0.7rem;
  border-radius: 7px;
  font-size: 0.78125rem;
  font-weight: 500;
  cursor: pointer;
  border: 1px solid transparent;
  -webkit-tap-highlight-color: transparent;
}

.row-btn--primary {
  background: var(--primary);
  color: var(--primary-contrast);
}

.row-btn--primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.row-btn--ghost {
  background: var(--surface-subtle);
  color: var(--text);
  border-color: var(--border);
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
