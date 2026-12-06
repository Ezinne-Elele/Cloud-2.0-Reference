# Design direction (2026-12-06)

Skill used: `awwwards`, scaled for a product UI (no loader, WebGL or page transitions). Second pass on 2026-12-06 followed the full workflow: three concepts, a concept card, the skill's `shoot.mjs` and `audit.mjs`, axe-core on signed-in screens, and a self-score.

**Stack:** the existing plain HTML, CSS and JS. No framework was added.

## Concepts considered (awwwards method, 2026-12-06)

| | Idea | Anchor | Signature | O / F / Fe / P |
|---|---|---|---|---|
| A. Identity | The 12-digit Tenant ID is the spine: every screen is addressed by it, set in groups of four | the Tenant ID model we just built | digits fill in as you type | 3 / 5 / 5 / 4 (AWS does the same) |
| B. Place | Lagos danfo: yellow body, black stripe, route boards for each sign-in path | danfo livery matches MTN yellow and ink | the stripe slides between routes | 4 / 3 / 3 / 3 |
| C. Material | The portal is a prepaid card. Access is revealed one panel at a time, in groups of four | the MTN scratch card people have all used | foil scratches away to reveal the next step | 4 / 5 / 4 / 2 |

**Picked C**, and borrowed A's four-digit grouping as its type rule. Swap test: a bank or an airline portal does not have a scratch card in its users' pockets; MTN's prepaid card is the one object every customer already knows how to read. It also does a real job: a first-time password and recovery codes are hidden until the person chooses to reveal them, so a screen over the shoulder reads nothing.

## Concept card

| | |
|---|---|
| Idea | The portal is a prepaid card: matte paper, one yellow foil panel for the thing you are doing now, and codes that appear in groups of four. |
| Metaphor | The MTN scratch card: foil over a printed number. |
| Signature | On the sign-in page the card on the right is the Tenant ID. Type an ID and the digits print in; pass a step and the foil scratches off to reveal the next. Recovery codes and first-time passwords sit under foil until you reveal them. |
| Emotion | Familiar and a little bit tactile. "I know how this works." |
| Motion verb | Scratch away: a diagonal clip-path wipe, 320 ms, one ease. Hover on a primary target fills with foil from the left; it is never only a color swap. |
| Idle | A slow sheen drifts across the foil (one CSS animation, 9 s, off under reduced motion). |
| Screenshot | Sign-in page: the form on the left, the dark card on the right with a 12-digit ID in giant mono and a foil strip over the unrevealed part. |

## System

- **Palette** (unchanged, named by role): ground `#F6F7F9`, surface `#FFFFFF`, ink `#0B0F19`, muted `#4A5468`, line `#E3E6EC`, accent `#FFCB05`.
- **Type:** Figtree for text, IBM Plex Mono for IDs, codes and user names. Both are now actually loaded on every page (before, the pages named Figtree but loaded Plex Sans, so most people saw a system font). Sentence case everywhere, weights 600 and 700 instead of 800 except big numbers.
- **Spacing scale:** `--s1..--s8` = 4, 8, 16, 24, 32, 48, 64, 96 px. Inside a group use s2 to s3, between groups s4, between sections s5 to s6.
- **Shape:** radius 8 (small), 10 (controls), 16 (cards). One shadow token.
- **Layout:** page max width 1120, main padding 48, sidebar 264.
- **States:** hover, active and focus-visible on every button, input and option card. Visible 2px focus ring, 4px yellow halo on inputs, skip link on the sign-in page. Reduced motion turns all transitions off.

## Where it lives

`assets/mtn.css` ends with a "Refinement layer" that overrides the older rules, so every page picks it up. The sign-in page has its own layout block in `index.html`.

## What the concept changed (second pass)

- **Tenant ID card** (`.idcard`, `MTN.idCard()` in `core.js`): the sign-in page poster, the portal home and the Identity Center overview all show the same object. On sign-in the digits print as you type an ID, and foil scratches off to reveal the tenant after the password step.
- **Secrets under foil**: recovery codes (sign-up and Identity Center) and first-time passwords stay covered until you press Reveal.
- **One hover verb**: every primary and secondary target, link, nav item, tab and the brand mark fills from the left. Dark, danger and ghost buttons sweep their own color. No target answers with a color swap alone.
- **Idle**: the foil sheen drifts (9 s, one CSS animation). It is off under reduced motion, where the cover is simply static.
- **Phone**: the side navigation is a Menu button with a full-screen list (Escape closes and returns focus). Top bar words drop below 640 px but keep accessible names.
- **404**: `404.html` is a card with every group still under foil.
- **Fonts are self-hosted** in `assets/fonts` (about 50 KB), so no third-party request and the pages look the same offline.
- **Balance card** (`MTN.balCard`): budget on Billing overview, Budget tab and Home shows what is left to deploy in big mono, with a bar where spent is white and what is left is foil.
- **Reply times card** on Support overview and **progress card** (`MTN.stripCard`) on onboarding: seven segments, done in white, now in yellow, steps ahead hatched like unscratched foil.
- **Staff apps (third pass, 2026-12-06)**: the same card on the staff sign-in (a "Staff session" card), staff home ("Your access" card with session length), the desk overview (first reply on time as a gauge card with a 2x2 stat grid beside it) and the customers overview (spent this month as a gauge card). `MTN.gaugeCard()` in `core.js` is the shared object. Other staff pages keep the calm ledger look on purpose: they are dense tables people work in all day.
- **Hover gaps closed**: card and table links, the chat button, the top-bar search and app switcher now fill from the left too. Link targets are at least 24 px tall.

