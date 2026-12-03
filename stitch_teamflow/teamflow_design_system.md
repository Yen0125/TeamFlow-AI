---
name: "TeamFlow Precision Teal"
description: "High-craft, Linear-inspired SaaS design system for TeamFlow with Precision Teal tonal surfaces, Space Grotesk + Geist typography, and Soft Tactile elevation."
---

## Overview

TeamFlow Precision Teal replaces generic AI-template aesthetics with an editorial, high-craft SaaS workspace inspired by Linear, Plane, and Notion. Designed for cross-functional product, design, and engineering teams working in Traditional Chinese (繁體中文), the interface prioritizes scannability, calm tonal hierarchy, and immediate keyboard-friendly clarity over decorative chrome or emoji clutter.

## Colors

The palette pairs a deep **Precision Teal** primary (`#005C55` / `#0F766E`) with a crisp **Crimson Rose** secondary accent (`#BA0035` / `#E21E49`) reserved for urgent blockers, priority alerts, and destructive confirmations. Neutral surfaces sit on a cool mineral-tinted canvas (`#F7FAFA`) that steps cleanly to pure white (`#FFFFFF`) elevated cards and subtle mist containers (`#F1F4F4`, `#EBEEEE`).

- **Primary:** Anchors primary actions, active navigation states, and progress indicators.
- **Secondary:** Highlights high-priority tasks, overdue warnings, and critical status markers.
- **Surface Hierarchy:** Uses tonal steps (`surface` → `surface-container-low` → `surface-container-lowest`) to separate sidebar, workspace canvas, and interactive cards without heavy borders.

```yaml
colors:
  success: "#15803D"
  on-success: "#FFFFFF"
  warning: "#B45309"
  on-warning: "#FFFFFF"
  light:
    primary: "#005C55"
    on-primary: "#FFFFFF"
    primary-container: "#0F766E"
    on-primary-container: "#A3FAEF"
    secondary: "#BA0035"
    on-secondary: "#FFFFFF"
    secondary-container: "#E21E49"
    on-secondary-container: "#FFFBFF"
    tertiary: "#7F4025"
    on-tertiary: "#FFFFFF"
    tertiary-container: "#9C573A"
    on-tertiary-container: "#FFE5DB"
    error: "#BA1A1A"
    on-error: "#FFFFFF"
    error-container: "#FFDAD6"
    on-error-container: "#93000A"
    background: "#F7FAFA"
    on-background: "#181C1D"
    surface: "#F7FAFA"
    surface-dim: "#D7DBDB"
    surface-bright: "#F7FAFA"
    surface-container-lowest: "#FFFFFF"
    surface-container-low: "#F1F4F4"
    surface-container: "#EBEEEE"
    surface-container-high: "#E6E9E9"
    surface-container-highest: "#E0E3E3"
    on-surface: "#181C1D"
    surface-variant: "#D9E5E2"
    on-surface-variant: "#3E4947"
    outline: "#6E7977"
    outline-variant: "#BDC9C6"
    inverse-surface: "#2D3131"
    inverse-on-surface: "#EEF1F1"
    inverse-primary: "#80D5CB"
  dark:
    primary: "#80D5CB"
    on-primary: "#003733"
    primary-container: "#0F766E"
    on-primary-container: "#A3FAEF"
    secondary: "#FFB3B6"
    on-secondary: "#68001A"
    secondary-container: "#CC003C"
    on-secondary-container: "#FFDCDC"
    tertiary: "#FFB598"
    on-tertiary: "#552007"
    tertiary-container: "#9C573A"
    on-tertiary-container: "#FFE5DB"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    background: "#101414"
    on-background: "#E0E3E3"
    surface: "#101414"
    surface-dim: "#101414"
    surface-bright: "#363A3A"
    surface-container-lowest: "#0B0F0F"
    surface-container-low: "#181C1D"
    surface-container: "#1C2021"
    surface-container-high: "#272B2B"
    surface-container-highest: "#313536"
    on-surface: "#E0E3E3"
    surface-variant: "#3E4947"
    on-surface-variant: "#BDC9C6"
    outline: "#889391"
    outline-variant: "#3E4947"
    inverse-surface: "#E0E3E3"
    inverse-on-surface: "#2D3131"
    inverse-primary: "#006A63"
```

## Typography

**Space Grotesk** brings geometric, architectural precision to page titles and section headings, while **Geist** handles all UI controls, task titles, and body copy with crisp legibility. **Geist Mono** renders task IDs (`TF-104`), completion percentages, and timestamps with `tabular-nums` alignment. All screens use Google Material Symbols Outlined (never emojis) for iconography.

```yaml
typography:
  display-lg:
    fontFamily: "Space Grotesk"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Space Grotesk"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 36px
    letterSpacing: -0.5px
  headline-md:
    fontFamily: "Space Grotesk"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: -0.25px
  title-lg:
    fontFamily: "Geist"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.15px
  title-md:
    fontFamily: "Geist"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Geist"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Geist"
    fontSize: 12px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0.1px
  label-lg:
    fontFamily: "Geist"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Geist"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.15px
  label-sm:
    fontFamily: "Geist"
    fontSize: 11px
    fontWeight: 500
    lineHeight: 14px
    letterSpacing: 0.25px
  mono-sm:
    fontFamily: "Geist Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

The workspace uses a **Linear Sidebar Shell** for authenticated views: a fixed `240px` left navigation rail on `surface-container-low`, paired with a sticky `56px` top breadcrumb and command bar, and a fluid main canvas (`max-w-6xl`) with balanced SaaS density (`12px–16px` row padding, `24px` section gaps). Authentication uses a split-screen layout pairing brand context with a focused form panel.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 32px
```

## Elevation & Depth

**Soft Tactile** elevation relies on tonal surface stepping (`surface` → `surface-container-low` → `surface-container-lowest`) rather than heavy drop shadows or thick borders. Interactive cards and modals sit on `surface-container-lowest` (`#FFFFFF`) with diffused ambient shadows (`0 2px 10px rgba(24, 28, 29, 0.04)`) and subtle `1px` `outline-variant` hairlines only where row or table boundaries require crisp scannability.

## Shapes

Corners follow a calm `10px–12px` tactile radius for cards, panels, and inputs, stepping down to `6px` for nested badges and `9999px` for status pills and member avatars.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Motion is crisp and functional. Row hovers, tab switches, and button presses respond within `120ms`, while slide-over task inspectors and modal panels enter smoothly over `220ms` with a decelerating curve. Nothing loops or bounces.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Direct, calm, and professional in Traditional Chinese (繁體中文). Never use emoji icons in navigation, tabs, buttons, or headings.
- **Action Labels:** Use clear verb phrases (`建立專案`, `輸入邀請碼`, `新增任務`, `檢視詳情`) rather than vague labels.
- **Numbers & IDs:** Display task codes (`TF-101`), percentages (`68%`), and dates (`12/08`) in `mono-sm` with `tabular-nums`.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
