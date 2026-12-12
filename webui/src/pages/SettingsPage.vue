<!--
  SPDX-License-Identifier: GPL-3.0-or-later
  Copyright (c) 2025-2026 Seyud
  Device Faker: https://github.com/Seyud/device_faker
-->

<template>
  <div class="settings-page">
    <div class="settings-section glass-effect">
      <h2 class="section-title">{{ t('settings.display.title') }}</h2>

      <div class="setting-item setting-item-split">
        <div class="setting-info">
          <div class="setting-icon">
            <Moon :size="24" />
          </div>
          <div class="setting-text">
            <h3 class="setting-name">{{ t('settings.display.theme.label') }}</h3>
            <p class="setting-desc">{{ t('settings.display.theme.desc') }}</p>
          </div>
        </div>
        <el-select
          v-model="currentTheme"
          class="setting-control"
          :aria-label="t('settings.display.theme.label')"
          @change="onThemeChange"
        >
          <el-option
            v-for="opt in themeOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </el-select>
      </div>

      <div class="setting-item setting-item-split">
        <div class="setting-info">
          <div class="setting-icon">
            <Globe :size="24" />
          </div>
          <div class="setting-text">
            <h3 class="setting-name">{{ t('settings.display.language.label') }}</h3>
            <p class="setting-desc">{{ t('settings.display.language.desc') }}</p>
          </div>
        </div>
        <el-select
          v-model="currentLanguage"
          class="setting-control"
          :aria-label="t('settings.display.language.label')"
          @change="onLanguageChange"
        >
          <el-option
            v-for="opt in languageOptions"
            :key="opt.value"
            :label="opt.label"
            :value="opt.value"
          />
        </el-select>
      </div>
    </div>

    <div class="settings-section glass-effect">
      <h2 class="section-title">{{ t('settings.tools.title') }}</h2>

      <div class="setting-item">
        <div class="setting-info">
          <div class="setting-icon">
            <FileUp :size="24" />
          </div>
          <div class="setting-text">
            <h3 class="setting-name">{{ t('settings.tools.convert.label') }}</h3>
            <p class="setting-desc">{{ t('settings.tools.convert.desc') }}</p>
          </div>
        </div>
        <el-button type="primary" :loading="converting" @click="startConversion">
          {{ t('settings.tools.convert.btn') }}
        </el-button>
      </div>
    </div>

    <div class="settings-section glass-effect">
      <h2 class="section-title">{{ t('settings.module.title') }}</h2>

      <div class="setting-item setting-item-horizontal">
        <div class="setting-info">
          <div class="setting-icon">
            <Bug :size="20" />
          </div>
          <div class="setting-text">
            <h3 class="setting-name">{{ t('settings.module.debug.label') }}</h3>
            <p class="setting-desc">{{ t('settings.module.debug.desc') }}</p>
          </div>
        </div>
        <el-switch
          :model-value="configStore.config.debug === true"
          :disabled="configStore.saving"
          class="setting-control-switch"
          @change="onDebugChange"
        />
      </div>

      <div class="setting-item setting-item-horizontal">
        <div class="setting-info">
          <div class="setting-icon">
            <Trash2 :size="20" />
          </div>
          <div class="setting-text">
            <h3 class="setting-name">{{ t('settings.module.reset.title') }}</h3>
            <p class="setting-desc">{{ t('settings.module.reset.description') }}</p>
          </div>
        </div>
        <el-button
          type="danger"
          plain
          size="small"
          :loading="resetting"
          @click="confirmResetConfig"
        >
          {{ t('settings.module.reset.action') }}
        </el-button>
      </div>
    </div>

    <!-- 转换结果对话框 -->
    <el-dialog
      v-model="convertDialogVisible"
      :title="t('settings.dialog.result.title')"
      width="90%"
      :close-on-click-modal="false"
      :append-to-body="true"
      class="template-dialog"
      modal-class="template-dialog-modal"
    >
      <el-form label-width="100px" label-position="top">
        <el-form-item :label="t('settings.dialog.result.template_name_label')">
          <el-input
            v-model="convertedTemplateName"
            :placeholder="t('settings.dialog.result.template_name_placeholder')"
          />
        </el-form-item>
        <el-form-item class="form-item-wide" :label="t('settings.dialog.result.preview_label')">
          <el-input
            v-model="convertedContent"
            type="textarea"
            :rows="10"
            readonly
            class="code-font"
          />
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="convertDialogVisible = false">{{ t('common.cancel') }}</el-button>
        <el-button type="primary" @click="saveConvertedTemplate">{{
          t('settings.dialog.result.btn_save')
        }}</el-button>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { Moon, Globe, Bug, FileUp, Trash2 } from '@lucide/vue'
