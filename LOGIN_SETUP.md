# Activate independent AgriLink login

This update removes ChatGPT login from the application and disables the localhost mock identity. Farmer/customer accounts use Supabase email/password plus email code, or Google OAuth. The existing private hosted Site is unchanged; this update is for your downloaded VS Code project.

## 1. Apply the downloaded update

1. Stop the development server using Ctrl+C.
2. Extract `AgriLink_Login_Update.zip` into a temporary folder.
3. Open the extracted **AgriLink** folder. Copy its contents into your existing folder:
   `C:\Users\kante\Downloads\AgriLink_VSCode\AgriLink`
4. Choose Replace for the matching files. Do not delete your existing project, `node_modules`, `.dev.vars` or `.wrangler` folder.
5. From the existing project terminal run `pnpm --dir . setup:local`. This keeps the database and fills missing configuration. A changed .dev.vars is backed up once as .dev.vars.before-login-update.
6. Complete steps 2–4 below before attempting to register. The CAPTCHA intentionally blocks sign-in until real keys are supplied; there is no bypass.

The update contains only changed/new files, not a complete replacement project. Dependency versions are unchanged, so a fresh installation is unnecessary.

## 2. Configure CAPTCHA (Cloudflare Turnstile)

Open https://dash.cloudflare.com/ and create a **Turnstile** widget in Managed mode for AgriLink. Add **localhost** as an allowed hostname. Copy its site key and secret key into your local `.dev.vars` file:

```text
TURNSTILE_SITE_KEY=your_actual_site_key
TURNSTILE_SECRET_KEY=your_actual_secret_key
```

Use real widget keys, not Cloudflare testing/bypass keys. The secret stays in the server environment. The server validates success, action `agrilink_auth` and the exact request hostname through the Siteverify API. Expired/replayed/invalid tokens fail; no plain checkbox or client-only check is used.

This implementation validates Turnstile in the AgriLink server. Leave Supabase's separate CAPTCHA toggle off for this configuration: validating the same single-use token twice would fail. Supabase rate protections and confirmed email remain enabled. Add your real deployment hostname later; do not expose localhost via a public tunnel.

## 3. Enable Google sign-in

The connected Supabase project is **AgriLink**, reference `fnkirnncovjbmialbcop`. Its URL and active publishable key are provided as non-secret configuration defaults. No privileged Supabase key is included.

1. Open https://console.cloud.google.com/ and select/create your Google Cloud project.
2. In Google Auth Platform, configure branding, audience and a Web application OAuth client. If the consent app is in Testing, add the Gmail addresses you will use as test users.
3. Set Authorized JavaScript origin to:
   `http://localhost:5173`
4. Set Authorized redirect URI to:
   `https://fnkirnncovjbmialbcop.supabase.co/auth/v1/callback`
   This is the hosted Supabase callback, even though AgriLink is running on your laptop.
5. In https://supabase.com/dashboard/project/fnkirnncovjbmialbcop/auth/providers open **Google**, enable it and save the Google Client ID and Client Secret. Enter the secret in the Supabase dashboard, not the frontend or this chat.
6. In Supabase Authentication → URL Configuration add the allowed redirect:
   `http://localhost:5173/auth/complete`
   Add it without removing any existing URLs. Google client callback and application callback are different addresses.

The button starts OAuth with PKCE only after CAPTCHA verification. Farmer Google login returns to Farmer Login to finish the profile and upload a document. Choosing the farmer role does not itself approve the farmer. Google accounts do not need a separate AgriLink password; choose Register for email/password registration.

## 4. Enable email codes and password reset

In the same Supabase project:

- Keep Email provider and email confirmation enabled.
- Configure a custom SMTP email service for delivery to users. The default Supabase sender is restricted and unsuitable for general customer registration.
- Set the confirmation, magic-link and password-recovery email templates to include the one-time code, for example `<p>Your AgriLink code is: {{ .Token }}</p>`. This interface accepts a code, not a link-only template.
- Use a 10-minute code expiry. Retain provider rate limits. Never turn off confirmation just to skip verification.

Email registration collects email, password, confirmation, name, phone, location, CAPTCHA, and (for farmers) a required PDF/JPG/PNG land or farmer document up to 5 MB. The selected file stays in browser memory while the email code is entered. After email verification it uploads privately and creates the farmer profile in pending status. Keep the page open during this step. If the page reloads, sign in and complete the profile/upload again. No password or document is saved in browser localStorage.

If a document upload fails after verification, the account is already created. Use the signed-in farmer profile page to retry the document upload instead of creating a second account. A server-side ownership check and admin approval are still required before crops can be published.

## 5. Start and verify

Run:

```powershell
node scripts/check-auth.mjs
pnpm --dir . dev
```

Open http://localhost:5173. The diagnostic prints only configuration status, not secrets. Try one real farmer registration, verify its email code, and confirm the document is pending in the admin queue. Then try Google login with an allowed Google test user. External mail, CAPTCHA and Google cannot be considered working until these live checks pass.

## Admin access

`ADMIN_EMAILS` in your server configuration controls the verified administrator allowlist. This export defaults to the project owner's email, `kantededeepya@gmail.com`. No public signup field can assign admin status.

Use Admin Page to sign in through Google or email and email code. An allowlisted verified account then creates/enters an additional admin password of 16–128 characters with CAPTCHA. Five incorrect attempts lock it for 15 minutes. An ordinary farmer/customer login does not grant approval rights. Admin sessions last 30 minutes and require the matching valid Supabase session.

## Existing local data

The old shared development identity is disabled. Its profiles/orders/documents are not automatically attached to a real email account. Files and database records are preserved on disk, but register real accounts and upload their documents again. This avoids assigning old private records to the wrong person.

## Verification performed for this update

Automated tests use actual SQLite tables and mocked external providers. They cover OTP verification/replay, JWT session checks, recovery isolation, CAPTCHA rejection, Google PKCE role preservation, admin protection, document/crop approvals, orders/stock and the rendered registration fields. TypeScript and JavaScript syntax checks pass. External Google login, email delivery and Turnstile still require your account settings and a real browser test. Windows startup must be checked on your laptop.

References:
- https://supabase.com/docs/guides/auth/social-login/auth-google
- https://supabase.com/docs/guides/auth/auth-smtp
- https://developers.cloudflare.com/turnstile/get-started/server-side-validation/