## QA record (2026-12-06)

- Sign-in page, `shoot.mjs`: 0 axe violations, `noHoverChange` and `colorOnly` empty, idle motion true, reduced motion `moving: false` and `hiddenText: 0`, no small targets, mobile LCP 1.4 s and CLS 0 on the throttled phone, keyboard stops all visible, skip link first.
- axe-core on 16 signed-in views (customer and staff, desktop and 390 px): 0 violations after fixes (label mismatches, heading order, empty table headers, crumb and tile contrast, unlabeled landmark, unnamed icon button).
- Phone overflow: 0 of 19 pages scroll sideways.
- `audit.mjs`: `index.html` has 0 FAILs. Remaining FAILs: `verification.html` (no `<h1>` in raw HTML, it is built by script), `morpheus.html` (2), the pricing calculator (4), and two `${...}` links the audit reads out of script text. WARNs left on purpose: canonical, OG image, robots, sitemap, JSON-LD (this is a private demo with no public URL).

## Self-score (no separate critic: your rule forbids subagents)

Scored from the screenshots and reports only, starting at 6. Not the skill's required outside score. Below the skill's bar of 8.

| Area | Score | Evidence |
|---|---|---|
| Design (40%) | 7 | Card carried across sign-in, home, Identity, billing, support, onboarding and 404 (`pg/g-billing-bud`, `pg/f-support`, `pg/f-onboarding`, `si/4`, `nf/d-01-hero`). Staff apps, costs charts, messages and notices are still card and table layouts; the left sign-in column is a plain form. |
| Usability (30%) | 8 | `shoot.mjs` run signed in on billing, support, onboarding, identity and home: 0 axe, `noHoverChange` and `colorOnly` empty, keyboard clean, skip link first, no small targets, throttled mobile LCP 1.6 to 1.7 s and CLS 0.01 (gzip hosting). Staff pages (home, desk, customers, verification) were also run signed in: 0 axe, `noHoverChange` and `colorOnly` empty after fixes, keyboard clean, mobile LCP 1.0 to 1.4 s, CLS at most 0.012. Remaining: `Tobi Adeyemi` link 11x42 on customers, `At risk queue` and `Team board` 21 px tall on desk (before the last padding fix; not re-run). |
| Creativity (20%) | 7 | One idea tied to the MTN scratch card, with a live signature, on four surfaces. Not a new interaction. |
| Content (10%) | 6 | Plain and accurate; the 404 has some voice. Demo data, no case studies. |
| **Weighted** | **7.2** | |
| Developer | Semantics 6, Animations 7, Accessibility 8, WPO 8, Responsive 8, Markup 6 | Audit FAILs above; no page-to-page transition; OG tags only on sign-in. |

Would raise it most: staff apps in the card language (or a written decision to keep them plain), costs charts and messages, the remaining audit FAILs, and an OG image once there is a public URL. WPO note: the throttled LCP was 3.6 s on the skill's uncompressed static server and 1.7 s with gzip; the pages are about 160 KB of JS and CSS gzipped (about 700 KB raw), so host with compression on.

## Later passes (2026-12-06, after the self-score above)

- **Sample profiles**: a small dropdown under the sign-in forms (customer and staff) lists every demo profile. It fills the demo password (`Demo-Pass-2026`) and `MTN.A.demoRestore` repairs a stale password or lock in saved state. Demo only.
- **Password lockout removed** on purpose for the demo. A real build must keep throttling or lockout. The second-step code lockouts remain.
- **Gauge cards on more screens**: Costs (selected month beside the stats), verification home, billing invoices, onboarding funnel and overview, desk SLA clocks and Reports. The stretch rule is scoped with `:has(+ .idcard)` so stat tiles only stretch beside a card.
- **Messages drawer** uses the card language: hover fill, yellow edge on unread, codes as dark mono chips.
- **Staff table sweep**: no wrapped IDs or dates (`nowrap` on mono, small and header cells), tighter cell padding, wider list pane in two-pane views, Audiences shows two contacts plus a count, SLA clocks is a real table.
- **OG image**: `assets/og.png` from `og.html`. Tags use relative paths: switch to absolute URLs and add a canonical link when a public URL exists.
- **Re-checked (tab level)**: axe on every nav view and tab of the nine staff apps and the customer console at 1280 and 390 px, 0 violations after fixes (desk rules contrast, Sync log and customer Billing scroll regions are now keyboard reachable). No sideways page scroll at 390 px. Hover pixel check on 98 targets in changed views: only current-page nav links did not change, as designed.
