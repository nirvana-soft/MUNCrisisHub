# Administration Port Rework

Design directions for the MUN Crisis Hub manage site (`manage.localhost`, `ch-source/public/js/views/admin.js`).
Each folder is a static, self-contained mock-up. Open its `index.html` directly, or view it in Switchyard (instance **Administration Port Rework**).

Every design includes all eight management sections: Scenario, Countries, Dates, Map layers, Assets (Equipment / Resources), Stock Management, Global effects and Linked effects.
The sections use the same fields, labels and helper text as the live admin view. Navigation, the Assets sub-tabs, the Stock Management country picker, map-layer toggles and the country password dialog all work. Saving and deleting are not connected; they show a "Preview only" notice.

## Round 2 (current)

| Folder | Direction | Typefaces | Layout |
| --- | --- | --- | --- |
| `01-atelier` | Swiss / International: pure white, black type, brand red as the only accent | Instrument Sans + Instrument Serif | Top bar and a plain text index column, oversized serif titles and figures |
| `02-chancery` | Formal and diplomatic: navy sidebar, white documents on a cool grey desk, brass highlights | Cormorant Garamond + Source Sans 3 | Full-height navy sidebar plus a utility bar with breadcrumb and user |
| `03-workbench` | Calm modern product tool: neutral greys, black primary actions | Geist + Geist Mono | Floating sidebar with grouped sections and a "Jump to…" filter (Ctrl+K) |
| `04-night-desk` | Evolution of today's Crisis Hub look: existing navy surfaces and cyan accent, refined | Space Grotesk + DM Sans (the current site fonts) | Two-tier top bar with the sections as tabs, centred content column |
| `05-mosaic` | Board of tiles: cool grey, white tiles, deep teal selection | Manrope + JetBrains Mono | No sidebar; the sections are tiles with live counts above the workspace |
| `06-dossier-sidebar` | Round 1's Dossier briefing-file style, rebuilt with a sidebar | Newsreader + Public Sans | Left sidebar styled as the file's cover and table of contents |

## Round 1 (archived)

The first five directions (Situation Room, Dossier, Ledger, Quartermaster, Cartographer) were not chosen. They are kept in `_v1/` and in the Switchyard instance **Administration Port Rework (v1)**.

## Files in each folder

- `index.html`: the design's own shell markup, plus any design-only behaviour (Workbench's filter, Mosaic's tile counts)
- `styles.css`: the design's own visual system
- `render.js`: section content, the same in every folder. Designs can set `window.NAV_GROUPS` to add headings to the section list.
- `data.js`: sample data in the shape of `scenario.json`, the same in every folder. The values are illustrative and do not come from a live scenario.
- `assets/`: wordmark PNGs, favicon and the preview scenario's 1960 map layers, copied from `ch-source`
- `switchyard-fonts.json`: the fonts offered in Switchyard **Tweaks**

Fonts load from Google Fonts, so the mock-ups need an internet connection to show the intended typefaces. Without one, they fall back to system fonts.
