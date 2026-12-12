<!--
  SPDX-License-Identifier: GPL-3.0-or-later
  Copyright (c) 2025-2026 Seyud
  Device Faker: https://github.com/Seyud/device_faker
-->

<template>
  <div
    :class="[
      'app-container',
      { dark: isDark, 'app-container--search-keyboard': searchKeyboardHeight !== null },
    ]"
    :style="searchKeyboardHeight === null ? undefined : { height: `${searchKeyboardHeight}px` }"
    @focusin="syncSearchKeyboardViewport"
  >
    <div v-if="policyStore.isLocked" class="policy-lock-gate">
      <div class="policy-lock-card">
        <div class="policy-lock-icon">
          <ShieldAlert :size="28" />
        </div>
        <h2 class="policy-lock-title">{{ lockStateTitle }}</h2>
        <p class="policy-lock-reason">{{ lockReasonText }}</p>

        <div v-if="policyStore.deviceId" class="policy-lock-device">
          <span class="policy-lock-device-label">{{ t('status.policy.device_id') }}</span>
          <div class="policy-lock-device-row">
            <code class="mono">{{ policyStore.deviceId }}</code>
            <button
              type="button"
              class="policy-lock-copy-btn"
              :title="t('status.policy.copy_device_id')"
              @click="copyLockDeviceId"
            >
              <Copy :size="14" />
            </button>
          </div>
        </div>

        <p v-if="lockNetworkError" class="policy-lock-neterr mono">{{ lockNetworkError }}</p>

        <button
          type="button"
          class="policy-lock-verify-btn"
          :disabled="policyStore.verifying"
          @click="handleLockVerify"
        >
          <RefreshCw :size="16" :class="{ 'spin-icon': policyStore.verifying }" />
          <span>{{
            policyStore.verifying ? t('status.policy.syncing') : t('status.policy.verify_now')
          }}</span>
        </button>

        <button
          v-if="policyStore.status?.state === 'version_blocked'"
          type="button"
          class="policy-lock-verify-btn"
          style="margin-top: 0.5rem"
          :disabled="updaterStore.status === 'checking'"
          @click="handleLockCheckUpdate"
        >
          <ArrowUpCircle :size="16" />
          <span>{{
            updaterStore.status === 'checking'
              ? t('status.update.checking')
              : t('status.update.lock_upgrade_btn')
          }}</span>
        </button>
      </div>
    </div>

    <UpdateDialog v-if="updaterStore.dialogVisible" v-model="updaterStore.dialogVisible" />

    <main v-if="!policyStore.isLocked" class="main-content">
      <div
        ref="pageStageRef"
        :class="['page-stage', { 'page-stage--dragging': swipe.isSwipeDragging.value }]"
        @click.capture="swipe.handleClickCapture"
        @pointercancel="swipe.handlePointerCancel"
        @pointerdown="swipe.handlePointerDown"
        @pointermove="swipe.handlePointerMove"
        @pointerup="swipe.handlePointerEnd"
      >
        <div class="page-track">
          <section
            v-for="page in nav.pages.value"
            :key="page.id"
            :aria-hidden="nav.activePage.value !== page.id"
            :inert="nav.activePage.value !== page.id"
            class="page-panel"
          >
            <div class="page-scroll">
              <div class="page-scroll-content">
                <header class="app-header">
                  <h1 class="header-title">
                    MorphKit
                    <span class="version">{{ nav.versionDisplay.value }}</span>
                  </h1>
                </header>
                <div
                  v-if="
                    configStore.configLoadState === 'recovered' ||
                    configStore.configLoadState === 'error'
                  "
                  :class="[
                    'config-state-banner',
                    configStore.configLoadState === 'error'
                      ? 'config-state-banner--error'
                      : 'config-state-banner--warning',
                  ]"
                >
                  <div class="config-state-banner__copy">
                    <strong>
                      {{
                        configStore.configLoadState === 'error'
                          ? t('config.error_banner_title')
                          : t('config.recovered_banner_title')
                      }}
                    </strong>
                    <p>
                      {{
                        configStore.configLoadState === 'error'
                          ? t('config.error_banner_desc')
                          : configStore.backupOverwriteConfirmed
                            ? t('config.recovered_banner_unlocked_desc')
                            : t('config.recovered_banner_desc')
                      }}
                    </p>
                  </div>
                  <div class="config-state-banner__actions">
                    <button
                      type="button"
                      class="config-state-btn"
                      :disabled="configStore.loading"
                      @click="handleReloadConfig"
                    >
                      {{ t('config.reload_from_device') }}
                    </button>
                    <button
                      v-if="
                        configStore.configLoadState === 'recovered' &&
                        !configStore.backupOverwriteConfirmed
                      "
                      type="button"
                      class="config-state-btn config-state-btn--primary"
                      @click="handleConfirmUseBackup"
                    >
                      {{ t('config.confirm_use_backup') }}
                    </button>
                  </div>
                </div>
                <component
                  :is="page.component"
                  v-if="nav.shouldRenderPage(page.id)"
                  class="page-view"
                />
                <AsyncPagePlaceholder v-else />
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>

    <nav
      v-if="!policyStore.isLocked"
      v-show="searchKeyboardHeight === null"
      ref="bottomNavRef"
      :class="['bottom-nav glass-effect', { 'bottom-nav--dragging': navSlider.isDragging.value }]"
      @pointercancel="navSlider.handlePointerCancel"
      @pointerdown="navSlider.handlePointerDown"
      @pointermove="navSlider.handlePointerMove"
      @pointerup="navSlider.handlePointerEnd"
    >
      <!-- 悬浮滑块：底栏的「当前页」指示器，同时是拖动切页的抓手 -->
      <span class="nav-thumb" :style="navSlider.thumbStyle.value" aria-hidden="true"></span>
      <button
        v-for="page in nav.pages.value"
        :key="page.id"
        :class="['nav-item', { active: nav.activePage.value === page.id }]"
        :aria-current="nav.activePage.value === page.id ? 'page' : undefined"
        @pointerdown="primePage(page.id)"
        @click.stop="handleNavClick(page.id)"
      >
        <component :is="page.icon" :size="24" />
        <span class="nav-label">{{ page.label }}</span>
      </button>
    </nav>
  </div>
