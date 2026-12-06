# Changes after the architecture review (2026-11-13)

This file records what changed in the demo after the review in the doc "MTN Cloud portal: architecture and flow review" (https://claude.ai/artifact/Sz4KqyZQuzZHcditiH2NUK). Each row names a finding from that review.

**Results:**

- **Tests:** 52 of 52 pass on the new code (`cd tests && npm test`). Against a copy of the code from before the fixes, 0 of 52 pass, so every test catches its defect.
- **Browser walk-through:** 50 of 50 steps pass in Google Chrome (`node tests/walk.js`), with no console errors on any page. Every main page was also checked at phone width (390 px) for sideways scrolling. Screenshots are in `tests/shots/`. Results are in `tests/results.json` and `tests/walk-results.json`.
- **Saved data:** a browser that already holds `mtn-portal-demo-v7` data upgrades in place. A versioned migration runs once and is safe to run twice. The `MIGRATION` test loads a state captured from the old code (`tests/fixtures/v7-before-fixes.json`).

## The model in one paragraph

**Level 1 is access packages.** A package (Support desk team, Finance, Auditor and so on) opens apps and carries no rights inside them.

**Level 2 is roles inside each app.** A person gets an app role in one of three ways:

- from a **group mapping**: a directory group gives roles inside apps, locked on the app's Access page;
- from the **app's own admin**: a direct grant, starred and reviewed;
- from **temporary access**.

One function, `Staff.access(u)`, works out everything a person holds and where each piece comes from. The screens, separation of duties, the access review, the last-admin rule, app guards and the desk and onboarding pools all use it. Every staff access change runs through `tryChange()`. It refuses any change that would break a separation-of-duties rule for anyone, leave no staff access admin, or take away your own admin right.

## Findings

Status is one of: **Fixed**, **Partly fixed**, **Design only**, **Not done**. "Test" is the ID in `tests/run.js`.

| Finding | Status | What changed | Files | Test |
| --- | --- | --- | --- | --- |
| A-01 Sync undid disables | Fixed | A suspension is a separate flag (`suspended`) that sync never clears. Being in the directory (`inDir`) and being suspended are tracked apart. | staff.js | A-01 |
| A-02 Separation of duties bypassable | Fixed | Every change is checked on everyone's effective rights through `tryChange()`. That covers packages, app access, group mappings, exceptions, app roles and temporary access. | staff.js | A-02 |
| A-03 Temporary access could lend admin roles | Fixed | People request a role inside an app. Admin roles (`staff.admin`, `access.*`) can never be requested. Roles that decide money, risk or access need two different approvers. Nobody decides their own request. The end of a grant is logged. | staff.js, staff-home.html, staff-access.html | A-03, A-03b |
| A-04 One person could approve a whole notice | Fixed | One person decides at most one step of a notice. Group members must be active and hold the Approver role. People who wrote or edited the notice cannot approve it (checked by email). Only a staff access admin changes the Legal, DPO and Head groups. | comms.js, commsstaff.js | A-04 |
| A-05 Movers and leavers kept access | Fixed | A mover loses all access given by hand and asks again. A leaver loses everything. A rejoiner starts with only what their groups give. Each step is logged with before and after. | staff.js | A-05 |
| A-06 Central roles named after desk levels | Fixed | The 11 roles (l1, l2, l3, lead, duty, supportadmin, onbarch, onbeng, onbmgr, commsauth, commsappr, commsmgr) were removed. Directory groups now map to app roles (`groupMap`), editable in Staff access and shown on each app's Access page. | staff.js, staff-access.html, appaccess.js | A-06, MIGRATION |
| A-07 Auditor could not see access changes | Fixed | Auditors get the Access log, the customer audit and events, a read-only Users page, the review, and Security controls. | staff-access.html | A-07 |
| A-08 `audit.view` meant read everything | Fixed | `audit.read` is held only by auditors, staff access admins and the Demo administrator. Each app has a Viewer role for read-only work: `verify.view`, `finance.view`, `onboarding.view`, `comms.view`. | staff.js, bo.js, commsstaff.js, onbstaff.js, appaccess.js | A-08 |
| A-09 Checks only in the screen | Partly fixed | Rights are checked inside the domain functions: core (`review`, `decideInvoicing`, `decideBudget`, `setBudget`, `runMonthEnd`, `payInvoice`), bofeat (notes, account manager, release, withdraw, credits, exports), the support engine (gated by desk right) and the Communications engine. The default actors "Kemi Shittu" and "Ngozi Adebayo" are gone. Still partly: the desk and Communications timelines show the display name passed from the screen; the audit record itself takes the actor id from the session. | core.js, bofeat.js, support.js, comms.js, onboarding.js, bo.js | A-09 |
| A-10 Unbounded credits | Fixed | Credits on one invoice can never add up to more than the invoice. Above ₦500,000 a second, different finance approver must agree. | bofeat.js, bo.js | A-10, A-10b |
| A-11 Hidden admins, last admin | Fixed | Admins are counted from effective rights. An admin role given inside Staff access shows in grants and the review. Sync keeps the last staff access admin and raises an alert. | staff.js | A-11 |
| A-12 Audit integrity | Partly fixed | There is one structured audit store with id, time, realm, actor id (from the session), action, target, before, after, app, tenant and reason. There are no line caps: older entries move to an archive, and the move is logged. Refused sign-ins and locks are logged. Access changes raise events. Tamper evidence and an external store are design only. | core.js, staff.js, comms.js, support.js, onboarding.js | A-12 |
| A-13 Demo shortcuts for everyone | Fixed | One demo flag (`state.demo`). When on, everyone sees the shortcuts, labelled Demo. When off, only the Demo administrator does. Turn it back on with `?demo=on`. It covers the sign-in buttons, Switch person, the demo menu, desk and Communications clocks, the onboarding stage jump, the outage simulators, the open-invitation shortcut and the early month-end. | core.js, staff.js, staff-signin.html, index.html, desk.html, commsstaff.js, onbstaff.js, bo.js, accounts.js | A-13 |
| A-14 Standing master-tenant access | Design only | The package text now says the master tenant only, with customer tenants through a ticket grant. Enforcing this needs the Morpheus API. | staff.js | A-14 |
| A-15 Central rights bypassed the app ceiling | Fixed | Packages carry only `audit.read`, and the API strips anything else. Rights come only from app roles for apps the person holds. | staff.js | A-15 |
| A-16 Access review incomplete | Fixed | The review has one line per grant: packages, exception apps, roles inside apps and temporary access. The owner reviews (a staff admin for packages and apps, the app admin for app roles). Nobody reviews their own access. Removal takes the grant only. Group grants are "raised with the directory owner". Due date, overdue flag and a CSV of evidence. | staff.js, staff-access.html | A-16 |
| A-17 Weak second step | Fixed | Wrong codes count across restarts. After 5, sign-in locks for 15 minutes and the lock is logged. The second step can no longer be switched off; the screen says Entra sets it. Idle time counts key presses as well as clicks. | staff.js, staff-access.html | A-17 |
| A-18 App admins self-granting | Fixed | Nobody changes their own app roles. Admin roles inside an app are given only by a staff access admin. Attributes are set only for active people who have the app. | staff.js, appaccess.js | A-18 |
| A-19 Identity by display name | Partly fixed | The desk pool and resolver groups are rebuilt from the directory, and `SUPPORT_BY_EMAIL` is gone. Kemi Shittu is no longer a seeded L3. Onboarding `staffOf` has no fallback names. The account manager list comes from the directory. Communications authorship uses email. Tickets still store the assignee's display name. | desk.html, support.js, onbstaff.js, bofeat.js, comms.js, staff.js | A-19 |
| A-20 Orphaned work | Fixed | On leave, move or suspension: tickets go back to the queue, approver-group places are removed, signup cases are released, and onboarding manager, architect, engineer and account manager are cleared. The release is logged. | staff.js | A-20 |
| A-21 Four-eyes avoidable | Fixed | Any budget of ₦10m or more needs two different people, whether from a request or a change by hand. Finance can approve up to the amount asked, never more. Verification's two-reviewer rule is enforced inside `review()`. | core.js, bo.js | A-21 |
| A-22 Non-atomic saves, roles re-created | Fixed | `setAccess` saves packages and exception apps together. A versioned migration (`schema 2`) replaces the one-off flags, and deleted defaults no longer come back. | staff.js, core.js | A-22, MIGRATION |
| A-23 Vocabulary | Partly fixed | Screens say "access package", "role inside an app", "given by hand *", "from a directory group" and "temporary". Staff access now has its own Access page. The design documents are updated. | staff-access.html, appaccess.js | (manual) |
| B-01 Invite takeover | Fixed | A password sign-up must confirm its email. An invitation stays "invited" until the email is confirmed and the person accepts. The console does not open until the Owner's email is confirmed. | core.js, accounts.js, index.html | B-01 |
| B-02 Provider takeover | Fixed | A provider reaches an existing account only if the person has linked that provider. The provider must report a verified email. Linking is in Identity Center, under Sign-in and security. Passkeys follow the same rule. | core.js, index.html, accounts.js | B-02 |
| B-03 Message privacy | Fixed | Messages carry a tenant and a category. Members see only billing messages of the tenant they are in, never codes. Old messages are tagged by the migration. | core.js | B-03 |
| B-04 Customer actions unchecked | Fixed | Rights are checked in `saveBilling`, `topUp`, `applyInvoicing`, `payInvoice`, `saveAlerts`, `testAlert` and `saveContacts`, in owner-only verification steps, and in Communications `setPref`. | core.js, comms.js | B-04 |
| B-05 Details changed after activation | Fixed | The type is locked once verified. After activation, the company and CAC number stay as verified. Re-verification updates documents only. | core.js | B-05 |
| B-06 One phone, many accounts | Partly fixed | One mobile number verifies one account. The individual starting budget is lowered to ₦100,000 (placeholder). A card fingerprint limit needs the payment gateway and is design only. | core.js, console.html | B-06 |
| B-07 Sign-in protection | Partly fixed | 5 wrong passwords lock sign-in for 15 minutes. There is a forgotten-password flow with an emailed code. The tenant second step and session length are labelled "Design only". Breached-password checks and enforcement by the identity provider are design only. | core.js, index.html, accounts.js | B-07 |
| B-08 Onboarding set the budget | Fixed | Mobilisation creates a budget request (source: onboarding) that Finance decides in Billing. | onboarding.js, core.js, bo.js | B-08 |
| B-09 Billing mail to Owner only | Fixed | Billing mail goes to the Owner and every billing contact. Budget alerts too. | core.js, bofeat.js | B-09 |
| B-10 Current month billed | Fixed | Month-end bills last month, the closed period. With the demo flag on, Finance can "close this month early", labelled Demo. Runs are previewed and confirmed. | core.js, bo.js | B-10 |
| B-11 Any budget figure | Fixed | Staff choose from the levels Morpheus accepts (`LEVELS`, placeholder). Going below current spend needs a confirmation tick. | core.js, bo.js | B-11 |
| B-12 Individuals applying for invoicing | Fixed | Invoicing is for verified businesses only. A decision needs an open application. | core.js | B-12 |
| B-13 One Owner, no transfer | Partly fixed | A tenant can have up to 2 Owners. An Owner can make an Owner and can step down. Recovery through support with identity proof is design only. | core.js, accounts.js | B-13 |
| B-14 Non-payment | Design only | Waiting for the business to set the timeline. | none | none |
| B-15 Marketing consent per tenant | Fixed | Consent is per person, recorded with time and wording. Marketing reaches only people who opted in. Contact lists need the people-management right. | comms.js | B-15 |
| B-16 Partial erasure | Fixed | Deleting a submission also removes its messages, audit lines and events, keeps the consent receipt, and records what was erased. | onboarding.js | B-16 |
| B-17 Tenant access not enforced | Design only | The ticket grant remains a record. A real build creates and removes a time-boxed Morpheus user on approval and expiry. | none | none |
| B-18 Invoice number collisions | Fixed | Invoice numbers come from one sequence. | core.js | B-18 |
| C-01 Communications policy unbounded | Fixed | Every value has limits. The breach clock (at most 72 h) and notice periods (never shorter than standard) are changed only by a member of the Legal group. | comms.js | C-01 |
| C-02 Anyone could change onboarding prices | Fixed | Only Finance (`finance.decide`) changes them, logged with before and after. | onboarding.js, onbstaff.js | C-02 |
| C-03 Two VAT rates | Fixed | Order forms use the platform rate `MTN.VAT`. The VAT field is read only. | onboarding.js, onbstaff.js | C-03 |
| C-04 Deliveries simulated | Partly fixed | Every event goes to each subscriber. One that is down or paused queues it in Failed deliveries. Replays carry an idempotency key. Automatic retries with backoff are design only. | core.js, bofeat.js, bo.js | C-04 |
| C-05 Unlogged export | Fixed | Exporting the customer list needs `tenants.export` (Customers lead). Every export asks why and is logged. | bofeat.js, bo.js, staff.js | C-05 |
| C-06 Suspension and manager list | Partly fixed | The manager list comes from the directory. Who may suspend for non-payment waits for the timeline decision. | bofeat.js, bo.js | C-06 |
| C-07 Thin risk score | Design only | Needs the KYB provider's signals and a versioned rules editor. | none | none |
| C-08 Bill-all and transfer reference | Fixed | Billing runs are previewed and confirmed. Recording a transfer needs the bank reference. | bo.js, core.js | C-08 |
| C-09 Desk checks, clock, incident link | Partly fixed | Desk actions are checked in the support engine. The demo clock and ServiceNow outage sit behind the demo flag. A major incident links to Communications; the incident notice is not created automatically. | support.js, desk.html | C-09 |
| C-10 Architect and engineer shared a right | Fixed | `onboarding.design` is for architects and managers. The design sign-off must come from someone other than the person who did the design work. The stage jump is behind the demo flag. | staff.js, onboarding.js, onbstaff.js | C-10 |
| C-11 Three demo clocks | Not done | Low value for the effort. The clocks remain separate (desk skew, Communications offset), both behind the demo flag. | none | none |
| C-12 Insights exports | Fixed | Logged with a reason. | bo.js, bofeat.js | C-12 |
| Part D: staff email as customer | Fixed | Customer sign-up refuses `@mtncloud.ng`. | core.js | D-1 |
| Part D: staff read all customer mail | Partly fixed | Staff pages still show every message in the demo Messages drawer, as a demo tool. A real build restricts email and SMS logs. | none | none |
| Found while testing: onboarding sample data | Fixed | The sample data booked a session one hour from "now". Out of hours that failed and the Onboarding staff page threw an error (old code too). It now books the first free hour. | onboarding.js | walk-through |
| Found while testing: Verification Approve did nothing | Fixed | An extra closing tag in the decision form put the Decline, Ask for more information and Approve buttons outside the form, so Approve never submitted and the buttons sat outside the card. Found by clicking through the demo guide walk-throughs. | bo.js | demo-guide walk-through |

## Placeholder values (the business decides)

| Value | Placeholder | Where |
| --- | --- | --- |
| Accounts per verified mobile number | 1 | `core.js` `LIMITS.phoneAccounts` |
| Wrong customer passwords before a lock | 5 | `core.js` `LIMITS.pwFails` |
| Customer sign-in lock | 15 minutes | `core.js` `LIMITS.pwLockMin` |
| Password reset code lifetime | 30 minutes | `core.js` `LIMITS.resetTtlMin` |
| Owners per tenant | 2 | `core.js` `LIMITS.ownerMax` |
| Budget that needs a second person | ₦10,000,000 | `core.js` `LIMITS.fourEyesBudget` (also the verification threshold) |
| Credit that needs a second finance approver | ₦500,000 | `core.js` `LIMITS.creditLimit` |
| Audit entries kept live before archiving | 5,000 | `core.js` `LIMITS.auditKeep` |
| Events kept live before archiving | 2,000 | `core.js` `LIMITS.eventsKeep` |
| Budget levels Morpheus accepts | ₦100k, 250k, 500k, 1m, 2m, 5m, 10m, 20m, 50m, 100m | `core.js` `LEVELS` |
| Starting budget, individual / business | ₦100,000 / ₦1,000,000 | `core.js` `BUDGETS` |
| Wrong staff codes before a lock | 5 | `staff.js` `STAFF_LIMITS.codeFails` |
| Staff sign-in lock | 15 minutes | `staff.js` `STAFF_LIMITS.lockMinutes` |
| Longest temporary access | 24 hours | `staff.js` `STAFF_LIMITS.tempMaxHours` |
| Access review due | 14 days | `staff.js` `STAFF_LIMITS.reviewDays` |
| Staff session / idle | 8 hours / 30 minutes (policy allows 1-12 h, 5-60 min) | `staff.js` `STAFF_LIMITS`, `savePolicy` |
| Rights that need two approvers when lent | finance.decide, verify.review, tenants.suspend, tenants.budget, platform.manage, comms.approve, support.admin, support.duty | `staff.js` `PRIVILEGED` |
| Separation-of-duties pairs | the five pairs from the review | `staff.js` `SOD` |
| Communications limits | quiet hours from 18-23 to 5-9, banner 60-400 characters, breach clock 1-72 h, late acknowledgement 1-168 h, head start 0-60 min, cadence 15-240 min | `comms.js` `BOUNDS` |
| Groups owned outside Communications | legal, dpo, head | `comms.js` `PROTECTED` |
| Consent wording | "I agree to receive product news…" | `comms.js` `CONSENT_WORDING` |

## Choices made where the review was silent

1. **Who edits group mappings.** A staff access admin, in Staff access, Directory and group mappings. App Access pages show their app's mappings read only. The review suggested "the app admin proposes, Staff access approves". The propose step is not built.
2. **Packages.** Support desk team, Onboarding team and Communications team each became one package. The onboarding manager and Communications manager get their Customers viewer role through the group mapping, not the package.
3. **Temporary access is for roles inside apps,** not for packages. Granting the role opens the app. Old pending requests for central roles were closed by the migration with a note asking people to ask again.
4. **An admin role inside an app** (for example Support admin) is given only by a staff access admin. That is the "second admin" the review asked for.
5. **A group grant can't be removed in the review.** It can be kept, or "raised with the directory owner". Suspending the person is a separate action.
6. **The last staff access admin is kept active** when they leave the directory, with an alert in the access log.
7. **Notes:** a case note needs `verify.review`; a tenant note needs `tenants.budget`. The account manager needs `tenants.budget`.
8. **Onboarding manager:** none is assigned until a manager qualifies the engagement; that manager takes it. There is no built-in default name.
9. **Exporting the customer list** is for the Customers lead only (new right `tenants.export`).
10. **Messages:** a person sees their own messages for the tenant they are in, plus messages with no tenant (invitations, confirmations). Shared billing copies are the Owner's copy only, so nothing shows twice.
11. **"Close this month early"** is kept for demonstrations behind the demo flag, so the month-end story still works when last month is already billed.
12. **Passkeys** need to be linked first (Identity Center), like any provider.
13. **The pre-existing onboarding seed error** was fixed, although it was not a review finding.

## Design only (needs a real build)

| Item | What a real build needs |
| --- | --- |
| Server-side enforcement | Every domain function behind an API. Rights come from signed token claims (app roles), deny by default. The browser code already has the check in the function, so the port moves one function at a time. |
| Staff second step and sessions | Entra Conditional Access with phishing-resistant MFA for admins, and Privileged Identity Management (PIM) for admin roles. |
| Provisioning | SCIM or Graph sync from Entra for joiners, movers and leavers. A staff suspension flag held in the access service. |
| Audit store | Append-only, hash-chained or WORM storage, shipped to a SIEM, with retention set by Legal. |
| Break-glass | Two cloud-only emergency accounts with an alert on every use. |
| Customer identity | Breached-password checks, MFA and session limits enforced by the identity provider. Verified-email claims from each provider. Owner recovery through support with identity proof. |
| Tenant access (A-14, B-17) | No standing master-tenant access to customer tenants. On approval of a ticket grant, a time-boxed Morpheus user or role is created; on expiry, it is removed. |
| Non-payment (B-14) | Retries and the C5 stages once the business sets the days. |
| Payment fraud (B-06) | A card fingerprint from the payment gateway, with limits per card and velocity rules. |
| Deliveries (C-04) | An outbox per subscriber with automatic retries, backoff and alerts. |
| Risk score (C-07) | Sanctions, adverse media and director checks from the KYB provider. A versioned, approved rules editor. |
| Machine identities | An owner, scope and rotation date for each credential: ServiceNow, KYC/KYB, email/SMS, payment, Morpheus API and the Graph app. Graph calendar access scoped to named mailboxes. |
| Email and SMS logs | Access restricted to named roles. Staff do not read customer mail. |

## Not verified

- Screen-reader and keyboard-only use beyond what the walk-through clicks. Contrast was not measured.
- Anything that needs MTN's real systems: Entra, Morpheus, the payment gateway, ServiceNow and Microsoft 365.


---

# Change 2: AWS-style sign-in, and a cleaner UI (2026-12-06)

## Sign-up and sign-in now follow the AWS model

A tenant owns its identities. This replaces the 2026-11 rule "one email is one person with memberships in several tenants".

| Who | Signs in with | Second step |
| --- | --- | --- |
| **Root user** (one per tenant) | Email and password | Compulsory: authenticator app or passkey, up to 8 devices, 8 one-time recovery codes. No SMS. |
| **IAM user** (any number) | Tenant ID (12 digits) or alias, user name, password | Optional per user. A tenant can require it for everyone. |

- **One email, one tenant.** A root email is unique across all tenants. Anyone who needs a second tenant uses another email.
- **Nobody is signed in half-way.** After a right password the sign-in moves through confirm email, change first-time password, set up or give the second step. Until the last step is done there is no session (`S.pending` holds the step).
- **Root sign-up:** email and password, six-digit email code, second step, recovery codes shown once, then the portal.
- **IAM users are created by an administrator** (`createUser`) with a first-time password that must be changed at the first sign-in. Administrators reset passwords and second steps (`resetUserPassword`, `resetUserMfa`). The root user resets by email, and never skips the second step.
- **Removed:** Google, GitHub, Microsoft and passkey as a login, provider linking, invitations, the tenant chooser and switcher, "start another tenant", Owners (up to 2), step down. The root user cannot be removed or demoted.
- **Kept:** company sign-in, per tenant. It needs a connected directory and reaches only the IAM user whose contact email matches. When a tenant requires it, password sign-in for IAM users is refused.
- **Sign-in errors never say which part was wrong** (Tenant ID, user name or password).
- **Sign-in address:** `index.html#iam=<alias or tenant id>` pre-fills the tenant. The root user can set an alias under Identity Center, Overview.
- **Design only:** recovery of a lost root second step with no recovery codes (the request is logged and support handles it), session length, and a real TOTP and WebAuthn (the demo uses a simulated code and passkey).

### How it is stored

- Each sign-in is a principal id: the root email, or `<tenant id>/<user name>`. `S.session`, `members[].email`, `mUsers` and audit actors hold it. `members[].contact` keeps an optional email for notices.
- `S.users[pid]` has `kind` (`root` or `iam`), `username`, `tenantId`, `pw`, `mustChange`, `mfa[]`, `recovery[]`.
- **Schema 3 migration** (`migrateIdentity`, same storage key): each tenant's owner becomes the root user (and must set up a second step at the next sign-in). Everyone else becomes an IAM user with their old email as contact and a user name from the email. Open invitations become users who must change their first password. A person in three tenants becomes three IAM users. Safe to run twice. The `E-12` test loads a state captured from the old code (`tests/fixtures/v7-email-model.json`).

### Tests

- **Customer side rewritten for the new model:** B-01, B-02, B-03, B-04, B-06, B-07, B-13, B-15.
- **New, Part E:** E-01 to E-12 (no session until every step is done, second step, recovery codes single use, one email per tenant, same user name in two tenants, first-time password, create and reset, tenant-wide second step, last second step, password rules, company sign-in, migration).
- **Result:** 64 of 64 pass (`cd tests && npm test`). Browser walk: 59 of 59 steps, no console errors, every page checked at 390 px (`node tests/walk.js`).

## UI refresh

See `DESIGN.md`. One spacing scale and type scale, Figtree and IBM Plex Mono now loaded on every page, sentence-case headings, hairline cards, consistent hover, press and focus states, a rebuilt sign-in page, and Identity Center screens for IAM users, second steps, password and the Tenant ID.

### Security fixes after the automated review (2026-12-06)

- **Migrated accounts no longer get a known password.** A root user or IAM user who had no password gets none (`pw` empty, refused at sign-in). Root users set one through the emailed reset code, IAM users through an administrator reset. Test E-12 checks this.
- **Secrets use the browser's secure random generator** (`crypto.getRandomValues`, rejection sampling). Authenticator keys are 160 bits, recovery codes about 74 bits (`xxxxx-xxxxx-xxxxx`), first-time passwords about 60 bits.
- **Left on purpose:** the sample accounts created by the demo seed still use the shared demo password, and the authenticator code is a simulated one. Both exist only so the demo can be walked through, and the password is shown only while the demo flag is on.

### Review of the staff and remaining customer pages (2026-12-06)

Looked at every staff app and the customer pages (home, messages, notices, support, onboarding, identity, billing, cloud console) at 1280 and 390 px.
- **Fixed:** every staff page scrolled sideways on a phone (top bar too wide), and so did the customer pages once signed in. The top bar now keeps icons and the avatar and drops the words below 640 px. The desk menu is a scrollable list on small screens instead of a broken horizontal strip. Card headers wrap their button under the text. Wide tables no longer push the page wider.
- **Fixed:** the breadcrumb read "Support1" because it included the unread count from the menu.
- **No change needed:** desktop layouts of the staff apps, support, onboarding and the cloud console already follow the spacing and type scale.

### Awwwards pass, part 2 (2026-12-06)

Billing, support and onboarding rebuilt in the card language: balance card (billing overview, budget tab, home), reply-times card (support), progress card (onboarding). Signed-in `shoot.mjs` reports found and fixed: throttled LCP (test server had no compression; 1.7 s with gzip), a 32 px layout shift when the breadcrumb arrived (now reserved, CLS 0.01), banner and breadcrumb links under 24 px. Self-score now 7.2. 64 of 64, 59 of 59, axe clean on 16 views, 0 of 19 pages overflow.

### Awwwards pass (2026-12-06, second UI pass)

Concept: the portal is a prepaid scratch card (see `DESIGN.md`). Self-score 6.9; the skill's bar is 8 in every area.
- **New:** Tenant ID card on sign-in (digits print as typed, foil scratches off after the password step), portal home and Identity Center overview; foil-covered recovery codes and first-time passwords with a Reveal button; `404.html`; phone Menu button (`assets/shell.js`); self-hosted fonts (`assets/fonts`); skip link on every app page; meta and Open Graph tags on sign-in.
- **Changed:** one hover verb across buttons, links, nav, tabs and the brand mark (left-to-right fill); sign-in headings go through one `H1` helper (one `<h1>` in the file); the Users table "Cloud console" cell is one line; home no longer shows the internal tenant id (`tnt-...`) and shows the 12-digit Tenant ID instead.
- **Fixed (found by the QA tools):** reduced motion left the foil flickering (1 ms infinite loop, now `animation: none`); desk top bar overflowed by 13 px with the new Menu button; billing budget scrolled sideways on phones (`.sr` text escaped the table scroll area and a `1fr` column could not shrink); axe findings: Messages, Account, Demo and Help button labels did not contain their visible text, heading order, empty table headers, low contrast on crumbs and disabled app tiles, an unlabeled landmark, an icon button with no name on phones.
- **Caught by me:** the first hover rule turned dark buttons white-on-white ("Open cloud console"); each button variant now sweeps its own color.
- **Not done:** audit FAILs on `verification.html`, `morpheus.html` and the pricing calculator (headings built by script); hover and keyboard reports for signed-in pages; page-to-page transitions; layouts of billing, support and onboarding.

