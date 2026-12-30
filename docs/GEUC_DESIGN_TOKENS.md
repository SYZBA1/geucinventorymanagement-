# GEUC Design Token Summary

Source: `files/geuc-design-tokens.pdf` (parsed text verified; final implementation should compare against the PDF).

## Brand/Semantic

- Primary: `#014948` (`--geuc-primary`)
- Primary light: `#026564`
- Primary dark: `#013534`
- Secondary: `#F7A400`
- Secondary light: `#FFB82E`
- Secondary dark: `#D98F00`
- Success: `#10B981` / light `#34D399` / dark `#059669`
- Error: `#EF4444` / light `#F87171` / dark `#DC2626`
- Warning: `#F59E0B` / light `#FBBF24` / dark `#D97706`
- Info: `#06B6D4` / light `#22D3EE` / dark `#0891B2`

## Surfaces and Text

- Light background `#F8FAFB`; dark `#061B1B`
- Light paper `#FFFFFF`; dark paper `#111827`/`#0A2625`
- Light track/table header `#F1F5F9`; dark track `#0D2E2D`
- Light primary text `#0F172A`; dark `#F8FAFC`
- Light secondary text `#475569`; dark `#94A3B8`
- Divider: light `rgba(226,232,240,0.9)`; dark `rgba(255,255,255,0.08)`
- CSS variables include `--geuc-bg`, `--geuc-paper`, `--geuc-text-primary`, `--geuc-text-secondary`, `--geuc-divider` and primary/secondary variables.

## Typography

Font stack: Plus Jakarta Sans, Inter, system sans-serif fallbacks.

Base: 14px; html 16px.

- h1 30px/700/1.25/-0.025em
- h2 24px/600/1.3/-0.02em
- h3 20px/600/1.35/-0.015em
- h4 18px/600/1.4/-0.01em
- h5 16px/600/1.45/-0.005em
- h6 14px/600/1.5
- body1 15px/1.55
- body2 13.5px/1.55
- button 14px/600/no transform
- caption 12px/1.4
- overline 11px/700/0.08em/uppercase

## Layout

- Spacing unit 4px
- Base radius 12px
- Toolbar 64px
- Navigation 260px expanded / 82px collapsed
- Breakpoints: xs 0, sm 600, md 900, lg 1200, xl 1536

## Gradients

- Brand, banner, primary, gold, hero-dark and hero-light gradients are listed in the PDF and must be centralized.
- Primary alpha tints: 8/12/20.
- Secondary alpha tints: 8/12/20.
