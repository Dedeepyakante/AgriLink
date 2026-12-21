# Interface translation provenance

AgriLink release 20261016-all-languages1 bundles English plus Assamese, Bengali, Bodo, Dogri, Gujarati, Hindi, Kannada, Kashmiri, Konkani, Maithili, Malayalam, Manipuri (Bengali script), Marathi, Nepali, Odia, Punjabi (Gurmukhi), Sanskrit, Santali (Ol Chiki), Sindhi (Arabic script), Tamil, Telugu and Urdu.

Existing translations were retained. Missing entries were generated offline with the MIT-licensed IndicTrans2 English-to-Indic distilled 200M model, using the ONNX int8 conversion at https://huggingface.co/TigreGotico/indictrans2-en-indic-dist-200M-onnx, revision 4c9aeb9ed0d5917b04b1bb542e03726e5b1ce27e. Upstream: https://github.com/ai4bharat/IndicTrans2. IndicTransToolkit handled language-specific preprocessing and postprocessing. Only static text is shipped; model weights and translation runtime are not required by AgriLink.

These new entries are machine translations, not certified human translations. Automated tests check key coverage, language switching, document/forecast states and preservation of original data. They do not establish native fluency or legal equivalence. Review translations with fluent speakers before production use.

To add interface text, add its English key and a non-empty entry to every pack in public/languages.js, use t(key) at rendering time, then run node scripts/check-translations.mjs. Do not translate identifiers, CSS classes, API enum values, or user/document data. The stored voice-call language is independent of the interface language; this update does not expand the telephone provider's supported speech languages.
