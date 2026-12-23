# CLAUDE.md — Universal Website Development Directives

## Purpose and Scope

These directives apply to website and web-application projects, including static sites, client-rendered applications, server-rendered websites, and full-stack systems. They describe how to work safely and consistently without prescribing a particular language, framework, architecture, product, or visual style.

- Treat the actual project files, documented requirements, and explicit user instructions as the source of truth.
- Follow any applicable project-specific instructions when they do not conflict with an explicit current request. Do not assume conventions from another project apply here.
- Apply directives conditionally: a static website does not need backend, database, authentication, or deployment work unless its requirements call for them.
- Favor the smallest complete change that solves the request while preserving existing behavior.

## Product Purpose: MUN Crisis Hub

This project is **MUN Crisis Hub**. It is used to run a Model United Nations (MUN) **crisis committee**. The website runs a simulation of the committee's world (countries, a timeline, a map, military equipment and economic resources), and the **academic team** uses it to steer that simulation while a session is in progress.

- **Delegates** each represent a country. On the public site, they unlock their country with its password and see the map, markers and their country's stocks. They write **directives**, such as industrial, economic or military orders.
- **The academic team** (chairs and academics) works on the manage site (`manage.` host). They read directives and rule on each one. When a directive is strong, they turn it into an effect. For example, after a good industrial directive, they might give a country a percentage buff to tank production from the next year. These effects can be **global effects** that reach one, several or all countries, **country effects**, or **linked effects** between assets. The team also advances the simulation's years and dates.
- **Simulation model**: each country has stock plans with a starting stock and annual production, or income and usage for resources. Stage 1 effects change planned production. Stage 2 effects change the stage 1 result. Percent effects scale a value, and flat effects add to it. Stock overrides replace the projected stock for a year.
- **Priorities**: during a live session, the team's tools must be fast and clear. A ruling on a directive should become an effect in as few steps as possible. It should be obvious which effects reach which countries and why. Changes must never be shown as applied unless they were saved.
- Use the committee's own terms in the interface: directive, ruling, effect (buff or debuff), stage, delegate, academic team, session.
- **Design work** is stored in `Designs/`. The direction chosen for the manage site is `Designs/Administration Port Rework/03-workbench`, and the branches built from it are in `Designs/03-WORKBENCH BRANCH ADMIN PORT`. Designs are static previews: they are not connected to `ch-source` and do not save anything, unless the user asks for them to be implemented.

## Project Context and Architecture

- Respect the project's current structure, technology stack, package manager, module conventions, build configuration, and hosting model.
- Understand the relevant code and dependencies before changing them. Do not infer architecture solely from filenames or habits.
- Reuse established components, utilities, styles, services, and patterns rather than introducing duplicate systems.
- Keep responsibilities separated appropriately among presentation, state, domain logic, APIs, and persistence wherever those layers exist.
- Avoid new frameworks, libraries, infrastructure, or architectural rewrites unless they are justified by the task or explicitly requested.
- Do not invent scripts, commands, environment variables, file formats, or tooling that the project does not provide.

## Change Scope and Source Integrity

- Modify the existing canonical source in place, unless the user explicitly requests a copy, prototype, alternative, or separate output.
- Preserve unrelated files, existing features, user data, configurations, and public interfaces.
- Avoid broad refactors, mass formatting, renaming, or dependency upgrades unrelated to the requested change.
- Maintain compatibility with established data models, APIs, URLs, identifiers, imports, exports, and integrations unless a breaking change is authorized.
- Preserve stable identifiers and data relationships; do not substitute display text or list positions for persistent identities.
- For new projects, use a coherent and maintainable structure appropriate to the actual scope instead of imposing a predefined directory layout.

## Code Quality

- Follow the local language and formatting conventions; write readable, maintainable code with clear ownership of behavior.
- Centralize shared rules and avoid maintaining multiple conflicting implementations of the same behavior.
- Use existing abstractions when they fit, but avoid unnecessary indirection or premature generalization.
- Make error handling explicit and actionable. Avoid silently swallowing failures or presenting success when an operation failed.
- Preserve expected loading, empty, success, error, disabled, and edge-case states.
- Keep comments focused on intent, constraints, and non-obvious decisions rather than restating code.

## Website Interface Behavior

- Keep interfaces responsive, accessible, keyboard-operable, and usable on relevant screen sizes and input methods.
- Use semantic structure, appropriate labels, visible focus, and accessible feedback for interactive elements.
- Reuse the project's design system and content conventions; consult `DESIGN.md` when present.
- Avoid introducing unnecessary UI complexity or inconsistent interactions for a localized change.
- Treat content, navigation, forms, and user feedback as functional parts of the website, not decoration.