</template>

<script setup lang="ts">
import {
  computed,
  defineAsyncComponent,
  defineComponent,
  h,
  onMounted,
  onUnmounted,
  provide,
  ref,
  watch,
} from 'vue'
import { useSettingsStore } from './stores/settings'
import { useConfigStore } from './stores/config'
import { usePolicyStore } from './stores/policy'
import { useUpdaterStore } from './stores/updater'
import { applyThemeToDocument } from './utils/theme'
import { useI18n } from './utils/i18n'
import { useLazyMessageBox } from './utils/elementPlus'
import { copyTextToClipboard } from './utils/templateTransfer'
import { ArrowUpCircle, Copy, RefreshCw, ShieldAlert } from '@lucide/vue'
import { toast } from 'kernelsu-alt'
import { NAVIGATE_TO_PAGE_KEY } from './constants/module'
import { usePageNavigation, PAGE_INDEX_BY_ID } from './composables/usePageNavigation'
import { usePageSwipe } from './composables/usePageSwipe'
import { useNavSlider } from './composables/useNavSlider'
import { usePageHistory } from './composables/usePageHistory'
import type { PageId } from './stores/navigation'

type ResizeObserverInstance = InstanceType<typeof window.ResizeObserver>

const AsyncPagePlaceholder = defineComponent({
  name: 'AsyncPagePlaceholder',
  setup() {
    return () =>
      h('div', { class: 'page-placeholder glass-effect' }, [
        h('div', { class: 'page-placeholder__line page-placeholder__line--title' }),
        h('div', { class: 'page-placeholder__line' }),
        h('div', { class: 'page-placeholder__line page-placeholder__line--short' }),
      ])
  },
})

let pageStageResizeObserver: ResizeObserverInstance | null = null
let mediaQuery: ReturnType<typeof window.matchMedia> | null = null
let mediaQueryListener: ((event: { matches: boolean }) => void) | null = null

