# campus-loan-web

## Frontend plan

The Campus Device Loan web app uses React, TypeScript and Vite.
I originally chose Vue 3 to learn it. I have worked with React before,
so using it gives me more time to build and test the booking process.

- Use the Auth0 React SDK (`@auth0/auth0-react`) for sign-in and sign-out.
- Let visitors browse models. Show stock only when the API returns
  `availableUnits` and `totalUnits`. A missing count is different from zero.
- Students reserve devices and join a waiting list. Staff record collections
  and returns. Each API checks the user's permissions.
- Use port 5173 locally. Publish the contents of `dist/` to the `$web`
  container in Azure StorageV2. Keep private credentials out of the browser.

## Run the web app

Use Node.js 22.12 or later in the Node 22 series and run `npm ci`.
Copy `.env.example` to `.env.local` only if you do not already have one.
Set the Auth0 SPA domain, public client ID and API audience. Use the domain
without a URL scheme. The roles claim defaults to the audience followed by
`/roles`. Set `VITE_AUTH0_ROLES_CLAIM` to override it. Browser settings are
public. Do not add a client secret, database key or internal service key.

Add `http://localhost:5173` to the Auth0 SPA's allowed callback URLs,
logout URLs and web origins. Use the same origin in the browser.

- Run `npm run dev` for local APIs on ports 7071–7073.
- For Azure Test, copy `azure-test.env.example` to `.env.azure.local`
  once and run `npm run dev:test`. The app uses the Auth0 settings in
  `.env.local` with the three Test API URLs. Restart Vite after editing them.
- Run `npm run verify` for type checks, lint, offline tests and build.
  Use `npm run build -- --mode azure` for a Test build.

## Manual checks for Task 5.1

1. Open the catalogue as a visitor. Search for Canon and filter by camera.
   The public devices response should omit both stock counts.
2. Sign in as a student. Check the student profile link and availability.
   A direct visit to `/#/staff` should return to the catalogue.
3. Sign out. Check that stock disappears. Repeat with a staff account and
   try `/#/student`. A user with neither role gets no privileged links.
4. In Network, check that GET /api/devices reaches Catalogue and returns 200.
   Signed-in requests include a bearer token. Do not copy tokens into evidence.

Hash routes work on static hosting without server-side rewrites. The profile
pages only demonstrate navigation permissions. Students can reserve available devices in the catalogue.
See My Loans and Staff Dashboard below. Students can join a waiting list for models with zero available units.

## Catalogue refresh checks for Task 5.2

Run `npm run dev:test`, open http://localhost:5173 and sign in. In the
browser Network panel, filter by `devices` and inspect GET responses only.
Do not record tokens or request headers.

1. Choose a category, search for a model and select **Refresh stock**.
   Check the successful response against the badge. Zero means out of stock,
   one means the last unit and missing counts mean availability is unknown.
2. Keep the catalogue visible for 60 seconds. Check for another GET and
   an updated timestamp. Open the device details and repeat the check.
3. Switch to another tab for over a minute. Periodic requests should pause.
   Returning triggers a fresh request and preserves the filters.
4. Sign out. Stock must disappear and periodic requests must stop.

These checks do not change inventory. To demonstrate a real stock change,
use a separate authorised student session to reserve a unit in Azure Test
using the steps below. Compare the same model before and
after refresh. Offline tests simulate stock changes, failed requests and
recovery without writing to Azure.

The catalogue and device details share a refresh control. Visitors can
refresh public models. Only signed-in users can refresh stock. The five
WebP illustrations are AI-generated representations of the devices.
The banner reuses the same images as the cards.

## Student reservations (Task 5.3.1)

1. Run `npm run dev:test`, sign in as a student and open an available model.
   **Reserve for 48 hours** opens a confirmation step. Cancel sends no request.
2. **Confirm reservation** sends a real POST to Azure Test and can reduce
   inventory by one. The Loan API sets the deadline. Check the assigned
   device ID and return time, displayed in the browser's time zone.
3. Check that the stock count updates. A conflict (409) refreshes stock
   without showing a receipt. A missing count does not mean zero stock.
4. If the result is uncertain, use **Retry reservation** in the same tab.
   The app keeps a pending request key per API, student and model in session
   storage. A replay can return 200 with the original loan instead of 201.
   Do not start a fresh reservation in another tab to retry a lost response.

Use `npm test` to simulate success, conflict and retry without writing to Azure.

## My Loans (Task 5.3.2)

1. Run `npm run dev:test`, open http://localhost:5173 and sign in as a student.
2. Open **My Loans**. In Network, check that GET /api/loans returns 200.
   Compare the device ID and return deadline with the reservation confirmation.
   Times use the browser's local time zone.
3. Select **Refresh loans**. This only reads loans. Check that the same
   reservation is still listed once. Returned loans belong in Loan history.
4. Sign in as a different student and check that the first student's loans
   are absent. An empty account should see a link to browse devices.
5. As a visitor or staff member, open /#/my-loans. The app should show the
   catalogue. Staff tokens have a wider API scope, so accounts with both
   roles also skip this personal view.

## Staff Dashboard (Tasks 5.4.1 and 5.4.2)

Use a test reservation. Confirming an action changes data in the selected environment.

