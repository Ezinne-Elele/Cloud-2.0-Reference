# Cloud-2.0-Reference-

Clickable demo of the MTN Cloud customer portal (Console 2, a Morpheus stand-in) and the staff back office. No backend: every page reads and writes one `localStorage` state, so the customer and staff sides see the same data.

Run it by opening a page in a browser, or serve the folder (`python3 -m http.server 8000`) and open `http://localhost:8000/`.

## Entry points

| For | Open | Notes |
|---|---|---|
| Customers | `index.html` | Sign in as a **account owner** (email, password, second step) or an **team member** (Tenant ID or alias, user name, password). The sign-in page also creates a tenant. |
| Staff | `staff-signin.html` | MTN work account (Microsoft Entra, simulated), then a second step. After sign-in you land on `staff-home.html`, which shows only the apps your roles allow. `staff.html` just redirects to it. |

**Sample profiles.** Both sign-in pages have a small **Sample profiles** dropdown (shown while the demo shortcuts are on). On the customer page it fills the form with an account owner or team member. On the staff page, pick a person and press **Sign in**; it skips the second step. Every sample password is `Demo-Pass-2026`.

## Customer pages

- `console.html`: the customer portal (home, onboarding, billing and cost, messages, notices, support, Identity Center).
- `morpheus.html`: the cloud console stand-in (instances, usage).
- `mtn-cloud-pricing-calculator.html`: the public pricing calculator.
- `404.html`: not-found page.

## Staff apps

Each app opens from `staff-home.html`, and the app switcher in the top bar moves between the ones you can use. What a person sees depends on their roles (see Staff access).

| App | Page | What it is for |
|---|---|---|
| Customers | `customers.html` | Every customer tenant: budget, billing, people, tickets and setup steps |
| Verification | `verification.html` | Review and decide business signups, and the risk rules behind the score |
| Billing | `billing.html` | Invoicing applications, budget requests, invoices, credits and month-end billing |
| Support desk | `desk.html` | Tickets, queues, SLA clocks, incidents, rules and policy |
| Insights | `insights.html` | Marketing and product analytics, read only, no customer details |
| Communications | `comms.html` | Notices to customers: maintenance, incidents, security, billing and breach |
| Onboarding | `onboarding.html` | Guided onboarding for businesses: intake, design, order form, delivery, handover |
| Platform operations | `platform.html` | Event stream, failed deliveries and the health of the connected systems |
| Staff access | `staff-access.html` | People, access packages, group mappings, directory sync, sign-in policy and the access log |

A tenth tile, the cloud console for the master tenant, is listed on the staff home but is not part of this demo.

## Docs and tests

- `CHANGES.md` records the changes after the architecture review and the AWS-style sign-in.
- `DESIGN.md` is the design direction (the prepaid scratch-card concept) and the QA record.
- `HANDOFF.md` is the working state for the next session.
- Tests: `cd tests && npm install && npm test` (unit, jsdom) and `node walk.js` (browser, needs Google Chrome).
