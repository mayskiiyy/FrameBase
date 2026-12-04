# Framebase — Design System Specification

## 1. Visual Direction
Material Design 3 component structure paired with Cosmos editorial minimalism and Unsplash gallery usability. Clean, unbranded-free custom theme over Tailwind CSS and shadcn/ui primitives (never unstyled default shadcn).

## 2. Color Tokens
| Token | Light | Dark |
|---|---|---|
| `background` | `#F8F7F5` | `#101110` |
| `surface` | `#FFFFFF` | `#181A18` |
| `surface-container` | `#F0EFEC` | `#222422` |
| `elevated-surface` | `#E9E7E3` | `#2B2D2B` |
| `primary` | `#A94400` | `#FFB77C` |
| `on-primary` | `#FFFFFF` | `#512500` |
| `primary-container` | `#FFDBC2` | `#713600` |
| `on-primary-container` | `#321200` | `#FFDBC2` |
| `text-primary` | `#1B1C1B` | `#E5E5E1` |
| `text-secondary` | `#62635F` | `#A6A7A2` |
| `outline` | `#797A75` | `#8D8E87` |
| `error` | `#BA1A1A` | `#FFB4AB` |
| `brand-accent` | `#FF8A35` | `#FF8A35` |

All foreground/background pairs must satisfy WCAG 2.2 AA contrast.

## 3. Typography
- Font family: Google Sans (locally hosted with license) with fallback `system-ui, Arial, sans-serif`.
- Scale: Display `40px/600`, H1 `32px/600`, H2 `24px/600`, H3 `20px/500`, Body Large `16px/400`, Body `14px/400`, Label `13px/500`, Caption `12px/400`.

## 4. Geometry & Motion
- Card radius: `16px`, Modal radius: `24px`, Buttons: `12-16px` or pill.
- Spacing grid: `4px` base, gallery gaps `12-16px`.
- Micro-interactions: `120-180ms`, Modals: `180-240ms`, respecting `prefers-reduced-motion`.
- Gallery view modes: `Masonry` (default), `Justified`, `Grid` (persisted per user/browser).
