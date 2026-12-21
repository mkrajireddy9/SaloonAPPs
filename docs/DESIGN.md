# Halo interface guide

The web and Expo builds select their role from `halo-apps.json`. Use the role palettes, geometry and login copy in `halo-app.ts` when adding a screen. Web maps these values to CSS properties in `frontend/app/layout.tsx`. Expo exposes them through `mobile/src/theme.ts`.

| App | Palette | Screen emphasis |
| --- | --- | --- |
| Customer | Charcoal and champagne gold | Salon photography, available services and the next visit |
| Salon Admin | Emerald and ivory | Today's schedule and confirmed revenue |
| Platform Admin | Navy and slate | Salon comparisons and account status |

Use the light accent on primary surfaces and the dark accent on light surfaces. Reserve warning and error colors for status. Keep the login screen image-free. A salon with no usable gallery image gets an initial in an oval. Preserve salon branding where configured.

## Review a change

- Run `node --test mobile/test/*.test.cjs` to check role selection and contrast for the shared palette pairs.
- Check each sign-in screen at 390 and 1360 CSS pixels. Verify the account links have distinct tap targets, validation is visible and the form can scroll on short screens.
- On iOS and Android open the keyboard, enter a code or password and check that the active field and submit action are reachable.
- Check the directory with missing photos and AI disabled. Check both admin dashboards with long salon names and large rupee amounts.

## Screen review checklist

| Area | Check |
| --- | --- |
| Customer directory and booking | Check one service, a missing location, sold-out slots and a selected date. Review rescheduling and cancellation with long stylist names. |
| Profile, passport and consultation | Check profile editing, visit history and photo previews. Account deletion follows the profile and history on web. |
| Billing and memberships | Check pending balances, refunds, paid receipts and expired plans. Amounts should remain readable when actions wrap. |
| Salon register | Switch between setup, sales, invoices, stock, suppliers, expenses, reports and import. Confirm the active section remains distinct from the action buttons. |
| Salon settings and team | Check access roles, staff forms, branches, products, price lists and offers. |
| Platform | Verify that the narrow navigation contains Overview, Salons and Plans. Test the subscription summary with large amounts. |
| Shared surfaces | Open account support, notifications and confirmation dialogs. Test keyboard navigation, narrow screens, larger text and reduced motion. |

## Design tooling

[Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop/tree/7b01aa91a3f0074dadc00d6d4b3d098ab12dcbfd/skills/unslop) is included in `.agents/skills/unslop` under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The upstream skill is copied unchanged with its license. It guides design reviews during development. No app imports it at runtime.

For a future review, ask Codex to use Unslop on a specific screen and check the equivalent web and Expo flows together.
