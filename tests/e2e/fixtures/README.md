# Presence browser review fixtures

Run from the repository root:

```sh
./node_modules/.bin/playwright test --config tests/e2e/presence-review.config.ts
```

The dedicated configuration starts a loopback-only synthetic session endpoint on
3193 and a temporary Next source copy on 3192. It does not modify production
configuration or add a fixture route to the app. The exact synthetic session
header is not a real browser cookie. Presence API and media responses are
intercepted per test, and submitted commands are recorded locally.

The suite is skipped by the standard Playwright configuration unless the dedicated
`presenceFixture` metadata flag is present. Screenshots go to
`/tmp/presence-creative-qa`; `*-viewport.png` captures the actual sticky-header view.
Full-page captures made after scrolling can render sticky elements at the current
document scroll offset, so use viewport captures to review header positioning.

Coverage includes the rendered SSR gate's authenticated view, copy/media previews,
feedback payload and CSRF wiring, pending/channel/status filters, proposed-date and
asset reviews, reply previews, mobile English UI, system/light/dark appearance,
overflow and sticky offsets. The media fixtures include a valid one-second MP4,
an original SVG, a private-preview URL and a legacy Drive embed. These checks do
not prove a real worker run, real Drive permissions or a deployed command's domain
effects; live checks must cover those separately.
