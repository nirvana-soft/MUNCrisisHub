# MUN Crisis Hub (HTML / CSS / JS)

Rewrite of HistoAtlas v1.12 (ASP.NET Blazor + SQLite) as a plain HTML/CSS/JavaScript
front-end with a small zero-dependency Node.js server. Requires Node.js 22.5+.

## Run

1. First time only: `set-password.cmd admin` — migrated accounts have no usable password (see below).
2. `start.cmd`, then open:
   - **Public site** — http://localhost:5180/ : scenarios, atlas map, assets (equipment / resources)
     (delegates write them for an unlocked country), scenario manager, accounts.
   - **Manage site** — http://manage.localhost:5180/ : the academic team's workspace (the 05 Review Board design):
     Review board, Directives (inbox + ruling; a directive is recorded with its status flag and its global or
     linked effects), Session (clock, standings, activity),
     Country file, then Scenario (including map layers), Countries, Dates, Assets, Stock Management,
     Global and Linked effects, Deployed troops and Army.

   Set `PORT` to change the port, or `HOST=0.0.0.0` to allow LAN access.

   While it runs, type `restart` (or `rs`) and press Enter to restart the server; `stop` / `start`
   stop and start it without closing the window; `quit` or Ctrl+C exits (`tools/run-server.mjs`).

## Hosting with LHM (Local Hosting Manager)

The folder follows both LHM formats, so it can be added to Localhost Studio as-is.

- **Local** (`lhm.json`, type `node`): New session → Browse → this folder. LHM runs
  `node --env-file-if-exists=.env server/server.mjs` with its own `PORT`/`HOST`. Open the manage site at
  `http://manage.localhost:<port>/` (a `127.0.0.1` address cannot carry the `manage.` prefix).
- **Public** (`lhm-public.json`, site `crisis-hub`): Public hosting → New public site → this folder. Add **two**
  domains, e.g. `crisis.example.org` and `manage.crisis.example.org`, each with a DNS A record to the server.
  Health check: `GET /api/health`. `TRUST_PROXY=1` is set so client IPs, HTTPS and `Secure` cookies come from
  the proxy's `X-Forwarded-*` headers.
- **Data**: `data/` is the only data folder. It is never uploaded with a deploy, so the server starts empty.
  Either send your local scenarios with **Update database**, or create `/opt/crisis-hub/.env` with
  `CH_ADMIN_PASSWORD=…` (see `.env.example`) before the first deploy so a first administrator is created;
  remove it after signing in. `start.cmd` also reads a local `.env` if present.

## Public and manage sites

One server answers both host names; the page switches to management mode when the host
starts with `manage.`. When published, point both `example.org` and `manage.example.org`
at the server — no configuration needed. Links between the sites carry the sign-in across
with a single-use 60-second token, and signing out on one site signs out of both.
Access is still enforced by the server per account and scenario, not by host name.
Marker placement stays on the public map (managers see a "+ Marker" button there).

## Crisis committee workflow

Delegates hand directives in on paper; the academic team records each one on the manage site (Directives →
"+ Record", also on the Review board, Session and Country file pages) and can correct or delete it later. Directives
and rulings are never shown to delegates: every directive API route requires scenario manager access, and delegates
see only the effects awarded (not which directive they came from). Each directive moves
Submitted → In review → Approved (no effect yet) → Effect applied, or Rejected. Awarding an effect saves a global
effect linked to the directive in one step; a draft is saved but not applied until "Apply". Removing an awarded effect
returns its directive to Approved. The session clock (simulation year, in-game date, session number) is set from the Session page. All of it is stored in the scenario file
(`session`, `directives`, `activity`) and included in scenario archives.

## Styles and fonts

`css/site.css` + `css/app.css` are the original styles; `css/workbench.css` restyles the public site in the
manage site's visual system. While a scenario is open on the manage site, only `css/manage.css` (the design's
stylesheet) is active. Geist and Geist Mono are self-hosted in `public/fonts/` (the server CSP allows same-origin fonts only).

## Layout

| Path | Contents |
| --- | --- |
| `public/` | The website: `index.html`, `css/site.css` (original design system), `css/app.css`, `js/` (ES modules) |
| `server/` | `server.mjs` (static files + JSON API + authorization), `store.mjs` (JSON persistence), `auth.mjs`, `zip.mjs` |
| `data/` | Live data: `accounts.json`, `scenarios/catalog.json`, `scenarios/<slug>/scenario.json` + `uploads/` |
| `tools/` | `migrate-histoatlas.mjs` (one-time SQLite → JSON import), `set-password.mjs` |

## Migrated data

All scenario data (years, dates, countries, markers and their country links, resource types,
map layers and images, settings, scenario catalog and membership) was converted 1:1 with
the original ids. Two things could not be carried over as working secrets:

- **User passwords** — the original hashing parameters are unknown. The old salt/hash is kept
  under `legacyPassword` for reference; set new passwords with `set-password.cmd` or the Accounts page.
- **Country passwords** — encrypted with ASP.NET Data Protection keys. The encrypted values are kept
  under `legacyProtected`; set new ones in Administration → Countries.

Re-run the import with `node tools/migrate-histoatlas.mjs <histoatlas-folder> --force` (overwrites `data/`).
