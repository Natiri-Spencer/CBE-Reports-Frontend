# Automated tests

Run component tests and complete browser workflows from this repository:

```powershell
npm ci
npm run test:ci
npx playwright install --no-shell chromium
npm run test:e2e
```

Keep the backend checkout beside this repository as `student_reports_backend`, with its `.venv` and development requirements installed. `E2E_PYTHON` can select another interpreter using an absolute path. Both repositories must include the accompanying test-fixture changes before publishing the frontend browser CI job.

Playwright launches a fresh synthetic FastAPI database on port 8767, builds the production frontend against it, and serves the build on port 4173. It refuses to reuse another server on those ports. Both servers are managed by Playwright and stop after the run. No production accounts, keys or databases are used. The configuration follows [Playwright's web-server support](https://playwright.dev/docs/test-webserver).

The suite runs the same workflows in desktop Chromium and Chromium with a Pixel 7 mobile viewport. On Windows, an installed system Chrome is selected when available, using a fresh isolated profile; Linux CI uses the downloaded Chromium. Set `E2E_BROWSER_CHANNEL` to override the channel. The downloaded Windows Chromium on this machine failed its assembly activation, so local validation uses the working installed Chrome. This is browser mobile emulation, not a native Android-device test.

| Coverage | Test location |
| --- | --- |
| Login credentials, success by role, failure/retry, duplicate submit, invalid token response | `src/components/Login.test.jsx` |
| Protected deep links and cross-role redirects | `src/App.test.jsx` |
| Registration-only Grade 7–9 pages and grade-scoped learner creation | `src/components/StudentRegistration.test.jsx`, `src/components/GradeLearners.test.jsx` |
| Read-only teacher subject marks, grade/year/term filters, pagination, zero/missing scores, retries and stale responses | `src/components/Academics.test.jsx` |
| Teacher/admin links and logout failure/retry | `src/components/Navbar.test.jsx` |
| Blank vs zero, out-of-range scores, invalid year, pending saves and incomplete API results | `src/components/MarksForm.test.jsx` |
| Learner lookup loading/empty/retry and stale search results | `src/components/LearnerPicker.test.jsx` |
| Saved marks loading/empty/failure/retry and report context | `src/components/TeacherDashboard.test.jsx` |
| Charge saves, duplicate prevention, payment category/date/reference, failure/retry, empty reports and missing vs zero results | `src/components/AdminDashboard.test.jsx` |
| Administrator overview loading/failure/recovery | `src/components/AdminHome.test.jsx` |
| Timed renewal and failed-renewal expiry | `src/components/AuthWrapper.test.jsx` |
| Rotation/logout, request schemas and idempotency preservation | `src/security.test.jsx`, `src/contractClient.test.js` |
| Actual login, mobile navigation, learner creation, zero marks, editing, reload, PDF download and logout | Teacher Playwright workflow |
| Actual charge creation/edit, category payment and ledger history, all report downloads and navigation | Administrator Playwright workflow |
| Invalid login, unauthenticated deep links, and expiry after real server-side revocation | Remaining Playwright workflows |

Component tests mock API responses and use no real backend. Browser workflows use the real API and SQLite migrations. The extra HTTP/React integration suite remains available through `npm run test:integration`; start a fresh backend `tests/serve_browser_fixture.py` process for that separate command.

Failures retain a screenshot and trace under ignored `test-results` plus the HTML `playwright-report`. Run `npx playwright show-report` to inspect a run. CI uploads failure evidence for seven days. Browser tests use one worker, no automatic retries and distinct learner names for each project so shared fixture data cannot hide duplicate writes.

Blank marks are never converted to zero. An incomplete save response leaves all input intact and asks the teacher to reload saved marks before retrying. A missing report result is shown as unavailable, while a genuine zero is displayed and graded. Equal totals use competition ranks: `1, 1, 3`.

Latest local verification: 107 component tests passed across 16 files. Fourteen browser cases passed in the full desktop/mobile run. After correcting the subject-dropdown selector, both remaining teacher-to-administrator Academics cases passed with `npm run test:e2e -- --last-failed`. Together these verify all sixteen browser cases. The production build and matching backend/frontend API-contract check passed. Mobile coverage uses browser emulation, not a native Android device. GitHub CI status must be checked separately from these local results.