const pageStageRef = ref<HTMLElement | null>(null)
const bottomNavRef = ref<HTMLElement | null>(null)
const searchKeyboardHeight = ref<number | null>(null)
const settingsStore = useSettingsStore()
const configStore = useConfigStore()
const policyStore = usePolicyStore()
const updaterStore = useUpdaterStore()
const UpdateDialog = defineAsyncComponent(() => import('./components/status/UpdateDialog.vue'))
const { t, locale } = useI18n()
const getMessageBox = useLazyMessageBox()

const lockStateTitle = computed(() => {
  const st = policyStore.status?.state
  if (!st) return t('status.policy.lock_title')
  const key = `status.policy.state_${st}`
  const translated = t(key)
  return translated === key ? t('status.policy.lock_title') : translated
})

const lockReasonText = computed(() => {
  if (policyStore.verifying && !policyStore.initialized) {
    return t('status.policy.lock_checking')
  }
  return policyStore.status?.reason || t('status.policy.lock_offline_hint')
})

const lockNetworkError = computed(
  () => policyStore.lastError || policyStore.status?.last_sync_error || ''
)

async function handleLockVerify() {
  const res = await policyStore.verifyNow()
  if (res.outcome === 'updated' && !policyStore.isLocked) {
    toast(t('status.policy.sync_success'))
  } else if (res.outcome === 'failed') {
    toast(t('status.policy.sync_failed', { error: res.error || 'unknown' }))
  } else if (res.outcome === 'timeout') {
    toast(t('status.policy.sync_timeout'))
  } else if (res.outcome === 'trigger_error') {
    toast(t('status.policy.trigger_failed', { error: res.error || 'unknown' }))
  }
}

async function handleLockCheckUpdate() {
  const found = await updaterStore.checkForUpdates({
    openDialogIfAvailable: true,
    forceOpenOnBlocked: true,
  })
  if (found) return
  if (updaterStore.status === 'up_to_date') {
    toast(t('status.update.up_to_date'))
  } else if (updaterStore.status === 'error') {
    toast(t('status.update.check_failed', { error: updaterStore.error || 'unknown' }))
  }
}

async function copyLockDeviceId() {
  if (!policyStore.deviceId) return
  if (await copyTextToClipboard(policyStore.deviceId)) {
    toast(t('status.policy.device_id_copied'))
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    void policyStore.refreshOnOpen()
  }
}

async function handleReloadConfig() {
  const ok = await configStore.loadConfig()
  if (ok && configStore.configLoadState === 'ready') {
    toast(t('config.reload_success'))
  }
}

async function handleConfirmUseBackup() {
  try {
    const messageBox = await getMessageBox()
    await messageBox.confirm(
      t('config.confirm_use_backup_dialog'),
      t('config.recovered_banner_title'),
      {
        confirmButtonText: t('common.confirm'),
        cancelButtonText: t('common.cancel'),
        type: 'warning',
        appendTo: 'body',
      }
    )
    configStore.confirmRecoveredOverwrite()
    toast(t('config.backup_overwrite_enabled'))
  } catch (e) {
    if (e === 'cancel' || e === 'close') return
  }
}
const systemPrefersDark = ref(window.matchMedia('(prefers-color-scheme: dark)').matches)

const isDark = computed(() => {
  if (settingsStore.theme === 'system') return systemPrefersDark.value
  return settingsStore.theme === 'dark'
})

// Composables — break circular dependency
const history = usePageHistory()
const nav = usePageNavigation({
  isHandlingPopstate: history.isHandlingPopstate,
  animateToPage: (pageId) => swipe.settleTo(PAGE_INDEX_BY_ID[pageId]),
})
history.bindSetActivePage(nav.setActivePage)
provide(NAVIGATE_TO_PAGE_KEY, nav.handlePageChange)

const visualViewport = window.visualViewport
const touchInput = window.matchMedia('(any-pointer: coarse)')
const KEYBOARD_HEIGHT_THRESHOLD = 100
let viewportWidth = window.innerWidth
let fullViewportHeight = window.innerHeight