import { useConfigStore } from '../stores/config'
import { useSettingsStore } from '../stores/settings'
import { useI18n } from '../utils/i18n'
import { sanitizeTemplate } from '../utils/config'
import { toast } from 'kernelsu-alt'
import { useLazyMessageBox } from '../utils/elementPlus'
import type { Template } from '../types'
import { parseFirstTemplateFromToml } from '../utils/templateTransfer'
import { readZipSystemProp } from '../utils/zipReader'
import { convertPropertyTextToTemplate } from '../utils/propsToTemplate'

const configStore = useConfigStore()
const settingsStore = useSettingsStore()
const { t } = useI18n()

const currentTheme = computed({
  get: () => settingsStore.theme,
  set: (value: 'system' | 'light' | 'dark') => settingsStore.setTheme(value),
})
const currentLanguage = computed({
  get: () => settingsStore.language,
  set: (value: 'system' | 'zh' | 'en' | 'tr') => settingsStore.setLanguage(value),
})

const convertDialogVisible = ref(false)
const converting = ref(false)
const resetting = ref(false)
const getMessageBox = useLazyMessageBox()
const convertedTemplate = ref<Template | null>(null)
const convertedTemplateName = ref('')
const convertedContent = ref('')

function onThemeChange(value: string | number) {
  settingsStore.setTheme(value as 'system' | 'light' | 'dark')
}

function onLanguageChange(value: string | number) {
  settingsStore.setLanguage(value as 'system' | 'zh' | 'en' | 'tr')
}

const themeOptions = computed(() => [
  { value: 'system', label: t('settings.display.theme.system') },
  { value: 'light', label: t('settings.display.theme.light') },
  { value: 'dark', label: t('settings.display.theme.dark') },
])

const languageOptions = computed(() => [
  { value: 'system', label: t('settings.display.language.system') },
  { value: 'zh', label: t('settings.display.language.zh') },
  { value: 'en', label: t('settings.display.language.en') },
  { value: 'tr', label: t('settings.display.language.tr') },
])

async function confirmResetConfig() {
  if (resetting.value) return
  try {
    const messageBox = await getMessageBox()
    await messageBox.confirm(t('settings.module.reset.confirm'), t('settings.module.reset.title'), {
      confirmButtonText: t('settings.module.reset.action'),
      cancelButtonText: t('common.cancel'),
      type: 'warning',
    })
  } catch {
    return
  }

  resetting.value = true
  try {
    await configStore.saveConfig(() => {
      configStore.config.templates = {}
      configStore.config.apps = []
    })
    toast(t('settings.module.reset.success'))
  } catch {
    toast(t('settings.messages.save_failed'))
  } finally {
    resetting.value = false
  }
}

async function onDebugChange(value: boolean) {
  try {
    await configStore.saveConfig(() => {
      configStore.config.debug = value
    })
    toast(value ? t('settings.messages.debug_enabled') : t('settings.messages.debug_disabled'))
  } catch {
    toast(t('settings.messages.save_failed'))
  }
}

function pickZipFile(): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.zip'
    input.onchange = (event) => {
      const target = event.target as HTMLInputElement
      const file = target.files?.[0] || null
      resolve(file)
    }
    input.click()
  })
}

async function startConversion() {
  if (converting.value) return

  if (import.meta.env?.DEV) {
    const { mockConfig } = await import('../utils/mockData')
    const { templateData, defaultName } = parseFirstTemplateFromToml(mockConfig)
    convertedTemplate.value = templateData
    convertedTemplateName.value = defaultName
    convertedContent.value = mockConfig
    convertDialogVisible.value = true
    return
  }

  const file = await pickZipFile()
  if (!file) {
    return
  }

  converting.value = true

  try {
    // ZIP 在 WebView 内直接解析：不落盘、不 fork CLI、不依赖 manager 版本
    const { name, template, toml } = convertPropertyTextToTemplate(await readZipSystemProp(file))
    convertedTemplate.value = template
    convertedTemplateName.value = name
    convertedContent.value = toml
    convertDialogVisible.value = true
  } catch (err) {
    toast(
      `${t('settings.messages.convert_failed')}: ${err instanceof Error ? err.message : String(err)}`
    )
    console.error(err)
  } finally {
    converting.value = false
  }
}

