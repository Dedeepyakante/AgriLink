# AgriLink

Farmer-to-customer crop marketplace with persistent profiles, inventory, orders, private verification documents and owner review.

## Runtime

React/Vinext Worker; D1 for business records and hashed authentication attestations; R2 for crop photos and private farmer documents. Production applies versioned SQL migrations from `drizzle/`. Never put real documents, passwords, tokens or keys in source control.

Customers reserve stock and pay at farm pickup. Seller accepts, marks ready and confirms collection. Checkout is idempotent and atomic; rejected/cancelled reservations restore stock once. No card payment gateway is configured.

Farmer registration requires a PDF/JPG/PNG land or farmer document (5 MB). Owner review is manual, not government identity validation. Listing requires approved farmer status and a real uploaded JPG/PNG/WebP crop photo (3 MB), followed by crop review. Documents are accessible only to the uploader and configured administrators. Public listing photos require an approved, active listing.

## Independent authentication

See LOGIN_SETUP.md. Supabase provides verified email/password plus email OTP, passwordless email codes, password reset and Google OAuth PKCE. All initiation requests require server-validated Turnstile CAPTCHA. ChatGPT identity and the localhost mock login are disabled. Admin access additionally requires the configured verified email and a separate admin password. Real email delivery, Google OAuth and CAPTCHA require external provider configuration.

## Price guidance

The owner enters recent sourced wholesale references in Admin Page. Commodity and exact market/state matches from the last seven days determine a median reference and the difference from the asking price, in INR/kg. Source, date, variety and range are shown. This is market comparison, not a trained predictive model or guarantee. No fabricated rates are seeded and there is currently no automatic live market feed. Enter a wholesale quintal quote divided by 100 to convert it to rupees/kg.

## Languages

English plus all 22 scheduled Indian languages. UI labels and validation messages are localizable; crop names, locations, farmer names and reviewer notes remain as entered. Low-resource translations are drafts needing fluent review; Santali currently uses Latin transliteration. New technical notices use translated labels and compact notation where a full translation is unavailable. Do not claim native-quality translation for every locale.

## Checks

`node tests/workflows.cjs` tests handlers against the actual SQLite schema: roles, moderation, owner-only edits, CSRF, pricing, stock conflicts, checkout rollback/idempotency, order transitions and market comparison.

`node tests/auth.cjs` exercises the auth handlers with a mocked Supabase provider: two-step flow, OTP failures, rate limit, one-time use, recovery-only sessions, reset, token attestation and logout. These tests do not prove external email delivery.

`node node_modules/typescript/bin/tsc --noEmit` checks TypeScript.

This is a local VS Code export; the live Site was not updated. See LOGIN_SETUP.md before using the new authentication.


## Approved FPO directory

Admin Page → Approved FPOs manages registered organizations. An administrator supplies the name, registration number, location and HTTPS evidence URL, confirms manual verification, and approves the entry. Registration numbers are unique. Only active entries appear in the assisted-listing dropdown; arbitrary names/IDs and disabled entries are rejected by the listing API. No organizations are pre-approved or seeded. Selection establishes that the organization is on the approved list, not that the submitting user is its authorized representative. Farmer approval, consent and crop review remain required.