function syncSearchKeyboardViewport() {
  const searchFocused =
    touchInput.matches &&
    nav.activePage.value === 'apps' &&
    document.activeElement?.matches('input[data-app-search]')
  const keyboardStillVisible =
    nav.activePage.value === 'apps' && searchKeyboardHeight.value !== null
  if (viewportWidth !== window.innerWidth || (!searchFocused && !keyboardStillVisible)) {
    viewportWidth = window.innerWidth
    fullViewportHeight = window.innerHeight
  }

  fullViewportHeight = Math.max(fullViewportHeight, window.innerHeight)
  const visibleHeight = visualViewport?.height ?? window.innerHeight
  // Android hosts may shrink either the visual viewport or the entire WebView.
  const availableHeight = Math.min(window.innerHeight, visibleHeight * (visualViewport?.scale ?? 1))
  const keyboardOpen = fullViewportHeight - availableHeight >= KEYBOARD_HEIGHT_THRESHOLD
  searchKeyboardHeight.value =
    (searchFocused || keyboardStillVisible) && keyboardOpen
      ? Math.floor(Math.min(window.innerHeight, visibleHeight))
      : null
}

watch(nav.activePage, syncSearchKeyboardViewport, { flush: 'post' })

const swipe = usePageSwipe({
  activePage: nav.activePage,
  pageStageWidth: nav.pageStageWidth,
  pageStageRef,
  primeNeighborPages: nav.primeNeighborPages,
  setActivePageSilent: nav.setActivePageSilent,
})

/*
 * 悬浮底栏滑块：按住横向拖动切页。拖动中把页面轨道按进度实时推过去
 * （swipe.previewTo），松手交给 nav.handlePageChange 做吸附 + 历史入栈；
 * 落点即当前页时只让它回弹。
 */
const navSlider = useNavSlider({
  navRef: bottomNavRef,
  activeIndex: nav.activePageIndex,
  itemCount: computed(() => nav.pages.value.length),
  // 滑块往右滑 = 选中靠后的页 = 页面内容向左移动，所以进度取负
  onPreview: (index, progress) => swipe.previewTo(index, -progress * nav.pageStageWidth.value),
  onHoverIndex: (index) => {
    const pageId = nav.pages.value[index]?.id
    if (pageId) nav.primeNeighborPages(index)
  },
  onCommit: (index) => {
    const pageId = nav.pages.value[index]?.id
    if (!pageId) return
    if (pageId === nav.activePage.value) {
      swipe.settleTo(index)
      return
    }
    nav.handlePageChange(pageId)
  },
})

function handleNavClick(pageId: PageId) {
  // 拖动尾巴的 click 丢掉，否则会把刚吸附到的页又拉回抬手处的 tab
  if (navSlider.shouldSuppressClick()) return
  nav.handlePageChange(pageId)
}

function primePage(pageId: PageId) {
  if (pageId === 'home') return
  nav.primeNeighborPages(PAGE_INDEX_BY_ID[pageId])
}

// Theme
watch(isDark, (v) => applyThemeToDocument(v), { immediate: true })
watch(
  locale,
  (value) => {
    document.documentElement.lang = value === 'zh' ? 'zh-CN' : value
  },
  { immediate: true }
)

// Lifecycle
function syncWidth() {
  nav.syncPageStageWidth(pageStageRef.value)
  swipe.snapToCurrentPage()
}

watch(
  pageStageRef,
  (el) => {
    pageStageResizeObserver?.disconnect()
    pageStageResizeObserver = null
    if (el) {
      syncWidth()
      if (typeof window.ResizeObserver === 'function') {
        pageStageResizeObserver = new window.ResizeObserver(syncWidth)
        pageStageResizeObserver.observe(el)
      }
    }
  },
  { flush: 'post', immediate: true }
)

onMounted(() => {
  history.setupHistory()
  void policyStore.refreshOnOpen()
  nav.scheduleConfigBootstrap()
  nav.schedulePageWarmup()
  nav.scheduleAppDataWarmup()

  document.addEventListener('visibilitychange', handleVisibilityChange)
  window.addEventListener('resize', syncWidth, { passive: true })
  window.addEventListener('resize', syncSearchKeyboardViewport, { passive: true })
  visualViewport?.addEventListener('resize', syncSearchKeyboardViewport, { passive: true })

  mediaQuery = window.matchMedia('(prefers-color-scheme: dark)')
  systemPrefersDark.value = mediaQuery.matches
  mediaQueryListener = (event) => {
    systemPrefersDark.value = event.matches
  }
  mediaQuery.addEventListener('change', mediaQueryListener)
})

