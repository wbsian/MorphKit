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
        <div
          class="device-row"
          role="button"
          tabindex="0"
          @click="emit('inspect', entry.item)"
          @keydown.enter="emit('inspect', entry.item)"
        >
          <div class="device-main">
            <div class="device-title-line">
              <h3 class="device-title">{{ entry.item.displayName }}</h3>
              <span v-if="entry.item.brand" class="device-brand">{{ entry.item.brand }}</span>
              <span v-if="importedNames?.has(entry.item.name)" class="device-imported">
                {{ t('templates.online.imported_badge') }}
              </span>
            </div>

            <div
              v-if="entry.item.detailStatus === 'ready' && entry.item.detail"
              class="device-tags"
            >
              <span
                v-for="tag in getCompactTags(entry.item.detail)"
                :key="tag"
                class="spec-chip mono"
              >
                {{ tag }}
              </span>
            </div>
            <p v-else-if="entry.item.detailStatus === 'error'" class="device-sub device-sub--error">
              {{ entry.item.detailError || t('templates.online.errors.detail_failed') }}
            </p>
            <p v-else class="device-sub">
              {{ t('templates.online.status.loading') }}
            </p>
          </div>

          <div class="device-actions" @click.stop>
            <button
              v-if="entry.item.detailStatus === 'ready' && entry.item.detail"
              class="row-icon-btn"
              type="button"
              title="查看完整设备信息"
              aria-label="查看完整设备信息"
              @click="emit('inspect', entry.item)"
            >
              <Info :size="15" />
            </button>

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
                v-if="importingIds.includes(entry.item.id) || entry.item.detailStatus !== 'ready'"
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
import { Download, Info, LoaderCircle, RefreshCw } from '@lucide/vue'
import type { OnlineTemplateDetail, OnlineTemplateRecord } from '../types'
import { useI18n } from '../utils/i18n'

const DEFAULT_OVERSCAN = 6
const DEFAULT_ROW_HEIGHT = 96
const ROW_GAP = 6

const props = defineProps<{
  items: OnlineTemplateRecord[]
  importingIds: string[]
  importedNames?: Set<string>
  itemHeight?: number
  overscan?: number
}>()

const emit = defineEmits<{
  retry: [string]
  import: [string]
  inspect: [OnlineTemplateRecord]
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

function getCompactTags(detail: OnlineTemplateDetail) {
  const tpl = detail.template
  const tags: string[] = []
  if (tpl.model) tags.push(tpl.model)
  if (tpl.device && tpl.device !== tpl.model) tags.push(tpl.device)
  if (tpl.android_version) tags.push(`Android ${tpl.android_version}`)
  if (tpl.dpi) tags.push(`DPI ${tpl.dpi}`)
  if (tpl.build_id && tags.length < 4) tags.push(tpl.build_id)
  if (tags.length === 0 && tpl.manufacturer) tags.push(tpl.manufacturer)
  return tags.slice(0, 4)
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
  if (typeof window.ResizeObserver !== 'undefined' && viewportRef.value) {
    const observer = new window.ResizeObserver(() => syncViewportSize())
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
  border-radius: 14px;
  background: var(--md-surface-container-low);
  border: 1px solid var(--md-outline-variant);
  cursor: pointer;
  transition: background-color 0.15s ease;
  -webkit-tap-highlight-color: transparent;
}

.device-row:active {
  background: var(--md-surface-container);
}

.device-main {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 0.22rem;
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
  color: var(--md-on-surface);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 1.25;
}

.device-brand {
  flex-shrink: 0;
  font-size: 0.6875rem;
  font-weight: 500;
  padding: 0.08rem 0.42rem;
  border-radius: 6px;
  background: var(--md-secondary-container);
  color: var(--md-on-secondary-container);
}

.device-imported {
  flex-shrink: 0;
  font-size: 0.6875rem;
  font-weight: 600;
  padding: 0.08rem 0.42rem;
  border-radius: 6px;
  background: color-mix(in srgb, #16a34a 14%, transparent);
  color: #16a34a;
}

.device-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 0.25rem;
  margin-top: 0.15rem;
}

.spec-chip {
  font-size: 0.6875rem;
  line-height: 1.3;
  padding: 0.08rem 0.4rem;
  border-radius: 6px;
  background: var(--md-surface-container);
  color: var(--md-on-surface-variant);
}

.mono {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
}

.device-sub {
  font-size: 0.74rem;
  color: var(--md-on-surface-variant);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
}

.device-sub--error {
  color: var(--md-error);
}

.device-actions {
  display: flex;
  align-items: center;
  gap: 0.35rem;
  flex-shrink: 0;
}

.row-icon-btn {
  width: 32px;
  height: 32px;
  border-radius: 999px;
  border: none;
  background: var(--md-surface-container);
  color: var(--md-on-surface-variant);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.row-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.3rem;
  height: 32px;
  padding: 0 0.75rem;
  border-radius: 999px;
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
  border: none;
  -webkit-tap-highlight-color: transparent;
}

.row-btn--primary {
  background: var(--md-primary);
  color: var(--md-on-primary);
}

.row-btn--primary:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.row-btn--ghost {
  background: var(--md-surface-container);
  color: var(--md-on-surface);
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
