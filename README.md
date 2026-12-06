# Cloud-2.0-Reference-

Clickable demo of the MTN Cloud customer portal (Console 2, a Morpheus stand-in) and the staff back office. No backend: every page reads and writes one `localStorage` state.

- Open `index.html` to start. Sign in as a root user (email, password, second step) or as an IAM user (Tenant ID, user name, password). Sample sign-ins are in the Demo menu.
- `CHANGES.md` records the changes after the architecture review and the AWS-style sign-in.
- `DESIGN.md` is the design direction.
- Tests: `cd tests && npm install && npm test` (unit, jsdom) and `node walk.js` (browser, needs Google Chrome).
