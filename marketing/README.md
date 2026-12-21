# Halo Salon marketing website

This Next.js application has its own homepage, server rendering, styling, assets, build directory and port. It does not share a router, session or login form with the role-specific apps. Configure links to the Customer and Salon Admin deployments before publishing.

## Local preview

Run `npm ci` from the repository root on a fresh checkout. Use the existing backend development database setup. Run each command from the root in its own terminal.

```sh
npm run dev --workspace backend
npm run halo -- customer web
npm run halo -- salon web
npm run marketing
```

Open [the website](http://localhost:5183). Reuse running services on their existing ports. For a production build run `npm run build --workspace marketing` then `npm run start --workspace marketing` with port 5183 available.

## Configuration

Copy `marketing/.env.example` to `marketing/.env.local` for overrides. For a hosted release set these in both the build environment and the server environment. Use HTTPS URLs with no credentials, query or fragment.

| Setting | Local default | Purpose |
| --- | --- | --- |
| HALO_SITE_URL | http://localhost:5183 | Canonical origin, social metadata, robots and sitemap |
| HALO_API_URL | http://localhost:3000 | Server-side public reads only |
| HALO_CUSTOMER_URL | http://localhost:5180 | Login, privacy policy and terms |
| HALO_SALON_URL | http://localhost:5181 | Owner login, registration and the existing demo request form |
| HALO_RECOMMENDED_PLAN | Professional | Exact published plan name to highlight. Set empty to disable |

When testing from another device use addresses that device can reach for the two app links. The backend URL only needs to be reachable by Next.js. No marketing credentials or browser API tokens are needed.

## Public data and links

- Platform Admin → Subscriptions → Manage plans controls the published plan names, availability, monthly and annual INR prices. Configure the corresponding branch, staff and feature limits through the platform's plan controls. The website renders all enabled plans from `GET /launch/pricing` including any future Business plan. Existing installations use Enterprise for the third tier. Do not rename existing contracts for display. Missing limits read “Ask us”. The comparison is derived from the same response as the cards.
- Plan links start the existing salon application at `/?register=1`. They do not purchase a plan. Approval, trials, renewals and payments stay in the existing apps. Demo requests go to the existing salon `/pricing#demo` form. No fabricated reviews or social accounts are used.
- Statistics are disabled by default. Only after confirming that database records represent publishable business activity, set `HALO_PUBLIC_STATS=true` **on the Nest backend** and restart it. Verify `GET /launch/stats` returns only four counts. Customers are user-role registrations, partners are all salon records, bookings are all appointments ever created including cancellations, and active salons have their active flag set. Counts include test records if present. The query is cached in memory for one minute per API instance. There is no schema change. Disabled or incomplete statistics yield the customer journey.
- The AI demo follows `GET /auth/features` and uses local illustrations. It never uploads a photo or calls inference. Entitlements in the apps remain unchanged.
- The website revalidates public data every two minutes on request. After configuration changes allow for regeneration and backend caching, or rebuild. Avoid an offline build if the first response must show pricing.

## Verification

```sh
npm test --workspace marketing
npm run build --workspace backend
node --test backend/test/public-stats.test.js
npm run test:browser --workspace marketing
```

The browser script needs a local Chrome binary, the four local services, and at least one published plan. Set `CHROME_BIN` on Windows or Linux if needed. Use `PREVIEW_URL` for a different local website address and `SCREENSHOTS` for an existing output directory. The script checks local application links only and never submits forms. Screenshots default to the system temporary directory. Sample appointment and analytics values appear only inside labeled product mockups.

## Photography and artwork

Optimized WebP derivatives of the following photographs are included under the [Unsplash License](https://unsplash.com/license).

- [Daria Andriianova, scissors and hair](https://unsplash.com/photos/Mq2t2Qe7OFk) in `public/detail.webp`
- [Giorgio Trovato, salon interior](https://unsplash.com/photos/u-jq0g_ZdZE) in `public/studio.webp`
- [Rosalie Gdy, stylist at work](https://unsplash.com/photos/tMSEbSWbx_g) in `public/stylist.webp`

The website reuses the project portrait in `mobile/assets/halo.png` and copies of the four hairstyle illustrations from `frontend/public/images`. The mockups contain no customer records. On desktop, scrolling blends the portrait into the product preview while the headline stays in place. On phones, the phone and dashboard slide into view below the headline. The four setup steps change the accompanying image as you scroll in either direction. Reduced motion disables the pinned opening and animated transitions. It has no WebGL or animation library dependency.
