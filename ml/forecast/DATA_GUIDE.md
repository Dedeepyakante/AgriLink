# Historical mandi data required

The trainer needs real historical observations. A current-day API response is not a historical training dataset.

Default scope: Andhra Pradesh; Tomato, Onion, Potato. These defaults are editable in config.json. There is no claim that a sufficiently complete dataset for these exact crops has already been obtained.

Preferred: 12–24 months of observations, with at least 180 calendar days per market/variety/grade series. The chronological 70/15/15 split must produce at least 100 training, 20 validation and 20 test targets per selected crop. Seasonal conclusions need coverage across seasons; the minimum row checks alone do not establish research quality.

## Where to obtain data

Use official historical reports or a documented historical export from AGMARKNET / state agricultural marketing services:
- https://agmarknet.gov.in/
- https://www.data.gov.in/catalog/current-daily-price-various-commodities-various-markets-mandi
- https://services.india.gov.in/service/detail/check-prices-of-commodities-in-andhra-pradesh

The current daily data.gov.in resource does not by itself supply months of observations. Use a date-range historical export where the official service provides it. Download access and formats can differ. If an export is unavailable, obtain a historical dataset with documented provenance and permission, or collect new daily reports over time. Never treat manually invented rows or generated test fixtures as real history. This package does not bypass sign-in, CAPTCHA, licensing or restricted interfaces.

In this session, direct access to the AGMARKNET historical service returned HTTP 403. No real historical file, trained real-data model or accuracy result is included. The next input needed is your historical CSV.

## Required CSV columns

state,district,market,commodity,variety,grade,arrival_date,modal_price

Required: state, market, commodity, variety, arrival_date (or date), modal_price.
District and grade are optional and become "Not specified" when the entire column is absent. If present, complete them; do not mix differently graded produce under blank labels.
Dates must be YYYY-MM-DD or DD/MM/YYYY. Column names are case-insensitive; spaces are converted to underscores.

Supply every input file in the same price unit. The training command requires --price-unit quintal or --price-unit kg. For quintals the trainer divides by 100. It does not infer units from the magnitude of a number.

The included CSV_TEMPLATE.csv contains headers only. It is not a dataset.

Duplicate rows for the same date and series with the same price are deduplicated and counted. Conflicting prices stop training; resolve them using the original source. Different varieties/grades are not averaged together. Invalid dates, future reports, non-positive prices or inconsistent min/modal/max prices stop training. No missing target dates are filled or interpolated.

## Selecting a market and variety

One series per crop is selected based only on coverage before the training cutoff. Ties use the stable group ordering. Inspect the selected markets in the report before interpreting them as your intended study population.

To fix a market in config.json, use the series object, for example:

"series": {
  "Tomato": {"market": "EXACT MARKET NAME FROM YOUR CSV", "variety": "EXACT VARIETY"},
  "Onion": {"market": "EXACT MARKET NAME FROM YOUR CSV"},
  "Potato": {"market": "EXACT MARKET NAME FROM YOUR CSV"}
}

These placeholders are not actual markets. A district or grade can also be specified. Do not select a different series just because its test accuracy is better. If Potato has insufficient coverage, choose another crop in config.json based on data availability before evaluating models, and document the change.
