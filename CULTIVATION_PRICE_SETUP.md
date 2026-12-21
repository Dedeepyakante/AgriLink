# AgriLink cultivation and automatic price update

## Install in your existing VS Code project

1. Stop the development server (Ctrl+C). Make a backup of your entire AgriLink folder, including `.wrangler` (local records/uploads) and `.dev.vars` (settings).
2. Copy the files inside this ZIP's `AgriLink` folder into your existing `AgriLink` folder; replace matching files. This patch does not include `.dev.vars` or the local database.
3. Run `pnpm --dir . setup:local`, then `pnpm --dir . dev`.
4. Open http://localhost:5173 and press Ctrl+Shift+R.

Existing farmer and crop approvals return to pending because their records lack the new cultivation evidence. Records and orders are retained. Existing farmers must resubmit their profile, receive approval, then edit each crop to attach its evidence and submit for approval. A backup is the rollback path; do not simply remove an applied migration.

## Landowners and tenant farmers

Farmer registration/profile now asks for cultivation type, plot and season. Use the document route for a land/lease document, or select the field-visit route and an approved FPO. No owner's land document is required for the field route. Each profile submission starts a fresh admin review and resets that farmer's crop approvals.

Admin must first add/verify the FPO and assign its representative using the existing Assign FPO representative form (account ID and FPO). The representative signs in, opens FPO order follow-up, then Cultivation field visits. They see only visits assigned to their active FPO and submit their observations, including visit date, crop, area and how they established cultivation. Admin reviews that report before approving the farmer. An unassigned person cannot submit the report. This is platform cultivation verification, not a legal title/tenancy certificate. Identity and report authenticity still require a human check.

Each new or edited crop requires plot, growing season, cultivated area in acres, harvest date and a cultivation evidence file. Plot and season must match the approved farmer profile. Admin checks the file, crop, area and plausible quantity and records findings before approval. Crop photos alone do not automatically prove ownership or cultivation. Rejected submissions can be edited and resubmitted. The current model supports one current plot/season per farmer profile; multi-plot profiles are not included.

Admin approval and rejection require written review notes, with reviewer and time recorded in `review_history`. FPO staff cannot approve crops or farmer profiles. Documents remain private to their uploader and admin.

## Automatic market guidance

No daily admin rate entry is needed. The crop form retrieves official market observations on demand and caches each match for one hour. Configure once:

1. Obtain your data.gov.in API key through your account: https://www.data.gov.in/
2. Check the source resource and its API access: https://www.data.gov.in/resource/current-daily-price-various-commodities-various-markets-mandi
3. Add `DATA_GOV_IN_API_KEY=your_actual_key` to `.dev.vars`, then restart the server. Keep the key private.
4. In the crop form enter official English commodity, state, market and variety names, plus your asking price. Tomato/Onion/Potato plural aliases are supported. Click Get AI price guidance.

The implemented model is recency-weighted k-nearest-neighbours regression, not Random Forest. It uses up to 15 recent unique matching observations, with at least 3 required. Exact market/variety matching prevents mixing unlike produce. It retains previously retrieved observations, excludes observations older than 7 days and converts rupees per quintal to rupees per kg. A market with too little recent data will show an unavailable message rather than a made-up price. Requests retrieve up to 500 source records; this is not exhaustive national coverage.

The output is an indicative current wholesale benchmark and observed range, not a forecast, guaranteed sale price or optimized retail price. It displays dates, method, sample count, source links and limitations. Farmers choose the final price. Transport, quality grading and retail costs are not modelled. Predictive accuracy has not been validated. Provider connectivity with your API key still needs a real test; automated tests use fixtures.

## Checks and limitations

Run `node tests/cultivation.cjs`, `node tests/ui.cjs`, `node tests/voice.cjs`, and `node tests/loader.cjs` from the project folder. TypeScript compilation and these checks passed during packaging. The new cultivation test supersedes the older workflows.cjs assertions for the old document-only registration flow.

Existing language packs are retained. The new detailed cultivation and pricing fields currently use English; translations for these additions remain to be added and reviewed. Voice calls stay under your existing VOICE_ENABLED setting and still require the provider setup described in VOICE_SETUP.md. No changes are installed automatically on your Windows laptop or the hosted website.
