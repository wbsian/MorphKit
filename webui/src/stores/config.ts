// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Device Faker: https://github.com/Seyud/device_faker

import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import type { Config, Template, AppConfig } from '../types'
import { readFile, writeFile, getFileState, mkdir, getModuleInfo } from '../utils/ksu'
import { parse as parseToml } from 'smol-toml'
import { anyConfigApplies, resolvePackageConfig, resolvePackageMatches } from '../utils/package'
import { toast } from 'kernelsu-alt'
import { useI18n } from '../utils/i18n'
import { usePolicyStore } from './policy'
import {
  extractTemplateOrderFromToml,
  mergeAppConfigWithExisting,
  mergeTemplateWithExisting,
  sanitizeConfigForSave,
  stringifyConfigWithOrder,
  validateConfigShape,
} from '../utils/config'

export type ConfigLoadState = 'idle' | 'loading' | 'ready' | 'recovered' | 'error'

import {
  MODULE_CONFIG_DIR,
  MODULE_CONFIG_PATH,
  MODULE_DEFAULT_AUTHOR,
  MODULE_PROP_FALLBACK_PATHS,
  STORAGE_KEYS,
} from '../constants/module'

const CONFIG_PATH = MODULE_CONFIG_PATH
const CONFIG_BACKUP_KEY = STORAGE_KEYS.configBackup

/** 解析 module.prop 的键值行（`key=value`，忽略注释与空行）。 */
function parseModulePropValue(content: string, key: string): string {
  const match = content.match(new RegExp(`^${key}=(.+)$`, 'm'))
  return match ? match[1].trim() : ''
}

