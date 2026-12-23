# 03-WORKBENCH BRANCH ADMIN PORT

Five directions branched from **03 · Workbench** (`../Administration Port Rework/03-workbench`). The manage site (`manage.localhost`) is redesigned around what the academic team does during a crisis committee session: it reads delegates' directives, gives each one a ruling, and awards effects that change countries' numbers in the simulation. One example is a +20% tank production buff for Egypt after a strong industrial directive.

All five use Workbench's visual system: Geist and Geist Mono, neutral greys, a floating sidebar with a "Jump to…" filter (Ctrl+K), black primary actions, and red only for destructive actions. Every design also keeps the eight existing management sections (Scenario, Countries, Dates, Map layers, Assets, Stock Management, Global effects and Linked effects).

**These are previews only.** Nothing is saved or connected. Navigation, filters, tabs, the directive and country pickers, composer templates and the composer's live summary all work. Save, apply and delete actions show a "Preview only" notice. All directives, standings and figures are sample data.

| Folder | Opens on | What it puts first |
| --- | --- | --- |
| `01-directive-desk` | Directives | A three-pane inbox. The directive list sits on the left, the full directive with its operative clauses in the middle, and the ruling form on the right (approve with an effect, approve with no effect, or reject). |
| `02-session-control` | Session | A session bar pinned above every page shows the in-game date, year progress, the delegate submissions switch and **Advance to 1962**. Below it are country standings with year-on-year changes, the directives awaiting a ruling, and the session activity log. |
| `03-effect-composer` | Award effect | A five-step composer: reason, countries, what changes, size and duration. It offers templates (Industrial boost, Sanctions, Tech breakthrough, One-off shock) and a live summary sentence with a with/without projection. Running effects are listed in the sidebar. |
| `04-country-ledger` | Country file | Each country in the sidebar shows its effect count. A country file shows stocks, every buff and debuff that reaches the country (with its source: directive, global or country effect), its directives and its planned stock. |
| `05-review-board` | Review board | The sidebar collapses to an icon rail so the board gets the full width. Directives move through Submitted → In review → Approved · needs effect → Effect applied, or to Rejected. Selecting a card opens an inspector that shows the next step. |

## New sections (shared by all five)

- **Session**: the in-game clock and standings.
- **Directives**: the inbox and ruling form.
- **Review board**: the directive pipeline.
- **Award effect**: the composer.
- **Country file**: one country's view.

Each design picks which of these sections to show, in what order, and which one opens first, through `window.DESIGN` in its `index.html`.

Item links can be deep-linked: `#directives/D-012`, `#board/D-012`, `#composer/D-014`, `#profile/1`.

## Files

- `_shared/`: the source for the copies in each folder. `base.css` is Workbench's stylesheet. `components.css` contains the crisis components. `render.js` and `data.js` hold the shared renderer and sample data.
- In each design folder:
  - `styles.css` is `base.css` followed by `components.css`.
  - `design.css` contains the design's own shell.
  - `index.html` contains the shell markup and the `window.DESIGN` config.
  - `assets/` and `switchyard-fonts.json` come from 03 · Workbench.

After you edit a file in `_shared`, copy it into every design folder again.

## Viewing

You can open any `index.html` directly. The designs are also in Switchyard, in the instance **03-WORKBENCH BRANCH ADMIN PORT**, with one tab per design. Fonts load from Google Fonts, so without an internet connection the designs fall back to Segoe UI.