onUnmounted(() => {
  history.cleanup()
  swipe.cleanup()
  nav.cleanup()

  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('resize', syncWidth)
  window.removeEventListener('resize', syncSearchKeyboardViewport)
  visualViewport?.removeEventListener('resize', syncSearchKeyboardViewport)
  pageStageResizeObserver?.disconnect()
  pageStageResizeObserver = null

  if (mediaQuery && mediaQueryListener) {
    mediaQuery.removeEventListener('change', mediaQueryListener)
  }
})
</script>

<style scoped>
.app-container {
  display: flex;
  height: 100vh;
  height: 100dvh;
  min-height: 0;
  background: var(--background);
  padding: 0 var(--safe-area-inset-right, env(safe-area-inset-right, 0px))
    var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px))
    var(--safe-area-inset-left, env(safe-area-inset-left, 0px));
}

.app-container--search-keyboard {
  padding-bottom: 0;
}

.app-container--search-keyboard .page-scroll {
  padding-bottom: 1rem;
}

.app-header {
  padding-top: calc(var(--safe-area-inset-top, env(safe-area-inset-top, 0px)) + 0.875rem);
  padding-left: 0.25rem;
  padding-right: 0.25rem;
  padding-bottom: 0.75rem;
  border-radius: 0;
  margin-bottom: 0.625rem;
  box-shadow: none;
  position: sticky;
  top: 0;
  z-index: 20;
  overflow: hidden;
  background: var(--md-surface-translucent, var(--background));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border);
}

.header-title {
  font-size: 1.375rem;
  font-weight: 700;
  color: var(--text);
  letter-spacing: -0.02em;
  display: flex;
  align-items: center;
  gap: 0.5rem;
  line-height: 1.1;
  position: relative;
  z-index: 1;
}

.version {
  font-family: ui-monospace, 'SFMono-Regular', Menlo, Monaco, Consolas, monospace;
  font-size: 0.72rem;
  font-weight: 600;
  color: var(--md-on-secondary-container);
  background: var(--md-secondary-container);
  border-radius: 999px;
  line-height: 1;
  padding: 0.2rem 0.52rem;
}

.main-content {
  flex: 1 1 auto;
  min-height: 0;
  padding: 0;
  overflow: hidden;
  display: flex;
}

.page-stage {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  touch-action: pan-y;
}

.page-stage--dragging {
  user-select: none;
  -webkit-user-select: none;
  cursor: grabbing;
}

.page-track {
  display: flex;
  height: 100%;
  will-change: transform;
  backface-visibility: hidden;
  -webkit-backface-visibility: hidden;
}

.page-panel {
  flex: 0 0 100%;
  box-sizing: border-box;
  min-width: 0;
  min-height: 0;
  height: 100%;
  padding: 0 1rem;
}

.page-scroll {
  height: 100%;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding-bottom: 5.5rem;
  -webkit-overflow-scrolling: touch;
  overscroll-behavior-y: none;
  overflow-anchor: none;
  touch-action: pan-y;
}

.page-scroll-content {
  min-height: 100%;
  /* 宽屏收口：内容列居中，避免卡片/表单被拉成满屏长条（手机竖屏够不到上限） */
  max-width: var(--content-max-width, 60rem);
  margin-inline: auto;
}

.page-view {
  min-height: 100%;
  width: 100%;
}

.page-placeholder {
  display: flex;
  flex-direction: column;
  gap: 0.875rem;
  padding: 1.5rem;
  border-radius: 1rem;
  min-height: 14rem;
}

.page-placeholder__line {
  height: 0.95rem;
  width: 100%;
  border-radius: 999px;
  background: linear-gradient(90deg, var(--border) 25%, var(--card-bg) 50%, var(--border) 75%);
  background-size: 200% 100%;
  animation: page-placeholder-shimmer 1.3s linear infinite;
  opacity: 0.75;
}

