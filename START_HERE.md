# AgriLink — complete interface language packs
Release: 20261016-all-languages1

This cumulative update covers English and all 22 Indian language options already offered by AgriLink. It includes the previous free local document-reader update.

## Install on Windows
1. Stop the running AgriLink server with Ctrl+C.
2. Extract the entire ZIP. Open PowerShell inside the extracted **AgriLink** folder (the folder containing Install-AgriLink.mjs).
3. Run:

```powershell
node .\Install-AgriLink.mjs --project "C:\Users\kante\Downloads\AgriLink_VSCode\AgriLink"
cd "C:\Users\kante\Downloads\AgriLink_VSCode\AgriLink"
pnpm --dir . setup:local
node scripts/check-translations.mjs
```

If you have not installed the free document reader before, run this once:

```powershell
node scripts/setup-free-ocr.mjs
```

Then start the project:

```powershell
node scripts/start-free-agrilink.mjs
```

Wait for Vite to show its local address. Open **http://localhost:5173** and press **Ctrl+F5**. Keep the terminal open.

## Changes
- Complete shared language catalogs for menus, farmer/customer forms, dashboard tabs, crop listings, price and stock labels, required-field notes, password controls, order actions, FPO/admin screens and document-check messages.
- Phone-follow-up interface labels use the same catalog as the rest of the website.
- Forecast headings, errors, explanations and comparison tables follow the chosen language. The standalone forecast page also has a language selector.
- File-upload captions are translated. Selected file names remain intact.
- Language preference persists between visits. Urdu, Kashmiri and Sindhi use right-to-left layout. Form entries are retained when the interface language changes.
- Every label is bundled with the project: no translation API key, per-use charge or translation request is required.
- A coverage checker reports missing labels, helping prevent another Telugu-only update.

## What remains in its original form
Names entered by users, crop names entered by farmers, place names, document contents, original evidence, filenames, IDs, research titles and brand/technical names are preserved. These are data, not interface labels. Browser/OS file-selection windows, browser calendar controls, Google sign-in and CAPTCHA screens are controlled by their respective providers and may use the browser's language.

New translations were generated using the open-source IndicTrans2 model. Coverage and application behavior were checked programmatically; fluent-speaker review is still recommended, especially for legal/consent wording and less-resourced languages. See public/TRANSLATIONS.md for provenance.

## Free document checking and price models
The free OCR reader is still included and needs no paid API key. Its document-reading models support printed English, Telugu and Hindi; changing the interface language does not add OCR languages or prove a land document authentic. Matching document text does not automatically grant farmer approval.

This language update does not train Random Forest or invent market prices. Existing trained results are preserved. If no model has been trained, the translated page explains that price guidance is unavailable.

## Confirm the update

```powershell
node scripts/check-translations.mjs
node scripts/check-project-status.mjs
```

The first command must report full coverage for all 23 options and PASS. In the browser console, `window.agriRelease` should be `20261016-all-languages1`. If it is older, stop the old server, start the updated project directory and hard-refresh.

Existing credentials, uploaded files, database files and trained results are preserved. Changed source files are backed up under update-backups. Do not upload credentials or .dev.vars when requesting help.
