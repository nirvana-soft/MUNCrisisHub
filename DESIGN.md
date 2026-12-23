# DESIGN.md — Universal Website Design Directives

## Purpose and Creative Direction

This document defines reusable design standards for websites and web applications. It is intentionally **style-neutral**: it does not require a particular color palette, font, aesthetic, layout, or brand. Every website should develop a design direction that fits its audience, purpose, content, and established identity.

- Prioritize clarity, usability, credibility, and visual consistency over novelty alone.
- Preserve an existing design language unless a redesign is requested.
- For a new design, use a coherent visual concept rather than unrelated styling choices.
- Let the website's actual content, audience, and usage environment determine the appropriate level of density, expressiveness, and motion.

## Design System and Tokens

- Use a consistent system for colors, typography, spacing, borders, radii, elevation, and interaction states.
- Prefer shared design tokens or variables to repeated, unrelated hard-coded styling values.
- Reuse existing component patterns; avoid giving individual pages their own incompatible visual systems.
- Make exceptions intentional, limited, and documented when they serve a distinct purpose.
- Support additional themes or brand variants when required by the product; do not assume that every site needs light and dark mode.
- Keep token names meaningful and maintainable, independent of a particular project's brand or color values.

## Visual Hierarchy

- Make the primary purpose and most important action of each page easy to recognize.
- Establish clear distinctions among page titles, sections, body text, supporting information, and controls.
- Use contrast, scale, weight, alignment, and spacing to communicate priority.
- Avoid visual noise, unnecessary emphasis, competing calls to action, and dense decoration that obscures content.
- Keep related items close and unrelated groups sufficiently separated.

## Color and Meaning

- Choose colors that support the brand and provide adequate contrast for their roles.
- Use semantic colors consistently for success, warning, error, information, selection, and other meaningful states.
- Never rely on color alone to communicate status or instructions; provide text, icons, or another discernible cue.
- Avoid using functional status colors as arbitrary decoration when that would blur their meaning.
- Ensure state and theme variations retain readable text, borders, controls, and focus indicators.

## Typography and Content Readability

- Establish a clear, limited, and consistent typography scale suitable for the site's content.
- Choose typefaces for readability, language coverage, performance, and brand suitability; no specific font family is mandatory.
- Use comfortable line lengths, line heights, and body-text sizes across devices.
- Keep labels, headings, and navigation terminology consistent.
- Align numeric information when comparison matters, including through tabular numerals where appropriate.
- Accommodate text wrapping, longer translations, variable content lengths, and different writing systems.

## Layout and Responsiveness

- Design for the actual range of devices and viewport sizes rather than one fixed screen.
- Use fluid layouts, flexible containers, and content-driven breakpoints where practical.
- Prevent unintended horizontal overflow, clipped controls, overlapping content, and unusable mobile layouts.
- Prioritize important content and actions on smaller screens rather than merely shrinking desktop layouts.
- Adapt navigation, tables, forms, dashboards, and complex views in ways that preserve their functionality.
- Consider touch, mouse, keyboard, and other relevant input modes without assuming a single device category.

## Components and Interaction States

- Maintain consistent patterns for buttons, links, fields, menus, tabs, cards, tables, alerts, and dialogs wherever used.
- Differentiate primary, secondary, and destructive actions through consistent hierarchy and labeling.
- Provide identifiable hover, focus, active, selected, loading, disabled, success, and error states when relevant.
- Make click and touch targets practical, and keep interactive affordances recognizable.
- Use clear labels and feedback; do not make users guess what a control does or whether an action succeeded.
- Keep confirmation proportional to risk, especially for destructive or irreversible actions.

## Navigation and Information Architecture

- Use predictable menus, page structure, and link behavior across the site.
- Make the user's current location and available next actions clear.
- Organize navigation around user goals and content relationships, not implementation details.
- Avoid unnecessary navigation depth, duplicate pathways, and inconsistent page naming.
- Preserve relevant context when users move between related sections or workflows.

## Forms, Tables, and Data-Dense Interfaces

- Group related form fields, use clear labels, and provide useful validation feedback close to the affected input.
- Make required information, permissible formats, and error recovery understandable.
- Keep tables and data views scannable through alignment, hierarchy, spacing, and responsive alternatives.
- Make sorting, filtering, pagination, selection, and bulk actions understandable when present.
- Handle empty, partial, loading, and failed data states as intentionally as populated states.
- Preserve data meaning when a complex desktop view is adapted for smaller screens.

## Accessibility and Inclusive Design

- Design toward recognized web accessibility practices, including sufficient contrast, semantic structure, and keyboard access.
- Ensure visible focus states and logical interaction order.
- Give forms, images, icons, and interactive elements appropriate accessible names or alternatives.
- Avoid information conveyed only by color, position, sound, or animation.
- Respect reduced-motion preferences and avoid unnecessary flashing or disruptive movement.
- Support zoom, text scaling, and assistive technologies without losing essential functionality.
- Account for localization, right-to-left layouts when applicable, and differing cultural or language conventions.

## Depth, Imagery, and Motion

- Use borders, surfaces, whitespace, shadows, or elevation consistently with the chosen design direction.
- Reserve stronger emphasis for elements that materially benefit from it, such as active dialogs or important actions.
- Use imagery and illustration to reinforce content and identity, not merely to fill space.
- Keep animations purposeful, brief, and compatible with reduced-motion settings.
- Avoid visual effects that impair performance, responsiveness, or comprehension.

## Conditional Surfaces

- Apply the same design principles to authentication screens, administration areas, public pages, and embedded views if the project includes them.
- When export, printing, PDF, kiosk, or large-screen views exist, adapt their layout to the intended medium while keeping visual meaning consistent.
- Treat marketing pages, dashboards, content-heavy pages, and transaction flows according to their distinct user needs without fragmenting the product's identity.

## Design Integrity

- Do not introduce a different palette, font system, component style, or spacing scale merely because a new page is being built.
- Do not hard-code brand-specific visual decisions into a universal guideline.
- Do not copy another project's identity or domain-specific interface patterns unless explicitly requested.
- Do not prioritize visual polish over accessibility, correctness, or real-world usability.
- Evaluate design changes for consistency with the existing site, rather than judging isolated screens alone.

## Governing Principle

**The right design system is the one that makes this particular website coherent, usable, accessible, and recognizable—not one predetermined aesthetic reused everywhere.**