.page-placeholder__line--title {
  width: 42%;
  height: 1.2rem;
}

.page-placeholder__line--short {
  width: 65%;
}

@keyframes page-placeholder-shimmer {
  from {
    background-position: -200% 0;
  }

  to {
    background-position: 200% 0;
  }
}

.bottom-nav {
  /* 纵向内边距抽成变量：滑块（.nav-thumb）的上下 inset 要和它对齐 */
  --nav-pad-y: 0.625rem;
  display: flex;
  justify-content: space-around;
  align-items: center;
  padding: var(--nav-pad-y) var(--safe-area-inset-right, env(safe-area-inset-right, 0px))
    calc(var(--nav-pad-y) + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)))
    var(--safe-area-inset-left, env(safe-area-inset-left, 0px));
  /* 横向拖动留给指针手势（滑块切页），纵向仍允许系统滚动/手势 */
  touch-action: pan-y;
  border-radius: 0;
  box-shadow: none;
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  z-index: 100;
  pointer-events: auto;
  background: var(--md-surface-translucent, var(--card-bg));
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  border-top: 1px solid var(--border);
}

.dark .bottom-nav {
  background: var(--md-surface-translucent, var(--card-bg));
  border-top: 1px solid var(--border);
}

/*
 * 悬浮滑块：既是「当前页」指示器，也是拖动切页的抓手。
 * 位置/宽度由 useNavSlider 按真实 tab 的 offset 算好写进行内样式，
 * 这里只负责外观与过渡；静止时带过渡，拖动时去掉过渡跟手。
 */
.nav-thumb {
  position: absolute;
  top: var(--nav-pad-y);
  bottom: calc(var(--nav-pad-y) + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)));
  left: 0;
  z-index: 0;
  background: var(--md-primary-container);
  border-radius: 999px;
  box-shadow: none;
  pointer-events: none;
  will-change: transform;
  transition:
    transform 0.26s cubic-bezier(0.25, 1, 0.5, 1),
    width 0.2s ease;
}

.bottom-nav--dragging .nav-thumb {
  transition: none;
}

/* 拖动中不要保留起手 tab 的按压反馈（高亮由滑块负责） */
.bottom-nav--dragging .nav-item:active {
  background: transparent;
  transform: none;
}

.nav-item {
  position: relative;
  z-index: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.25rem;
  padding: 0.5rem 1rem;
  background: transparent;
  border: none;
  color: var(--text-secondary);
  transition:
    color 0.2s ease,
    background-color 0.2s ease,
    transform 0.2s ease;
  border-radius: 0.5rem;
  -webkit-tap-highlight-color: transparent;
  user-select: none;
  -webkit-user-select: none;
  cursor: pointer;
  touch-action: manipulation;
}

.nav-item:active {
  background: var(--surface-subtle);
  transform: scale(0.95);
}

.nav-item.active {
  /* 高亮底由 .nav-thumb 负责，这里只改配色，避免出现两个指示器 */
  background: transparent;
  color: var(--md-on-primary-container);
}

.nav-item.active svg {
  filter: none;
}

.nav-label {
  font-size: 0.75rem;
  font-weight: 500;
}

.nav-item.active .nav-label {
  font-weight: 600;
}

/*
 * 宽屏底部导航：满宽 + space-around 会把 4 个 tab 摊到 1280dp 的两端，
 * 这里收成居中悬浮胶囊（各 tab 等分），并给页面底部多留一点滚动余量。
 * 注意只改 .bottom-nav 自身定位，导航项点击/高亮逻辑不变。
 */
@media (min-width: 700px) {
  .page-scroll {
    padding-bottom: 7rem;
  }

  .bottom-nav {
    --nav-pad-y: 0.5rem;
    left: 50%;
    right: auto;
    transform: translateX(-50%);
    width: min(32rem, calc(100vw - 2rem));
    bottom: calc(0.75rem + var(--safe-area-inset-bottom, env(safe-area-inset-bottom, 0px)));
    padding: var(--nav-pad-y);
    gap: 0.25rem;
    border-radius: 999px;
    border: 1px solid var(--md-outline-variant);
    box-shadow: 0 10px 28px var(--shadow);
  }

  .dark .bottom-nav {
    border-color: var(--md-outline-variant);
  }

  .bottom-nav .nav-item {
    flex: 1 1 0;
    min-width: 0;
  }

  .nav-thumb {
    bottom: var(--nav-pad-y);
  }
}