1. Open My Loans as a student. Note the booking reference, device ID and due date.
   Check that visiting `/#/staff` redirects to the catalogue.
2. In a separate browser session, sign in as staff. Open Staff Dashboard and
   search for the booking reference. Verify the unit ID before confirming.
   The short reference matches a booking. It does not prove a student's identity.
   The current Loan API omits student names, email addresses and student IDs.
3. Cancel a collection first. No PATCH should be sent. Choose Mark Collected
   and confirm. Check the collection time and unchanged deadline under On loan.
4. Choose Mark Returned and confirm. Verify the return time under Recent returns.
   Refresh My Loans and the catalogue. The unit should be available again.
5. On a conflict, review the refreshed list. If the physical return was saved
   but the stock update failed, use Retry stock update. If this keeps failing,
   check the Loan Service reconciliation instructions before trying again.

### Automatic loan updates

My Loans and Staff Dashboard check GET /api/loans every 15 seconds while
visible. The browser compares the full list and keeps the existing cards
when nothing changes. Switching back to a hidden tab triggers a check.
Polling pauses during handover confirmation and saving. Manual refresh
remains available. To test, open student and staff sessions side by side,
confirm a collection and watch the student's status change without reloading.

## Waiting list checks for Task 5.3.3

For the local Notification API and Azure Test Catalogue and Loan APIs, start
Notification on port 7073 with the Test Catalogue origin in CATALOGUE_SERVICE_URL,
Auth0 and NotificationDB settings. Allow http://localhost:5173 in CORS.
Run `VITE_NOTIFICATION_API_URL=http://localhost:7073/api npm run dev:test` in Bash.

Sign in as a student with a verified email. Open an out-of-stock model and
choose **Notify me when available**. Check POST /api/waitlist in Network.
A new entry returns 201. Reopen the same model and repeat while it is still
out of stock. Expect 200 with the same id and createdAt. Both show the same
confirmation. This saves an entry in Test. Email delivery is a separate task.
If stock returns, refresh the model and check that the reservation action appears.

## Email verification

Students with an unverified Auth0 database account can resend verification from their profile or after a rejected waitlist request. The button calls Notification with a bearer token.
Auth0 handles the original signup email. After verifying, sign out and back in.

## Reloading a signed-in tab

The Auth0 SDK uses a tab-scoped sessionStorage cache. Sign in, open My Loans
or Staff Dashboard and reload the page. A valid session should retain the
account and route. Sign out and reload again to verify that access is gone.
When browser storage is blocked the SDK uses memory. Expired tokens may
require a new login. Keep scripts trusted as same-origin JavaScript can read
the cache. Never include browser storage in screenshots or logs.

## Web CI/CD and Azure StorageV2 (6.3)

Pull requests into main run a clean Node 22 install, production dependency
audit, type checking, lint, Vitest with JUnit results and a Vite build.
They cannot publish. Pushes to main verify and deploy to Test. Run **Web CI/CD**
manually from main to select checks only (default), Test, Staging or Production.
Promotion follows Test → Staging → Production, stopping at the selected target.
Each stage builds the same commit with its own public Vite configuration.

Restrict each GitHub environment to main. Configure required reviewers on
staging and production before requesting promotion. The workflow checks these
rules before deployment. Provision the matching OIDC identity with Storage
Blob Data Contributor scoped to the website container. No account key is used.

| GitHub environment settings | Names |
| --- | --- |
| OIDC secrets | AZURE_CLIENT_ID, AZURE_TENANT_ID, AZURE_SUBSCRIPTION_ID |
| Storage variables | AZURE_STORAGE_ACCOUNT_NAME, AZURE_WEB_URL (HTTPS origin without trailing slash) |
| Public SPA variables | VITE_AUTH0_DOMAIN, VITE_AUTH0_CLIENT_ID, VITE_AUTH0_AUDIENCE, optional VITE_AUTH0_ROLES_CLAIM |
| Public API variables | VITE_CATALOGUE_API_URL, VITE_LOAN_API_URL, VITE_NOTIFICATION_API_URL (include /api) |

Use the SPA client ID. Never put secrets in VITE variables. Add the exact site
origin to Auth0 callback URLs, logout URLs and web origins, and allow it in
CORS on all three Functions. Keep localhost entries for local development.

Chromium first serves the built files from dist using the target origin while
contacting the real APIs. It checks the public catalogue, hidden stock,
anonymous Loan and Notification refusals (401) and reload. The workflow
uploads assets and devices before index.html to the literal $web container.
It keeps old hashed assets for open tabs. The same browser checks then run
against the live website and compare its index to the build. A failed
post-deployment check fails the job and stops promotion without rolling back.
For recovery, revert the affected change via a reviewed PR.

To run locally with the same exported public variables and Node 22, set
TARGET to test, staging or production. Use a clean checkout without local
Vite overrides. Only run the last command after publishing the same build.

```bash
npm ci --ignore-scripts
node scripts/check-web-env.mjs
npm run build
npx playwright install --with-deps --only-shell chromium
node scripts/smoke-web.mjs --preview
node scripts/smoke-web.mjs
```

After the first Test deployment, sign in with a student account, reload
/#/my-loans and sign out. Verify the return to the website and hidden stock.
Repeat with a staff account at /#/staff. Automated probes use no credentials,
place no reservations and send no email.
