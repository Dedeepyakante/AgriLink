# Stock kg labels and password eye buttons

Copy the scripts folder into your existing AgriLink folder. Do not put another AgriLink folder inside it.
Stop the server, then run from your project folder:

node scripts/apply-ui-update.mjs
pnpm --dir . dev

Open http://localhost:5173 and press Ctrl+Shift+R.

Changes: stock input labels include (kg) in add crop, edit crop and assisted crop forms. Password, confirm password, password reset and admin password inputs get an eye button. Press again to hide; each field is independent. Eye buttons work with keyboard focus and do not submit forms. Accessible show/hide labels currently use English. Stock stays whole kilograms; this patch does not introduce fractional quantities.

This installer changes only public/app.js and public/style.css after checking compatibility. It backs up both files, detects repeat runs, and does not change credentials, database, verification rules or API routes. You must first resolve any existing missing-file/build errors. An update to older app.js after this patch may remove these UI changes; rerun the installer if needed.

A shared reviewer workflow and evaluated price forecasting model are proposals, not included in this UI update.
