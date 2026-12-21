# AgriLink farmer order calls

This update is for your local VS Code project with the independent email/Google login update already installed. It does not change your hosted website. Keep your existing Google, CAPTCHA and administrator settings.

## 1. Install the update

1. Stop AgriLink with Ctrl+C in VS Code.
2. Extract `AgriLink_Voice_Update.zip`. Copy the contents of its `AgriLink` folder into your existing `C:\Users\kante\Downloads\AgriLink_VSCode\AgriLink` folder. Replace matching files. Do not create an extra nested AgriLink folder.
3. In the VS Code PowerShell terminal:

```powershell
cd "C:\Users\kante\Downloads\AgriLink_VSCode\AgriLink"
pnpm --dir . setup:local
pnpm --dir . dev
```

Approve applying the new migration if prompted. It adds six tables; it does not delete orders or profiles. No new npm dependencies are needed. Do not delete `.wrangler`, which contains your local database and uploaded files. Back up your project before replacing files.

4. Open http://localhost:5173/ and press Ctrl+Shift+R once. The script loader now prevents repeated app.js/languages.js execution across React remounts.

## 2. Farmer and FPO setup

- Farmer: sign in, complete the farmer profile, and open the farmer dashboard. Under **Order phone calls → Edit**, enter a number in `+919876543210` format, choose Telugu/Hindi/English, optionally select an approved FPO, and give consent. New orders placed after opting in are queued. Existing orders are not retroactively called.
- Administrator: approve the farmer's document through the existing workflow. Under **Order call follow-up → Phone verification**, contact the farmer or meet them, confirm that they control the number and want these calls, record evidence, and verify it. This is a manual ownership check, not an automatic phone OTP. Changing the number resets verification. Verification by itself does not prove land ownership.
- FPO representative: create/sign in to an ordinary account and complete a customer profile. On **FPO assistance**, copy the displayed Account ID and give it to the administrator. Do not give the FPO representative your farmer password.
- Administrator: create/approve the FPO using the existing FPO panel, then use **Assign FPO representative** to associate the representative's Account ID with that FPO.
- Representative: use **View FPO orders**. They see only farmers who have consented and selected their active FPO. Representatives do not receive administrator powers. If no FPO is selected, the administrator handles follow-up.

The follow-up panel refreshes approximately every 15 seconds while visible and no form is being edited. It is a dashboard alert, not an SMS or a push notification to a closed browser. Arrange staff monitoring for this queue.

## 3. What works before telephone configuration

Farmer web acceptance/rejection and readiness, customer pickup/receipt, FPO manual follow-up, consent, verified-phone records and the persistent queue work locally. Automatic calls remain off until configured. The interface shows this clearly. No calls were sent when preparing this update.

## 4. Connect real calls (Twilio adapter included)

You need a funded/eligible Twilio Programmable Voice account, a permitted caller number, access to call the intended Indian destinations, and a public HTTPS endpoint reaching this same app and database. Account/trial restrictions and telephone charges are controlled by the provider. Twilio currently requires an international (non-Indian) caller number for calls to India, so farmers will see an international caller ID. Keypad tone delivery must be tested on the target carrier. See https://www.twilio.com/en-us/guidelines/in/voice and confirm current account eligibility before purchasing a number or enabling calls. Trial accounts can require verified recipient numbers.

Official references:
- https://www.twilio.com/docs/voice/api/call-resource
- https://www.twilio.com/docs/voice/twiml/gather
- https://www.twilio.com/docs/usage/security
- https://www.twilio.com/docs/voice/twiml/say/text-speech

`localhost` is only reachable on your computer. It cannot receive telephone-provider webhooks directly. Use a deployed copy of this app or a HTTPS tunnel that forwards to your local server. Expose `/voice/*` to the provider and ensure your tunnel passes the original path and query string. If Vite rejects the tunnel hostname, explicitly allow that hostname in your local Vite configuration; do not disable hostname checks globally. Your local app, tunnel and scheduler must stay running while testing. Do not use the old hosted site's address as a callback: that website does not have this update or your local orders.

Open `.dev.vars`:

```powershell
notepad .dev.vars
```

Append these values using your own account details. Keep secrets private. Do not replace existing login/CAPTCHA settings.

