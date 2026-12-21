# AgriLink: required fields, Random Forest prices and AI document checks

## Install

This is an incremental update for the independent VS Code project with the cultivation and ML forecasting updates already installed. Keep a backup of your project folder first.

1. Stop the server with Ctrl+C.
2. Extract the ZIP and merge its `app`, `public`, `scripts` and `drizzle` folders into the existing folder containing `package.json`. Copy this guide there too. Do not create a nested AgriLink folder.
3. Run:

```powershell
cd "C:\Users\kante\Downloads\AgriLink_VSCode\AgriLink"
node scripts/install-ai-forms.mjs
pnpm --dir . setup:local
pnpm --dir . dev
```

4. Open `http://localhost:5173/` and press Ctrl+F5.

The installer preserves your existing password-eye and stock-in-kg changes. It backs up `public/app.js` and `db/schema.ts` before editing. Running it again does not duplicate its changes. The new D1 migration adds a private screening-results table; it does not change or delete farmer/crop approvals. Your Supabase project is unchanged.

## Required fields and admin wording

Required inputs, selections, checkboxes and CAPTCHA show a red *. The land/lease document is required for the document route; an FPO is required for the field-visit route. Switching routes changes the requirement immediately.

The old “Farmer response / verification evidence” text belonged to the voice-call feature. It is now separated into “Order follow-up note (farmer reply)” and “Phone ownership confirmation note.” These record an actual conversation or phone ownership check; Random Forest does not generate a farmer's reply.

Admin review notes are marked required for both approval and rejection, matching the existing cultivation backend. The required-fields legend has English, Telugu and Hindi text; other languages use English for that legend. Existing field translations remain available. The new AI result screen is in English.

## Random Forest market guidance

The farmer dashboard and crop forms now display the Random Forest forecasting panel. The old recency-weighted price controls and the admin market-guidance panel are removed from the UI.

The main prediction uses `forecasts.random_forest` from the trained output. The comparison still shows Random Forest, last-observed price and the seven-report average, with MAE/RMSE and cases where Random Forest is worse. The displayed project model can differ from the method that performed best during validation; the panel explains this.

The prediction is for the next reported wholesale modal price for the selected crop, market, variety and grade. It is not a retail-price guarantee. Stale forecasts cannot be copied into the listing price. Farmers choose whether to copy a prediction and can edit their selling price.

**A real historical CSV and training run are still required.** This update does not include a trained real-data model or accuracy results. It preserves your existing `public/forecast/results.json` and `ml/outputs` files. Follow `FORECAST_START_HERE.md` from the ML update. Until training succeeds, the panel says that no trained model is available.

## Enable AI document reading

This uses the OpenAI Responses API to read PDF/JPG/PNG evidence. API usage requires your own API account/key and may incur charges. No key or live provider call is included in this package.

In your local `.dev.vars` file, add or update these lines. Keep every existing login/CAPTCHA setting:

```dotenv
DOCUMENT_AI_ENABLED=true
OPENAI_API_KEY=YOUR_OWN_API_KEY
DOCUMENT_AI_MODEL=gpt-4.1-mini-2025-04-14
```

Replace the key placeholder locally; do not paste your key into chat, public JavaScript or Git. Restart the server after editing. To disable calls, use `DOCUMENT_AI_ENABLED=false`.

After saving a farmer profile, open the farmer dashboard, read the consent notice and select **Run AI document check**. For a crop, expand **AI crop evidence check** below that listing. Only the file owner can request a provider check. Admins can read the saved result from the approval queue. FPO field visits remain the route for farmers without documents.

The AI extracts explicitly written owners, tenants, cultivators, plots, seasons, crops and lease dates. The application then compares the extracted text with saved claims. It checks a tenant against tenant/cultivator names rather than accepting a landowner name as tenant evidence. Unclear text and different spellings/languages can need clarification. Plain field photos normally cannot establish names, plot references or ownership on their own.

Results are: details match, differences need checking, more evidence needed, unreadable, or service error. **“Details match” is not an authenticity certificate.** The model does not validate government records, cryptographic signatures or who actually cultivated a crop. No unmeasured “fraud accuracy” or confidence percentage is claimed.

**This release automates document reading and consistency screening. It does not remove the existing final approval requirement.** Fully automatic farmer verification still needs a trusted issuer/registry integration or independently confirmed field evidence. Consistent-looking fake documents can pass text matching, so this release never changes the verified badge or selling permission from an AI result alone.

## Data handling

The full selected file is sent to OpenAI only after the owner gives consent for that check. The application requests `store:false`; this does not mean zero provider retention. OpenAI's applicable abuse-monitoring and file/image policies still apply. AgriLink stores extracted agricultural fields and results in its private D1 table, accessible through authenticated owner/admin checks. Source documents stay in private storage. Do not use this prototype for real identity documents until your deployment's consent and retention arrangements are appropriate.

No raw provider response, API key or document is written to console logs. Requests use a fixed HTTPS provider endpoint, a file-size limit and timeout. Concurrent checks are locked; completed checks are reused for the same saved submission. There are up to three attempts per submission and a limit of twenty attempts per account within the rolling accounting window. A new document or changed claim gets a new screening record. Records for older claims do not appear as the current result.

Official implementation references:
- https://developers.openai.com/api/docs/guides/file-inputs
- https://developers.openai.com/api/docs/guides/structured-outputs
- https://developers.openai.com/api/docs/models/gpt-4.1-mini
- https://developers.openai.com/api/docs/guides/your-data

## Check the update

Run `node scripts/check-document-ai.mjs` for synthetic rule/security checks. These are software tests, not evidence of document-reading or fraud-detection accuracy. Then check the visible forms on your laptop, switch the verification route, and try one consented sample document after configuring the provider. Full browser sign-in and live AI extraction have not been tested in this workspace.

Before packaging, TypeScript compilation, the production build using `vite.local.config.ts`, thirteen synthetic rule/security check groups and forecast-output checks passed. The installer was also run twice on a project with the password-eye/stock update: it preserved that update and made no duplicate changes on the second run. The build reported framework chunking warnings, with no build failure.

## If something fails

- `Missing ...`: confirm you copied into the project folder where `package.json` is present, and installed the prior cultivation/forecasting updates.
- Screening unavailable: run `pnpm --dir . setup:local` to apply the new local migration, then restart.
- AI service not enabled: check the three `.dev.vars` settings above and restart.
- Provider configuration/limit error: check your API account's model access and billing/quota. An error never approves or rejects a farmer.
- No price model: obtain real historical data and run the existing forecasting trainer.

To revert the frontend/schema edits, restore the installer's `before-ai-forms` backups before applying later updates. Restoring an old backup after other changes can also remove those later changes. The added screening table can remain; do not drop tables containing useful records.