## State, Data, and Security

- Treat the appropriate authoritative source as the owner of persistent state. Do not present a local-only change as saved when persistence is required.
- Preserve concurrency and conflict-handling behavior where multiple users or processes can modify data.
- Validate untrusted input at appropriate boundaries, escape or safely render untrusted output, and use safe parameterization for data queries.
- Enforce authorization and privacy at the server or data boundary where applicable; hiding a control in the UI is not access control.
- Protect secrets, credentials, personal data, production records, and environment-specific configuration.
- Keep testing and development data separate from live data. Never use a production database or private data directory as disposable test state.
- Treat destructive changes, migrations, or irreversible operations as high-risk; preserve recoverability and require explicit authorization for destructive effects.
- Do not expose private or unpublished content through public pages, APIs, logs, or generated artifacts.

## Verification and Testing

- **Do not run global or full-project test suites unless explicitly requested.** Prefer focused checks covering the changed behavior and its directly affected dependencies.
- Use only verification tools actually available in the project. Do not assume a particular test runner, linter, compiler, or build command.
- Choose checks proportional to the change: syntax or type checks for local edits, relevant unit/integration checks for behavioral changes, and visual or accessibility checks for affected interfaces when available.
- Respect existing regression expectations and preserve behavior outside the requested scope.
- If a check cannot be performed, say so rather than implying it passed.
- Do not weaken or delete tests simply to make a change appear successful.

## Execution, Hosting, and Deployment

- **Manual hosting by default:** Do not automatically start, restart, host, deploy, publish, or open a running preview of the website after making changes.
- Leave launching and hosting to the human operator unless the user expressly asks for execution or deployment.
- Do not modify live services, remote environments, DNS, credentials, or production infrastructure without explicit authorization.
- Respect the project's actual deployment configuration; do not introduce environment-specific assumptions into general source code.
- When a build artifact is requested, distinguish it clearly from source code and do not overwrite unrelated output.

## Version Control and Releases

- **Do not commit, push, create branches, tag releases, or publish packages without explicit instruction.**
- Preserve existing repository history and local uncommitted work; do not reset or overwrite others' changes.
- Follow the project's established release and versioning conventions when preparing a release. Do not invent a versioning system or change release numbers for ordinary edits unless required.
- Keep generated files and private configuration out of version control according to the project's existing rules.

## Communication and Completion

- Interpret each request in the context of the current project, not a previous project's domain or workflow.
- Distinguish completed work from recommendations, unverified assumptions, and remaining limitations.
- Describe the changed areas and the verification actually performed, without claiming the site was launched or deployed when it was not.
- Flag meaningful risks, compatibility changes, and decisions needing authorization.
- Prefer specific, truthful completion notes over lengthy generic explanations.

## Governing Principle

**Make intentional, minimal, compatible improvements to the website that exists; never assume permission to redesign its architecture, overwrite data, execute live services, or publish changes.**

##Applciation Output Source

Put the finished project inside the root folder in a new folder called ch-source

Put a .cmd file inside this folder for launching the website in a local port


### Launcher (.cmd) Requirements

Every launcher `.cmd` (e.g. `start.cmd`) must follow these defaults:

- `cd /d "%~dp0"` first, check that the required runtime is installed (print an install hint and `pause` if it is missing), and default the port through an overridable variable (`if "%PORT%"=="" set PORT=<port>`).
- Print the local URL(s) the site is served on.
- **Built-in restart:** the launcher must keep the window open and accept typed commands while the server runs, without closing the window or retyping anything:
  - `restart` (alias `rs`): stop the server process and start it again
  - `stop`: stop the server but keep the launcher open; `start`: start it again
  - `quit` (aliases `exit`, `q`) or Ctrl+C: stop the server and exit
  - `help`: list the commands; unknown input prints a hint instead of failing
- A plain `.cmd` cannot read input while a foreground server runs, so implement this as a small supervisor script in the project's own runtime (for Node: `tools/run-server.mjs`, which uses `child_process.spawn` and `readline`), and have the `.cmd` call it. The supervisor runs the real server as a child process with inherited output, waits for it to exit before restarting (force-killing it after a short timeout), reports unexpected crashes and waits for `restart` rather than looping, and makes quitting idempotent.
- Do not add third-party dependencies (such as nodemon) just for restarts unless the project already uses them.
- End the `.cmd` with `pause` so errors stay visible.
