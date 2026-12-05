// SPDX-License-Identifier: GPL-3.0-or-later
// Copyright (c) 2025-2026 Seyud
// Modified by sian (2026) for MorphKit
// Device Faker: https://github.com/Seyud/device_faker

export const THEME_META_COLORS = {
  light: '#f4f5f7',
  dark: '#0b0b0d',
} as const

export function applyThemeToDocument(isDarkMode: boolean) {
  const root = document.documentElement

  root.classList.toggle('dark', isDarkMode)
  root.dataset.theme = isDarkMode ? 'dark' : 'light'
  root.style.colorScheme = isDarkMode ? 'dark' : 'light'

  document
    .getElementById('theme-color')
    ?.setAttribute('content', isDarkMode ? THEME_META_COLORS.dark : THEME_META_COLORS.light)
}