```env
VOICE_ENABLED=false
TWILIO_ACCOUNT_SID=AC_your_account_sid
TWILIO_AUTH_TOKEN=your_private_auth_token
TWILIO_FROM_NUMBER=your_provider_caller_number_in_plus_country_code_format
VOICE_PUBLIC_ORIGIN=https://your-public-callback-hostname
VOICE_RUNNER_SECRET=your_random_secret_at_least_32_characters
VOICE_RUNNER_ORIGIN=http://localhost:5173
```

Generate a scheduler secret in your own terminal and paste the output into `VOICE_RUNNER_SECRET`:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Set `VOICE_PUBLIC_ORIGIN` to an origin only, with no path/query. The provider must reach exactly that public host. Keep `SITE_ORIGIN=http://localhost:5173` for your current local Google/CAPTCHA login setup. The public voice callback origin is separate.

Once the account, callback address, farmer consent and phone verification are ready, set `VOICE_ENABLED=true`, save and restart AgriLink. Setting true enables real, potentially billable calls when the scheduler runs.

Open a second VS Code terminal:

```powershell
cd "C:\Users\kante\Downloads\AgriLink_VSCode\AgriLink"
node scripts/voice-runner.mjs
```

Keep both terminals open. The runner checks every minute. It reads `.dev.vars` once, so restart it after changing settings. On an always-on server, supervise this runner as a service, or have an authenticated scheduler POST `/voice/run` every minute with `Authorization: Bearer <VOICE_RUNNER_SECRET>`. Never put the secret in a URL or browser code. `/voice/run` is not public unauthenticated cron.

## 5. Order flow

1. Customer places an order. Stock is reserved and an acceptance job is created in the same database transaction if the farmer has opted in.
2. During 08:00–20:00 India time, the scheduler calls the farmer's verified number. Outside those hours, jobs wait.
3. Call reads the order reference, crop, quantity, per-kg price, total and location in the selected voice language. Crop/location values are read as entered; they are not automatically translated. Select a language the farmer understands. Have a native speaker review real-call pronunciation before wider use.
4. **1 accepts**, **2 rejects**, **3 repeats**. Rejection restores stock exactly once. Replay/repeat callbacks do not duplicate an order transition.
5. One hour after acceptance, a readiness call is due. **1 marks ready**, **2 requests 30 minutes more**, **3 repeats**. The farmer can also mark ready immediately in the web dashboard.
6. Up to three attempts per phase. Unanswered/busy calls retry after five minutes; a request for more time retries after 30 minutes. These intervals still respect daytime hours. After the third unresolved attempt, a follow-up task remains for the selected FPO/admin. The order is never automatically accepted or marked ready.
7. Provider errors or ambiguous timeouts go directly to human follow-up to avoid accidentally issuing duplicate billed calls. Check the provider log; staff can call the farmer themselves and record a confirmed decision. There is deliberately no unlimited retry button.
8. Once ready, the customer collecting the goods, or the authorized FPO/admin coordinating collection, records who collected it. This is a pickup record, not proof that a delivery partner was booked.
9. The customer confirms receipt. The farmer cannot mark their own sale delivered. Status is `Ready` with a separate collected timestamp until customer confirmation changes it to `Delivered`.

If the farmer opts out, open call jobs stop and old keypad callbacks cannot change orders. A call already placed may still ring; opting out cannot retract an already-delivered telephone call.

## 6. What is not included

- No SMS/WhatsApp messages, inbound callback menu, voice recognition, transport booking, delivery-person login or delivery OTP. The implemented readiness mechanism is an outbound follow-up call. Keypad input is used instead of speech recognition.
- Voice calls currently support English, Hindi and Telugu. The existing site language selector is preserved. New order-call controls have English, Hindi and Telugu text, with English fallback for the other interface languages.
- A real end-to-end call has not been verified with your provider account. Automated tests validate the local workflow with signed provider-shaped requests and a mocked call API; they do not prove carrier delivery, audio quality or account eligibility.
- Unanswered orders remain pending with reserved stock until farmer/FPO action or customer cancellation. They are not automatically cancelled. Set an operational follow-up policy for long-pending orders.

## 7. Verify with one consented test order

Use separate browser profiles for farmer/customer/admin. Configure one farmer's phone and get it verified. Start the app, tunnel and scheduler during calling hours. Place one small order as the customer. Verify actual audio, acceptance, dashboard updates, readiness, pickup and customer receipt. The readiness call is scheduled one hour after acceptance; use the dashboard's Ready button if you do not need to test the second call yet. Do not place many test orders: calls can incur charges.

No credentials are included in this ZIP. Your existing `.dev.vars` is preserved.