export const useConfigStore = defineStore('config', () => {
  const config = ref<Config>({})
  // 未知时留空，由 UI 渲染成 `--`（避免把"没读到"显示成假的 0.0.0）
  const moduleVersion = ref('')
  const moduleVersionCode = ref(0)
  const moduleAuthor = ref(MODULE_DEFAULT_AUTHOR)
  const loading = ref(false)
  const saving = ref(false)
  const error = ref<string | null>(null)
  const bootstrapping = ref(false)
  const configReady = ref(false)
  const configLoadState = ref<ConfigLoadState>('idle')
  const backupOverwriteConfirmed = ref(false)
  const canSaveConfig = computed(
    () =>
      configLoadState.value === 'ready' ||
      (configLoadState.value === 'recovered' && backupOverwriteConfirmed.value)
  )
  const moduleMetaReady = ref(false)
  const templateOrder = ref<string[]>([])
  const { t } = useI18n()

  let bootstrapPromise: Promise<void> | null = null

  function saveConfigBackup(content: string) {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(CONFIG_BACKUP_KEY, content)
    } catch {
      // The backup is optional when the device file is available.
    }
  }

  function loadConfigBackup(): string | null {
    try {
      return typeof localStorage === 'undefined' ? null : localStorage.getItem(CONFIG_BACKUP_KEY)
    } catch {
      return null
    }
  }

  function rebuildTemplateOrder(preferredOrder?: string[]) {
    const templateKeys = Object.keys(config.value.templates || {})
    if (!preferredOrder || preferredOrder.length === 0) {
      templateOrder.value = templateKeys
      return
    }
    const keySet = new Set(templateKeys)
    const ordered = preferredOrder.filter((k) => keySet.has(k))
    const seen = new Set(ordered)
    for (const k of templateKeys) {
      if (!seen.has(k)) {
        ordered.push(k)
      }
    }
    templateOrder.value = ordered
  }

  // 加载配置文件
  async function loadConfig(): Promise<boolean> {
    loading.value = true
    configLoadState.value = 'loading'
    backupOverwriteConfirmed.value = false
    error.value = null
    try {
      let content: string | null = null

      try {
        content = await readFile(CONFIG_PATH)
      } catch {
        content = null
      }

      if (content && content.trim().length > 0) {
        const parsed = parseToml(content)
        validateConfigShape(parsed)
        config.value = parsed
        rebuildTemplateOrder(extractTemplateOrderFromToml(content))
        saveConfigBackup(content)
        configLoadState.value = 'ready'
        configReady.value = true
        return true
      }

      const fileState = await getFileState(CONFIG_PATH)
      if (fileState === 'missing' && (!content || content.trim().length === 0)) {
        // 仅当确认文件不存在时才创建默认配置
        await mkdir(MODULE_CONFIG_DIR)
        config.value = {}
        rebuildTemplateOrder([])
        await saveConfig()
        configLoadState.value = 'ready'
        configReady.value = true
        return true
      }

      throw new Error(t('config.load_failed'))
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
      const backup = loadConfigBackup()
      if (backup) {
        try {
          const parsedBackup = parseToml(backup)
          validateConfigShape(parsedBackup)
          config.value = parsedBackup
          rebuildTemplateOrder(extractTemplateOrderFromToml(backup))
          error.value = null
          configLoadState.value = 'recovered'
          configReady.value = true
          backupOverwriteConfirmed.value = false
          toast(t('config.backup_used'))
          return true
        } catch {
          // fallthrough
        }
      }
      configLoadState.value = 'error'
      configReady.value = false
      toast(t('config.backup_failed'))
      return false
    } finally {
      loading.value = false
    }
  }

  function confirmRecoveredOverwrite() {
    if (configLoadState.value === 'recovered') {
      backupOverwriteConfirmed.value = true
    }
  }

  // 保存配置文件
  async function saveConfig(update?: () => void, options?: { allowRecoveredOverwrite?: boolean }) {
    if (saving.value) {
      throw new Error(t('config.save_busy'))
    }
    if (update) {
      const policyStore = usePolicyStore()
      if (policyStore.isLocked) {
        throw new Error(t('status.policy.locked_save_error'))
      }
      if (
        configLoadState.value === 'recovered' &&
        !backupOverwriteConfirmed.value &&
        !options?.allowRecoveredOverwrite
      ) {
        throw new Error(t('config.save_blocked_recovered'))
      }
      if (configLoadState.value === 'error') {
        throw new Error(t('config.save_blocked_error'))
      }
      if (
        !configReady.value ||
        (configLoadState.value !== 'ready' && configLoadState.value !== 'recovered')
      ) {
        throw new Error(t('config.save_busy'))
      }
    }

    saving.value = true
    error.value = null
    try {
      const previous = config.value
      const previousOrder = templateOrder.value
      let configToSave: Config
      let nextOrder: string[]
      try {
        // Config mutators replace whole app/template entries. Copy their containers for the edit.
        config.value = {
          ...previous,
          templates: previous.templates && { ...previous.templates },
          apps: previous.apps && [...previous.apps],
        }
        templateOrder.value = [...previousOrder]
        update?.()
        nextOrder = [...templateOrder.value]
        configToSave = sanitizeConfigForSave(config.value)
      } finally {
        config.value = previous
        templateOrder.value = previousOrder
      }
      let content = stringifyConfigWithOrder(configToSave, nextOrder)
      if (!content || content.trim().length === 0) {
        // 空配置也需保持文件非空（写后校验与下次加载都按内容非空判断），用注释占位，不写任何键
        content = '# 空配置，全部使用模块默认值\n'
      }

      await writeFile(CONFIG_PATH, content)

      const verifyContent = import.meta.env?.DEV ? content : await readFile(CONFIG_PATH)
      if (verifyContent.trim() !== content.trim()) {
        throw new Error(t('config.save_verify_failed'))
      }

      const parsedVerified = parseToml(verifyContent)
      validateConfigShape(parsedVerified)
      config.value = parsedVerified
      rebuildTemplateOrder(extractTemplateOrderFromToml(verifyContent))
      saveConfigBackup(verifyContent)
      configLoadState.value = 'ready'
      configReady.value = true
      backupOverwriteConfirmed.value = false
    } catch (e) {
      error.value = e instanceof Error ? e.message : String(e)
      throw e
    } finally {
      saving.value = false
    }
  }

  // 加载模块版本
  async function loadModuleVersion() {
    // 首选宿主直供的 `ksu.moduleInfo()`：不依赖文件读写、也不依赖模块目录名。
    const moduleInfo = getModuleInfo()
    let version = (moduleInfo?.version || '').trim()
    let versionCode =
      typeof moduleInfo?.versionCode === 'number' && Number.isFinite(moduleInfo.versionCode)
        ? moduleInfo.versionCode
        : 0
    let author = (moduleInfo?.author || '').trim()

    if (!version || !author || !versionCode) {
      const candidates: string[] = []
      if (moduleInfo?.moduleDir) {
        candidates.push(`${moduleInfo.moduleDir.replace(/\/+$/, '')}/module.prop`)
      }
      candidates.push(...MODULE_PROP_FALLBACK_PATHS)

      for (const path of candidates) {
        try {
          const content = await readFile(path)
          if (!content) continue
          if (!version) version = parseModulePropValue(content, 'version')
          if (!versionCode) {
            const parsedCode = Number.parseInt(parseModulePropValue(content, 'versionCode'), 10)
            if (Number.isFinite(parsedCode) && parsedCode > 0) versionCode = parsedCode
          }
          if (!author) author = parseModulePropValue(content, 'author')
          if (version && author && versionCode) break
        } catch {
          // 该路径不可读（不存在 / 无权限），继续尝试下一个
        }
      }
    }

    if (version) {
      moduleVersion.value = version
    }
    if (versionCode > 0) {
      moduleVersionCode.value = versionCode
    }
    if (author) {
      moduleAuthor.value = author
    }
  }

  async function bootstrap() {
    if (configReady.value && moduleMetaReady.value) {
      return
    }

    if (!bootstrapPromise) {
      bootstrapping.value = true
      bootstrapPromise = Promise.allSettled([
        loadConfig()
          .then((ok) => {
            configReady.value = ok
          })
          .catch(() => {
            configReady.value = false
          }),
        loadModuleVersion().finally(() => {
          moduleMetaReady.value = true
        }),
      ])
        .then(() => undefined)
        .finally(() => {
          bootstrapping.value = false
          bootstrapPromise = null
        })
    }

    return bootstrapPromise
  }

  // 获取所有模板（使用 computed 缓存）
  const templates = computed(() => config.value.templates || {})
  const templateEntries = computed(() => {
    const names = new Set(templateOrder.value)
    const orderedEntries = templateOrder.value.flatMap((name) => {
      const template = templates.value[name]
      return template ? [{ name, template }] : []
    })

    const remainingEntries = Object.entries(templates.value)
      .filter(([name]) => !names.has(name))
      .map(([name, template]) => ({ name, template }))

    return [...orderedEntries, ...remainingEntries]
  })

  // 获取所有应用配置（使用 computed 缓存）
  const apps = computed(() => config.value.apps || [])

  // 获取应用伪装数量（使用 computed 自动缓存）
  const deviceFakerCount = computed(() => {
    let count = 0

    // 统计模板中的包名
    for (const template of Object.values(templates.value)) {
      if (template.packages) {
        count += template.packages.length
      }
    }

    // 统计直接配置的应用
    count += apps.value.length

    return count
  })

  // 获取模板数量（使用 computed 自动缓存）
  const templateCount = computed(() => Object.keys(templates.value).length)

  // 兼容旧的函数式 API
  function getTemplates(): Record<string, Template> {
    return templates.value
  }

  // 兼容旧的函数式 API
  function getApps(): AppConfig[] {
    return apps.value
  }

  // 兼容旧的函数式 API
  function getDeviceFakerCount(): number {
    return deviceFakerCount.value
  }

  // 添加或更新模板
  function setTemplate(name: string, template: Template, options?: { replace?: boolean }) {
    if (!config.value.templates) {
      config.value.templates = {}
    }

    if (!templateOrder.value.includes(name)) {
      templateOrder.value.push(name)
    }

    if (options?.replace) {
      config.value.templates[name] = template
      return
    }

    config.value.templates[name] = mergeTemplateWithExisting(config.value.templates[name], template)
  }

  function renameTemplate(
    oldName: string,
    newName: string,
    template: Template,
    options?: {
      overwrite?: boolean
    }
  ) {
    if (!config.value.templates) {
      config.value.templates = {}
    }

    const sourceName = oldName.trim()
    const targetName = newName.trim()

    if (sourceName === targetName) {
      if (!templateOrder.value.includes(targetName)) {
        templateOrder.value.push(targetName)
      }
      config.value.templates[targetName] = template
      return
    }

    if (
      !options?.overwrite &&
      Object.prototype.hasOwnProperty.call(config.value.templates, targetName)
    ) {
      throw new Error(`Template "${targetName}" already exists`)
    }

    const nextTemplates: Record<string, Template> = {}
    let sourceFound = false

    for (const [name, currentTemplate] of Object.entries(config.value.templates)) {
      if (name === targetName) {
        continue
      }

      if (name === sourceName) {
        nextTemplates[targetName] = template
        sourceFound = true
        continue
      }

      nextTemplates[name] = currentTemplate
    }

    if (!sourceFound) {
      nextTemplates[targetName] = template
    }

    const nextTemplateOrder: string[] = []
    let orderSourceFound = false

    for (const name of templateOrder.value) {
      if (name === targetName) {
        continue
      }

      if (name === sourceName) {
        nextTemplateOrder.push(targetName)
        orderSourceFound = true
        continue
      }

      nextTemplateOrder.push(name)
    }

    if (!orderSourceFound) {
      nextTemplateOrder.push(targetName)
    }

    config.value.templates = nextTemplates
    templateOrder.value = nextTemplateOrder
  }

  // 删除模板
  function deleteTemplate(name: string) {
    if (config.value.templates) {
      delete config.value.templates[name]
    }

    templateOrder.value = templateOrder.value.filter((templateName) => templateName !== name)
  }

  // 添加或更新应用配置
  function setApp(appConfig: AppConfig) {
    if (!config.value.apps) {
      config.value.apps = []
    }
    const index = config.value.apps.findIndex((a: AppConfig) => a.package === appConfig.package)
    if (index >= 0) {
      config.value.apps[index] = mergeAppConfigWithExisting(config.value.apps[index], appConfig)
    } else {
      config.value.apps.push(appConfig)
    }
  }

  // 删除应用配置
  function deleteApp(packageName: string) {
    if (config.value.apps) {
      config.value.apps = config.value.apps.filter((a: AppConfig) => a.package !== packageName)
    }
  }

  function collectConfigPackageNames(): string[] {
    const packages: string[] = []
    for (const app of apps.value) {
      packages.push(app.package)
    }
    for (const template of Object.values(templates.value)) {
      if (template.packages) {
        packages.push(...template.packages)
      }
    }
    return packages
  }

  // 检查包名是否已配置（与 Rust 运行时查找键一致，禁止 @userId 互相串）
  function isPackageConfigured(packageName: string): boolean {
    return anyConfigApplies(collectConfigPackageNames(), packageName)
  }

  // 获取包名的最终配置（与 Rust 运行时同序：键优先，同键内 apps 先于模板）
  function getPackageConfig(
    packageName: string
  ): (Template & { source: string }) | AppConfig | null {
    const resolved = resolvePackageConfig(packageName, apps.value, templateEntries.value)
    if (!resolved) {
      return null
    }

    return resolved.kind === 'app'
      ? resolved.app
      : { ...resolved.template, source: resolved.templateName }
  }

  /**
   * 逐键扫描、命中即停的解析结果：同一键上的 [[apps]] / 模板两类命中 + 是否继承主应用回退配置。
   * 配置对话框用它判断「本实例到底用哪份配置」（与 Rust 运行时严格同源，不跨键混用）。
   */
  function resolvePackageMatchesFor(packageName: string) {
    return resolvePackageMatches(packageName, apps.value, templateEntries.value)
  }

  return {
    config,
    moduleVersion,
    moduleVersionCode,
    moduleAuthor,
    loading,
    saving,
    error,
    bootstrapping,
    configReady,
    configLoadState,
    backupOverwriteConfirmed,
    canSaveConfig,
    moduleMetaReady,
    // Computed 属性（自动缓存）
    templates,
    templateEntries,
    apps,
    deviceFakerCount,
    templateCount,
    // 函数
    bootstrap,
    loadConfig,
    confirmRecoveredOverwrite,
    saveConfig,
    loadModuleVersion,
    getTemplates,
    setTemplate,
    renameTemplate,
    deleteTemplate,
    getApps,
    setApp,
    deleteApp,
    getDeviceFakerCount,
    isPackageConfigured,
    getPackageConfig,
    resolvePackageMatchesFor,
  }
})
