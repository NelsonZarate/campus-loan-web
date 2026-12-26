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
pages only demonstrate navigation permissions. Reservation, staff handover and
waitlist screens are separate tasks. Loan and Notification calls are tested
with mocks here. The catalogue is the only live API used by this screen.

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
once the booking screen is available. Compare the same model before and
after refresh. Offline tests simulate stock changes, failed requests and
recovery without writing to Azure.

The catalogue and device details share a refresh control. Visitors can
refresh public models. Only signed-in users can refresh stock. The five
WebP illustrations are AI-generated representations of the devices.
The banner reuses the same images as the cards.
