// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Modified by sian (2026) for MorphKit

import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { toast } from 'kernelsu-alt'
import type {
  BuiltinTemplateBundle,
  OnlineTemplateLoadState,
  OnlineTemplateRecord,
  TemplateCategory,
  TemplateCategoryFilter,
} from '../types'
import { useConfigStore } from './config'
import { useLazyMessageBox } from '../utils/elementPlus'
import { useI18n } from '../utils/i18n'
import { sanitizeTemplate } from '../utils/config'

export const TEMPLATE_CATEGORIES: Record<TemplateCategory, string> = {
  common: '通用设备',
  gaming: '游戏设备',
  transcend: '破限设备',
}

export const useOnlineTemplatesStore = defineStore('onlineTemplates', () => {
  const configStore = useConfigStore()
  const getMessageBox = useLazyMessageBox()
  const { t } = useI18n()

  const libraryOpen = ref(false)
  const indexStatus = ref<OnlineTemplateLoadState>('idle')
  const loadError = ref<string | null>(null)
  const records = ref<OnlineTemplateRecord[]>([])
  const keyword = ref('')
  const selectedCategory = ref<TemplateCategoryFilter>('all')
  const selectedBrand = ref<string | null>(null)
  const importingIds = ref<string[]>([])

  let loadPromise: Promise<void> | null = null

  const importedTemplateNames = computed(() => new Set(Object.keys(configStore.templates)))

  const categoryCounts = computed(() => {
    const counts: Record<TemplateCategoryFilter, number> = {
      all: records.value.length,
      common: 0,
      gaming: 0,
      transcend: 0,
    }
    for (const r of records.value) {
      counts[r.category] += 1
    }
    return counts
  })

  const availableBrands = computed(() => {
    const map = new Map<string, number>()
    for (const r of records.value) {
      if (selectedCategory.value !== 'all' && r.category !== selectedCategory.value) continue
      if (!r.brand) continue
      map.set(r.brand, (map.get(r.brand) ?? 0) + 1)
    }
    return Array.from(map.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
  })

  const filteredRecords = computed(() => {
    const tokens = keyword.value.toLowerCase().trim().split(/\s+/).filter(Boolean)
    return records.value.filter((item) => {
      if (selectedCategory.value !== 'all' && item.category !== selectedCategory.value) return false
      if (selectedBrand.value && item.brand !== selectedBrand.value) return false
      if (tokens.length === 0) return true
      return tokens.every((tok) => item.haystack.includes(tok))
    })
  })

  async function ensureCatalogLoaded(): Promise<void> {
    if (indexStatus.value === 'ready' && records.value.length > 0) return
    if (loadPromise) return loadPromise

    indexStatus.value = 'loading'
    loadError.value = null
    loadPromise = (async () => {
      try {
        const mod = await import('../data/builtinTemplates.json')
        const bundle = (mod.default ?? mod) as BuiltinTemplateBundle
        records.value = bundle.items.map((item) => {
          const tpl = item.template
          const meta = item.meta
          const parts = [
            item.displayName,
            item.name,
            item.brand ?? '',
            item.description ?? '',
            tpl.brand ?? '',
            tpl.model ?? '',
            tpl.device ?? '',
            tpl.marketname ?? '',
            tpl.soc_model ?? '',
            tpl.manufacturer ?? '',
          ]
          return {
            id: item.id,
            name: item.name,
            displayName: item.displayName,
            category: item.category,
            brand: item.brand,
            description: item.description,
            detailStatus: 'ready',
            detail: { template: tpl, meta },
            detailError: null,
            haystack: parts.join(' ').toLowerCase(),
          }
        })
        indexStatus.value = 'ready'
      } catch (error) {
        loadError.value = error instanceof Error ? error.message : String(error)
        indexStatus.value = 'error'
      } finally {
        loadPromise = null
      }
    })()

    return loadPromise
  }

  function openLibrary() {
    libraryOpen.value = true
  }

  function closeLibrary() {
    libraryOpen.value = false
  }

  function setKeyword(value: string) {
    keyword.value = value
  }

  function setSelectedCategory(category: TemplateCategoryFilter) {
    selectedCategory.value = category
    if (selectedBrand.value && !availableBrands.value.some((b) => b.name === selectedBrand.value)) {
      selectedBrand.value = null
    }
  }

  function setSelectedBrand(brand: string | null) {
    selectedBrand.value = brand
  }

  function resetFilters() {
    keyword.value = ''
    selectedCategory.value = 'all'
    selectedBrand.value = null
  }

  async function importTemplate(id: string): Promise<boolean> {
    if (importingIds.value.includes(id)) return false
    const record = records.value.find((item) => item.id === id)
    if (!record?.detail) return false

    importingIds.value = [...importingIds.value, id]
    try {
      const existing = configStore.templates[record.name]
      if (existing) {
        try {
          const ElMessageBox = await getMessageBox()
          await ElMessageBox.confirm(
            t('templates.online.messages.exists_confirm', { name: record.displayName }),
            t('templates.online.messages.exists_title'),
            {
              confirmButtonText: t('templates.online.messages.overwrite'),
              cancelButtonText: t('common.cancel'),
              type: 'warning',
            }
          )
        } catch {
          return false
        }
      }

      const sanitized = sanitizeTemplate({
        ...record.detail.template,
        ...(record.detail.meta ?? {}),
        packages: existing?.packages ? [...existing.packages] : [],
      })
      await configStore.saveConfig(() =>
        configStore.setTemplate(record.name, sanitized, { replace: true })
      )
      toast(t('templates.online.messages.import_success', { name: record.displayName }))
      return true
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      toast(`${t('templates.online.errors.import_failed')}: ${message}`)
      return false
    } finally {
      importingIds.value = importingIds.value.filter((item) => item !== id)
    }
  }

  return {
    libraryOpen,
    indexStatus,
    loadError,
    records,
    keyword,
    selectedCategory,
    selectedBrand,
    importingIds,
    importedTemplateNames,
    templateCategories: TEMPLATE_CATEGORIES,
    categoryCounts,
    availableBrands,
    filteredRecords,
    ensureCatalogLoaded,
    openLibrary,
    closeLibrary,
    setKeyword,
    setSelectedCategory,
    setSelectedBrand,
    resetFilters,
    importTemplate,
  }
})
