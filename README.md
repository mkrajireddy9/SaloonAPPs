# Halo Consultation Studio

An MVP implementation of the attached Halo Salon screen reference.

## Independent app releases

Each app has a fixed sign-in page, permitted workspace, web origin and native identity. All three share the Nest API and source libraries. Run commands from the repository root after `npm ci`. The default app is Customer.

| App argument | Web | Expo Go | Android package and iOS bundle ID |
| --- | --- | --- | --- |
| customer | 5180 | 8091 | com.halosalon.mobile |
| salon | 5181 | 8092 | com.halosalon.admin |
| platform | 5182 | 8093 | com.halosalon.platform |

### Local previews

Set `NEXT_PUBLIC_API_URL` to your local API and `EXPO_PUBLIC_API_URL` to the same API using your computer's LAN address. Start the API with `CORS_ORIGINS=http://localhost:5180,http://localhost:5181,http://localhost:5182`. Run each preview in a separate terminal. Substitute any app argument from the table.

```sh
npm run halo -- salon web
npm run halo -- salon mobile
node scripts/halo-preview.cjs "$(ipconfig getifaddr en0)" /private/tmp/halo-apps.html
open /private/tmp/halo-apps.html
```

The last two commands generate a macOS QR page for all three Expo servers. Use the Wi-Fi interface's IPv4 address if it differs from en0. Existing mobile users need to sign in once after the change to separate storage keys.

### Web hosting

Create one service per row from the repository root. Each needs its own origin. Set the same public HTTPS `NEXT_PUBLIC_API_URL` during build and start. The server honors the host's `PORT`. For example, the Salon Admin service runs these build and start commands.

```sh
npm ci && npm run halo -- salon build
npm run halo -- salon serve
```

Set the API's `CUSTOMER_WEB_URL`, `SALON_ADMIN_WEB_URL` and `PLATFORM_ADMIN_WEB_URL` to the matching site origins for verification and password reset links. The fallback is `FRONTEND_URL`. Include all three origins in the API's comma-separated `CORS_ORIGINS`. Configure the customer origin for Google login if enabled. Keep demo login and fixed OTP disabled in production.

### Mobile releases

Run `npm run halo -- salon export` to check the JS bundles under `mobile/dist/salon`. Repeat for the other targets. For signed releases, set `EXPO_PUBLIC_API_URL` and the matching `EXPO_PUBLIC_WEB_APP_URL` to public HTTPS URLs per app in EAS. Use the existing Customer Expo project. Register separate Salon Admin and Platform Admin projects with the slugs in `halo-apps.json` and set `HALO_SALON_EAS_PROJECT_ID` and `HALO_PLATFORM_EAS_PROJECT_ID` locally and in their build environments. Configure matching Firebase files via `HALO_SALON_GOOGLE_SERVICES_FILE` and `HALO_PLATFORM_GOOGLE_SERVICES_FILE` for Android notifications.

Use a clean checkout without generated native directories. Verify the resolved Expo name, project ID and package before signing. Run the matching pair of commands from `mobile/` for each release, replacing both occurrences of the target when changing apps.

```sh
EXPO_PUBLIC_HALO_APP=salon npx expo config --type public
EXPO_PUBLIC_HALO_APP=salon eas build --profile salon --platform all
```

Use separate store listings and signing credentials for the three identities. Run `node --test mobile/test/*.cjs` from the repository root to check session isolation and app configuration.

## Run locally

```bash
npm install
cp .env.example backend/.env
npm run db:up
npm run dev
```

Open `http://localhost:5173`. The default command runs the React frontend only. Use `npm run dev:all` later when Postgres and the NestJS API are connected. The interactive API documentation is available at `http://localhost:3000/docs`.

The app works without an AI key. If Ollama is running locally, the report endpoint will use `OLLAMA_MODEL`; otherwise it returns a useful deterministic estimate based on the consultation inputs.