async function saveConvertedTemplate() {
  const name = convertedTemplateName.value.trim()
  if (!name) {
    toast(t('settings.dialog.result.template_name_placeholder'))
    return
  }
  const template = convertedTemplate.value
  if (!template) return
  const sanitized = sanitizeTemplate(template)
  if (Object.keys(sanitized).length === 0) {
    toast(t('templates.messages.empty_template'))
    return
  }

  try {
    if (Object.prototype.hasOwnProperty.call(configStore.getTemplates(), name)) {
      const messageBox = await getMessageBox()
      await messageBox.confirm(
        t('templates.online.messages.exists_confirm', { name }),
        t('templates.online.messages.exists_title'),
        {
          confirmButtonText: t('templates.online.messages.overwrite'),
          cancelButtonText: t('common.cancel'),
          type: 'warning',
        }
      )
    }

    await configStore.saveConfig(() => configStore.setTemplate(name, sanitized, { replace: true }))
    toast(t('settings.messages.template_saved'))
    convertDialogVisible.value = false
  } catch (err) {
    if (err === 'cancel' || err === 'close') return
    toast(
      `${t('settings.messages.save_failed')}: ${err instanceof Error ? err.message : String(err)}`
    )
  }
}

// KeepAlive 无需手动同步，currentTheme/currentLanguage 已直接绑定 store computed
</script>

<style scoped>
.settings-page {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  width: 100%;
  /* 宽屏收窄：设置项是「左标题 + 右控件」，960px 满宽时两端相距过远（手机无影响） */
  max-width: var(--dialog-max-width, 46rem);
  margin-inline: auto;
  box-sizing: border-box;
  /* 确保宽度稳定，不受滚动条影响 */
  overflow: hidden;
}

.settings-section {
  padding: 1.125rem 1.25rem;
  border-radius: 1.125rem;
  box-shadow: 0 1px 2px var(--shadow);
}

.section-title {
  font-size: 1rem;
  font-weight: 600;
  color: var(--md-primary);
  margin-bottom: 0.5rem;
}

.setting-item {
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
  padding: 0.875rem 0;
  border-bottom: 1px solid var(--border);
}

.setting-item:last-child {
  border-bottom: none;
  padding-bottom: 0.25rem;
}

.setting-info {
  display: flex;
  align-items: center;
  gap: 0.875rem;
  flex: 1;
}

.setting-icon {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  background: var(--md-surface-container);
  border-radius: 11px;
  color: var(--md-primary);
  flex-shrink: 0;
}

.setting-text {
  flex: 1;
  overflow: hidden;
}

.setting-name {
  font-size: 1rem;
  font-weight: 500;
  color: var(--text);
  margin: 0 0 0.25rem 0;
  line-height: 1.5;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.setting-desc {
  font-size: 0.875rem;
  color: var(--text-secondary);
  margin: 0;
  line-height: 1.5;
}

.setting-control {
  width: 100%;
}

.setting-item-horizontal {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
}

.setting-item-split {
  flex-direction: row;
  align-items: flex-start;
  justify-content: space-between;
  gap: 1rem;
}

.setting-item-split .setting-info {
  min-width: 0;
}

.setting-item-split .setting-name {
  white-space: normal;
  text-overflow: clip;
}

.setting-item-split .setting-desc {
  overflow-wrap: anywhere;
}

.setting-item-split .setting-control {
  width: clamp(7rem, 30vw, 11rem);
  min-width: 7rem;
  flex-shrink: 1;
}

.setting-control-switch {
  flex-shrink: 0;
  margin-left: 1rem;
}

/* Code font for preview */
.code-font {
  font-family: monospace;
}

.form-tip {
  font-size: 0.75rem;
  color: var(--text-secondary);
  margin-top: 0.25rem;
}
</style>