.config-state-banner {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
  padding: 0.75rem 0.9rem;
  margin-bottom: 0.75rem;
  border-radius: 1rem;
  border: 1px solid var(--md-outline-variant);
  background: var(--md-surface-container-low);
}

.config-state-banner--warning {
  border-color: color-mix(in srgb, #d97706 42%, var(--md-outline-variant));
  background: color-mix(in srgb, #d97706 10%, var(--md-surface-container-low));
}

.config-state-banner--error {
  border-color: color-mix(in srgb, var(--md-error) 45%, var(--md-outline-variant));
  background: color-mix(in srgb, var(--md-error) 10%, var(--md-surface-container-low));
}

.config-state-banner__copy {
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
}

.config-state-banner__copy strong {
  font-size: 0.875rem;
  color: var(--md-on-surface);
}

.config-state-banner__copy p {
  margin: 0;
  font-size: 0.78rem;
  line-height: 1.45;
  color: var(--md-on-surface-variant);
}

.config-state-banner__actions {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.config-state-btn {
  padding: 0.35rem 0.75rem;
  border-radius: 999px;
  border: 1px solid var(--md-outline-variant);
  background: var(--md-surface);
  color: var(--md-on-surface);
  font-size: 0.78rem;
  font-weight: 600;
  cursor: pointer;
}

.config-state-btn--primary {
  border-color: var(--md-primary);
  color: var(--md-primary);
}

.policy-lock-gate {
  flex: 1 1 auto;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  min-height: 0;
}

.policy-lock-card {
  width: min(26rem, 100%);
  padding: 1.5rem;
  border-radius: 1.25rem;
  border: 1px solid color-mix(in srgb, var(--md-error) 35%, var(--md-outline-variant));
  background: var(--md-surface-container-low);
  display: flex;
  flex-direction: column;
  align-items: center;
  text-align: center;
  gap: 0.75rem;
}

.policy-lock-icon {
  width: 52px;
  height: 52px;
  border-radius: 16px;
  background: color-mix(in srgb, var(--md-error) 14%, transparent);
  color: var(--md-error);
  display: flex;
  align-items: center;
  justify-content: center;
}

.policy-lock-title {
  margin: 0;
  font-size: 1.125rem;
  font-weight: 700;
  color: var(--md-on-surface);
}

.policy-lock-reason {
  margin: 0;
  font-size: 0.875rem;
  line-height: 1.5;
  color: var(--md-on-surface-variant);
}

.policy-lock-device {
  width: 100%;
  padding: 0.65rem 0.8rem;
  border-radius: 0.85rem;
  background: var(--md-surface);
  border: 1px solid var(--md-outline-variant);
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.policy-lock-device-label {
  font-size: 0.72rem;
  color: var(--md-on-surface-variant);
}

.policy-lock-device-row {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.5rem;
}

.policy-lock-copy-btn {
  border: 1px solid var(--md-outline-variant);
  background: transparent;
  color: var(--md-on-surface-variant);
  border-radius: 6px;
  padding: 0.25rem;
  display: inline-flex;
  cursor: pointer;
}

.policy-lock-neterr {
  margin: 0;
  font-size: 0.72rem;
  color: var(--md-error);
  overflow-wrap: anywhere;
}

.policy-lock-verify-btn {
  margin-top: 0.25rem;
  width: 100%;
  padding: 0.7rem 1rem;
  border-radius: 999px;
  border: none;
  background: var(--md-primary);
  color: var(--md-on-primary);
  font-size: 0.875rem;
  font-weight: 600;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 0.45rem;
  cursor: pointer;
}

.policy-lock-verify-btn:disabled {
  opacity: 0.7;
  cursor: default;
}

.spin-icon {
  animation: app-spin 0.9s linear infinite;
}

@keyframes app-spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
