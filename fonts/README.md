# Fonts

Every typeface the site uses is served from this directory, so no page asks another company's servers for a font.

- `site.css`: Instrument Sans, Instrument Serif and JetBrains Mono. The build puts it at the top of `/syberlabs.css`
  (`vite.config.js`), so a page that links the shared stylesheet needs nothing else.
- `v1/`: the `.woff2` files. They are the Latin subsets published by Fontsource 5.3.0,
  copied unchanged. `_headers` lets browsers keep them for a year, so a changed file goes in a new directory (`v2/`)
  and the stylesheets point there.
- `licenses/`: each family's SIL Open Font License 1.1 text, as shipped with the files.
- Studio pages declare their own faces from `v1/`: Silkscreen, IM Fell English (regular and italic) and IBM Plex Mono
  in the games' pages, and Sora (200, 300, 400) in `/fishtanks/sora.css` (Fontsource 5.3.0).
- `/live/` declares Cormorant Garamond (300, 400, 500 and 400 italic) and Jost (variable weight) in its own `<style>`
  (Fontsource 5.3.1, Latin subsets, SIL Open Font License 1.1).

To add a weight or a family, copy its `.woff2` from the matching `@fontsource` package, add an `@font-face` rule with
the subset's `unicode-range`, and add the licence text.
