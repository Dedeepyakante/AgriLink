// Expanded field extraction for Indian land/cultivation documents.
// Uses contextual regex matching instead of strict line-by-line "label: value" only.
// Preserves names and identifiers in original script. Never copies unverified supplied claims.

// Known label patterns for line-by-line extraction (existing approach)
const fields = {
    owner_names: [
        'owner name', 'owner', 'landowner', 'landowner name',
        'pattadar name', 'pattadar', 'pattedar', 'khatedar name', 'khatedar',
        'adangal owner', 'rights holder', 'title holder', 'land holder', 'land owner', 'proprietor',
        // Telugu
        '\u0c2a\u0c1f\u0c4d\u0c1f\u0c3e\u0c26\u0c3e\u0c30\u0c41 \u0c2a\u0c47\u0c30\u0c41', '\u0c2a\u0c1f\u0c4d\u0c1f\u0c3e\u0c26\u0c3e\u0c30\u0c41', '\u0c2d\u0c42 \u0c2f\u0c1c\u0c2e\u0c3e\u0c28\u0c3f \u0c2a\u0c47\u0c30\u0c41', '\u0c2f\u0c1c\u0c2e\u0c3e\u0c28\u0c3f \u0c2a\u0c47\u0c30\u0c41',
        '\u0c2d\u0c42\u0c2e\u0c3f \u0c38\u0c4d\u0c35\u0c3e\u0c2e\u0c3f \u0c2a\u0c47\u0c30\u0c41', '\u0c38\u0c4d\u0c35\u0c02\u0c24 \u0c30\u0c48\u0c24\u0c41 \u0c2a\u0c47\u0c30\u0c41', '\u0c38\u0c4d\u0c35\u0c02\u0c24 \u0c30\u0c48\u0c24\u0c41',
        '\u0c39\u0c15\u0c4d\u0c15\u0c41\u0c26\u0c3e\u0c30\u0c41 \u0c2a\u0c47\u0c30\u0c41', '\u0c39\u0c15\u0c4d\u0c15\u0c41\u0c26\u0c3e\u0c30\u0c41',
        // Hindi
        '\u092d\u0942\u092e\u093f \u0938\u094d\u0935\u093e\u092e\u0940 \u0915\u093e \u0928\u093e\u092e', '\u092e\u093e\u0932\u093f\u0915 \u0915\u093e \u0928\u093e\u092e', '\u0916\u093e\u0924\u0947\u0926\u093e\u0930 \u0915\u093e \u0928\u093e\u092e', '\u0916\u093e\u0924\u0947\u0926\u093e\u0930',
        '\u092d\u0942-\u0938\u094d\u0935\u093e\u092e\u0940', '\u092d\u0942\u0938\u094d\u0935\u093e\u092e\u0940',
    ],
    tenant_names: [
        'tenant name', 'tenant', 'lessee name', 'lessee',
        'lease holder', 'cultivating tenant', 'agreement holder',
        '\u0c15\u0c4c\u0c32\u0c41\u0c26\u0c3e\u0c30\u0c41 \u0c2a\u0c47\u0c30\u0c41', '\u0c15\u0c4c\u0c32\u0c41\u0c26\u0c3e\u0c30\u0c41', '\u0c15\u0c4c\u0c32\u0c41 \u0c30\u0c48\u0c24\u0c41 \u0c2a\u0c47\u0c30\u0c41', '\u0c15\u0c4c\u0c32\u0c41 \u0c30\u0c48\u0c24\u0c41',
        '\u0c2a\u0c1f\u0c4d\u0c1f\u0c3e \u0c2a\u0c4a\u0c02\u0c26\u0c3f\u0c28\u0c35\u0c3e\u0c30\u0c3f \u0c2a\u0c47\u0c30\u0c41',
        '\u092a\u091f\u094d\u091f\u0947\u0926\u093e\u0930 \u0915\u093e \u0928\u093e\u092e', '\u092a\u091f\u094d\u091f\u0947\u0926\u093e\u0930', '\u0915\u093f\u0930\u093e\u092f\u0947\u0926\u093e\u0930', '\u0915\u093e\u0936\u094d\u0924\u0915\u093e\u0930',
    ],
    cultivator_names: [
        'cultivator name', 'cultivator', 'farmer name', 'farmer',
        'actual cultivator', 'person in possession', 'cultivating person', 'applicant name', 'applicant',
        '\u0c38\u0c3e\u0c17\u0c41\u0c26\u0c3e\u0c30\u0c41 \u0c2a\u0c47\u0c30\u0c41', '\u0c38\u0c3e\u0c17\u0c41\u0c26\u0c3e\u0c30\u0c41', '\u0c30\u0c48\u0c24\u0c41 \u0c2a\u0c47\u0c30\u0c41', '\u0c30\u0c48\u0c24\u0c41',
        '\u0c26\u0c3e\u0c16\u0c32\u0c41\u0c26\u0c3e\u0c30\u0c41 \u0c2a\u0c47\u0c30\u0c41', '\u0c38\u0c3e\u0c17\u0c41 \u0c1a\u0c47\u0c38\u0c47 \u0c35\u0c4d\u0c2f\u0c15\u0c4d\u0c24\u0c3f',
        '\u0915\u0943\u0937\u0915 \u0915\u093e \u0928\u093e\u092e', '\u0915\u093f\u0938\u093e\u0928 \u0915\u093e \u0928\u093e\u092e', '\u0915\u0943\u0937\u0915', '\u0915\u093f\u0938\u093e\u0928',
        '\u0915\u093e\u0936\u094d\u0924\u0915\u093e\u0930 \u0915\u093e \u0928\u093e\u092e', '\u0935\u093e\u0938\u094d\u0924\u0935\u093f\u0915 \u0915\u093e\u0936\u094d\u0924\u0915\u093e\u0930',
    ],
    plot_references: [
        'plot reference', 'survey number', 'survey no.', 'survey no', 'survey no:',
        'plot number', 'plot no.', 'plot no', 'plot no:',
        'khasra number', 'khasra no', 'khasra no.', 'khasra',
        'dag number', 'dag no', 'khata number', 'khata no',
        'land parcel', 'parcel number', 'parcel no',
        'sub-division no', 'sub division', 'subdivision no',
        'field number', 'field no', 'sy no', 'sy. no',
        '\u0c38\u0c30\u0c4d\u0c35\u0c47 \u0c28\u0c02\u0c2c\u0c30\u0c4d', '\u0c38\u0c30\u0c4d\u0c35\u0c47 \u0c38\u0c02\u0c16\u0c4d\u0c2f', '\u0c38\u0c30\u0c4d\u0c35\u0c47 \u0c28\u0c46\u0c02', '\u0c38\u0c30\u0c4d\u0c35\u0c47 \u0c28\u0c46',
        '\u0c16\u0c3e\u0c24\u0c3e \u0c28\u0c02\u0c2c\u0c30\u0c4d', '\u0c16\u0c3e\u0c24\u0c3e \u0c38\u0c02\u0c16\u0c4d\u0c2f', '\u0c09\u0c2a \u0c35\u0c3f\u0c2d\u0c3e\u0c17\u0c02 \u0c28\u0c02\u0c2c\u0c30\u0c4d',
        '\u0c26\u0c3e\u0c17\u0c4d \u0c28\u0c02\u0c2c\u0c30\u0c4d', '\u0c16\u0c38\u0c30\u0c3e \u0c28\u0c02\u0c2c\u0c30\u0c4d',
        '\u0916\u0938\u0930\u093e \u0938\u0902\u0916\u094d\u092f\u093e', '\u0916\u0938\u0930\u093e \u0928\u0902\u092c\u0930', '\u0938\u0930\u094d\u0935\u0947 \u0928\u0902\u092c\u0930', '\u0938\u0930\u094d\u0935\u0947 \u0938\u0902\u0916\u094d\u092f\u093e',
        '\u092d\u0942\u0916\u0923\u094d\u0921 \u0938\u0902\u0916\u094d\u092f\u093e', '\u092a\u094d\u0932\u0949\u091f \u0928\u0902\u092c\u0930', '\u0916\u093e\u0924\u093e \u0938\u0902\u0916\u094d\u092f\u093e', '\u0916\u093e\u0924\u093e \u0928\u0902\u092c\u0930',
        '\u0926\u093e\u0917 \u0938\u0902\u0916\u094d\u092f\u093e',
    ],
    seasons: [
        'crop season', 'season', 'growing season', 'agricultural season',
        'kharif', 'rabi', 'zaid',
        '\u0c2a\u0c02\u0c1f \u0c15\u0c3e\u0c32\u0c02', '\u0c2a\u0c02\u0c1f \u0c38\u0c40\u0c1c\u0c28\u0c4d', '\u0c16\u0c30\u0c40\u0c2b\u0c4d', '\u0c30\u0c2c\u0c40',
        '\u092b\u0938\u0932 \u092e\u094c\u0938\u092e', '\u0916\u0930\u0940\u092b', '\u0930\u092c\u0940', '\u091c\u093e\u092f\u0926',
    ],
    crops: [
        'crop name', 'crop', 'crop grown', 'crop cultivated', 'crop type', 'commodity', 'produce',
        '\u0c2a\u0c02\u0c1f \u0c2a\u0c47\u0c30\u0c41', '\u0c2a\u0c02\u0c1f', '\u0c2a\u0c02\u0c21\u0c3f\u0c02\u0c1a\u0c3f\u0c28 \u0c2a\u0c02\u0c1f',
        '\u092b\u0938\u0932 \u0915\u093e \u0928\u093e\u092e', '\u092b\u0938\u0932', '\u0909\u0917\u093e\u0908 \u0917\u0908 \u092b\u0938\u0932',
    ],
    lease_start: [
        'lease start date', 'lease start', 'commencement date', 'agreement start',
        'from date', 'valid from', 'lease from',
        '\u0c15\u0c4c\u0c32\u0c41 \u0c2a\u0c4d\u0c30\u0c3e\u0c30\u0c02\u0c2d \u0c24\u0c47\u0c26\u0c40', '\u0c12\u0c2a\u0c4d\u0c2a\u0c02\u0c26\u0c02 \u0c2a\u0c4d\u0c30\u0c3e\u0c30\u0c02\u0c2d \u0c24\u0c47\u0c26\u0c40',
        '\u092a\u091f\u094d\u091f\u093e \u092a\u094d\u0930\u093e\u0930\u0902\u092d \u0924\u093f\u0925\u093f', '\u092a\u091f\u094d\u091f\u0947 \u0915\u0940 \u0936\u0941\u0930\u0941\u0906\u0924',
    ],
    lease_end: [
        'lease end date', 'lease end', 'expiry date', 'expiration date',
        'agreement end', 'to date', 'valid to', 'valid till', 'lease to', 'lease till',
        '\u0c15\u0c4c\u0c32\u0c41 \u0c2e\u0c41\u0c17\u0c3f\u0c02\u0c2a\u0c41 \u0c24\u0c47\u0c26\u0c40', '\u0c12\u0c2a\u0c4d\u0c2a\u0c02\u0c26\u0c02 \u0c2e\u0c41\u0c17\u0c3f\u0c02\u0c2a\u0c41 \u0c24\u0c47\u0c26\u0c40',
        '\u092a\u091f\u094d\u091f\u093e \u0938\u092e\u093e\u092a\u094d\u0924\u093f \u0924\u093f\u0925\u093f', '\u092a\u091f\u094d\u091f\u0947 \u0915\u0940 \u0938\u092e\u093e\u092a\u094d\u0924\u093f',
    ],
};
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Try to parse Indian date formats: DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, DD.MM.YYYY
function parseDate(s) {
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) { const d = `${iso[1]}-${iso[2]}-${iso[3]}`; if (Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d) return d; }
    const dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{4})$/);
    if (dmy) { const d = `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`; if (Number.isFinite(Date.parse(d)) && new Date(d).toISOString().slice(0, 10) === d) return d; }
    return null;
}

// Contextual extraction: patterns that search for known structures anywhere in full text
function extractContextual(text, result) {
    const full = text.normalize('NFKC');

    // --- AP CCRC (Crop Cultivator Rights Card) ---
    // Pattern: "సాగు హక్కు పత్రం" or "CCRC"
    if (/\u0c38\u0c3e\u0c17\u0c41 \u0c39\u0c15\u0c4d\u0c15\u0c41 \u0c2a\u0c24\u0c4d\u0c30\u0c02|CCRC|crop cultivat\w+ rights/i.test(full)) {
        result.document_type = 'cultivation_report';
    }

    // --- AP Pattadar Passbook / Pahani / 1B ---
    if (/\u0c2a\u0c1f\u0c4d\u0c1f\u0c3e\u0c26\u0c3e\u0c30\u0c41 \u0c2a\u0c3e\u0c38\u0c41|\u0c2a\u0c39\u0c23\u0c3f|pahani|pattadar passbook|1B\s/i.test(full)) {
        if (result.document_type === 'other') result.document_type = 'land_record';
    }

    // --- District (English) ---
    const distEn = full.match(/district\s*[:=\-]?\s*([A-Za-z][A-Za-z .]+)/i);
    if (distEn) addIfNew(result, 'districts', distEn[1].trim());

    const distTe = full.match(/\u0c1c\u0c3f\u0c32\u0c4d\u0c32\u0c3e\s*[:=\-]?\s*([\u0c00-\u0c7f\u200c\u200dA-Za-z\s]+?)(?:\n|$)/);
    if (distTe) addIfNew(result, 'districts', distTe[1].replace(/[\u200c\u200d]/g, '').trim());
    if (distTe) addIfNew(result, 'districts', distTe[1].trim());

    // --- Mandal (Telugu: మండలం) ---
    const mandalTe = full.match(/\u0c2e\u0c02\u0c21\u0c32\u0c02\s*[:=\-]?\s*([\u0c00-\u0c7f\s]+?)(?:\n|$|\u0c17\u0c4d\u0c30\u0c3e\u0c2e\u0c2e\u0c41)/);
    if (mandalTe) addIfNew(result, 'mandals', mandalTe[1].trim());

    // --- Mandal/Taluka (Hindi: तहसील / मंडल) ---
    const mandalHi = full.match(/(?:\u0924\u0939\u0938\u0940\u0932|\u092e\u0902\u0921\u0932)\s*[:=\-]?\s*([\u0900-\u097f\s]+?)(?:\n|$)/);
    if (mandalHi) addIfNew(result, 'mandals', mandalHi[1].trim());

    // --- Village (English) ---
    const villEn = full.match(/village\s*[:=\-]?\s*([A-Za-z][A-Za-z .]+)/i);
    if (villEn) addIfNew(result, 'villages', villEn[1].trim());

    const villTe = full.match(/\u0c17\u0c4d\u0c30\u0c3e\u0c2e(?:\u0c2e\u0c41|\u0c02)?\s*[:=]\s*([\u0c00-\u0c7f\u200c\u200d\s]{2,50})(?:\n|$)/);
    if (villTe) addIfNew(result, 'villages', villTe[1].replace(/[\u200c\u200d]/g, '').trim());
    if (villTe) addIfNew(result, 'villages', villTe[1].trim());

    // --- Village (Hindi: ग्राम / गांव) ---
    const villHi = full.match(/(?:\u0917\u094d\u0930\u093e\u092e|\u0917\u093e\u0902\u0935)\s*[:=\-]?\s*([\u0900-\u097f\s]+?)(?:\n|$)/);
    if (villHi) addIfNew(result, 'villages', villHi[1].trim());

    // --- State (Telugu: ఆంధ్రప్రదేశ్, తెలంగాణ) ---
    if (/\u0c06\u0c02\u0c27\u0c4d\u0c30\u0c2a\u0c4d\u0c30\u0c26\u0c47\u0c36\u0c4d|andhra\s*pradesh/i.test(full)) addIfNew(result, 'states', 'Andhra Pradesh');
    if (/\u0c24\u0c46\u0c32\u0c02\u0c17\u0c3e\u0c23|telangana/i.test(full)) addIfNew(result, 'states', 'Telangana');
    if (/\u0924\u092e\u093f\u0932\u0928\u093e\u0921\u0941|tamil\s*nadu/i.test(full)) addIfNew(result, 'states', 'Tamil Nadu');
    if (/\u092e\u0939\u093e\u0930\u093e\u0937\u094d\u091f\u094d\u0930|maharashtra/i.test(full)) addIfNew(result, 'states', 'Maharashtra');
    if (/\u0915\u0930\u094d\u0928\u093e\u091f\u0915|karnataka/i.test(full)) addIfNew(result, 'states', 'Karnataka');

    // --- Owner name from CCRC pattern: "భూ యజమానికి" context ---
    // Pattern: "శ్రీ/శ్రీమతి/కు. <name> S/o/D/o <parent>" followed by "చిరునామా ... (భూ యజమానికి)"
    const ownerCCRC = full.match(/\u0c36\u0c4d\u0c30\u0c47?(?:\u0c38\u0c4d\u0c24\u0c47)?\u0c2e\u0c24\u0c3f\/?\u0c15\u0c41\.?\s*([^\n(]{3,80})\s*(?:S\/[oO]\/D\/[oO]|s\/o|d\/o|S\/O|D\/O)\s*([^\n(]{2,60})\s*\u0c1a\u0c3f\u0c30\u0c41\u0c28\u0c3e\u0c2e\u0c3e\s*[^\n]*?\(\s*\u0c2d\u0c42\s*\n?\u0c2f\u0c1c\u0c2e\u0c3e\u0c28\u0c3f\u0c15\u0c3f\s*\)/s);
    if (ownerCCRC) addIfNew(result, 'owner_names', ownerCCRC[1].trim());

    // --- Cultivator from CCRC: "(సాగుదారు)" context ---
    const cultCCRC = full.match(/\u0c36\u0c4d\u0c30\u0c40\/?\u0c36\u0c4d\u0c30\u0c40\u0c2e\u0c24\u0c3f\/?\u0c15\u0c41\.?\s*([^\n(]{3,80})\s*(?:S\/[oO]\/D\/[oO]|s\/o|d\/o|S\/O|D\/O)\s*([^\n(]{2,60})\s*\n?\s*\(\u0c38\u0c3e\u0c17\u0c41\u0c26\u0c3e\u0c30\u0c41\)/s);
    if (cultCCRC) addIfNew(result, 'cultivator_names', cultCCRC[1].trim());

    // --- More flexible: any "S/o" or "D/o" pattern near "భూ యజమానికి" ---
    const ownerGeneric = full.match(/(?:\u0c2d\u0c42\s*\n?\u0c2f\u0c1c\u0c2e\u0c3e\u0c28\u0c3f\u0c15\u0c3f)[^]*?(?:\u0c36\u0c4d\u0c30\u0c40|\u0c36\u0c4d\u0c30\u0c47\u0c38\u0c4d\u0c24\u0c47\u0c2e\u0c24\u0c3f)\/?\u0c15\u0c41\.?\s*([^\n(]{3,80})/s);
    // Don't use this unless ownerCCRC failed - too generic

    // --- Cultivator name: extract any name followed by "(సాగుదారు)" ---
    const cultAny = full.match(/([A-Za-z][A-Za-z .\-]+)\s*(?:S\/[oO]\/D\/[oO]|s\/o|d\/o|S\/O|D\/O)\s*([A-Za-z][A-Za-z .]+)\s*\n?\s*\(\u0c38\u0c3e\u0c17\u0c41\u0c26\u0c3e\u0c30\u0c41\)/s);
    if (cultAny) addIfNew(result, 'cultivator_names', cultAny[1].trim());

    // --- Telugu owner in CCRC flowing text ---
    // Match: "(భూ\nయజమానికి)" preceded by name with "చిరునామా"
    const ownerFlow = full.match(/([\u0c00-\u0c7f][^\n(]{2,80})\s*(?:S\/[oO]\/D\/[oO]|s\/o|d\/o)\s*[^\n(]{2,60}\s*\u0c1a\u0c3f\u0c30\u0c41\u0c28\u0c3e\u0c2e\u0c3e\s*[^\n]*?\(\s*\u0c2d\u0c42\s*\n?\u0c2f\u0c1c\u0c2e\u0c3e\u0c28\u0c3f\u0c15\u0c3f\s*\)/s);
    if (ownerFlow && result.owner_names.length === 0) addIfNew(result, 'owner_names', ownerFlow[1].replace(/^[\u0c36\u0c4d\u0c30\u0c40\u0c2e\u0c24\u0c3f\/\u0c15\u0c41.\s]+/, '').trim());

 // --- Telugu owner: <name> ... చిరునామా ... (భూ యజమానికి) ---
 const ownerTeLand = full.match(/([\u0c00-\u0c7f][\u0c00-\u0c7f\s]{2,60})\s+(?:\d\/\d|S\/[oO]|s\/o|d\/o)[^\n]*\u0c1a\u0c3f\u0c30\u0c41\u0c28\u0c3e\u0c2e\u0c3e[^]*?\(\s*\u0c2d\u0c42\s*\n?\u0c2f\u0c1c\u0c2e\u0c3e\u0c28\u0c3f\u0c15\u0c3f\s*\)/s);
 if (ownerTeLand && result.owner_names.length === 0) addIfNew(result, 'owner_names', ownerTeLand[1].replace(/^[\u0c36\u0c4d\u0c30\u0c40\u0c2e\u0c24\u0c3f\/\u0c15\u0c41\.\s]+/, '').trim());

    // --- Dates from text: (DD-MM-YYYY) pattern ---
    const dateMatches = [...full.matchAll(/\(?\s*(\d{1,2}[\-\/\.]\d{1,2}[\-\/\.]\d{4})\s*\)?/g)];
    const dates = [];
    for (const dm of dateMatches) {
        const parsed = parseDate(dm[1]);
        if (parsed) dates.push(parsed);
    }
    if (dates.length) result.dates_found = dates;

    // --- నుండి...వరకు (from...to) date pattern ---
    const teluguDateRange = full.match(/\(\s*(\d{1,2}[\-\/\.]\d{1,2}[\-\/\.]\d{4})\s*\)\s*\u0c28\u0c41\u0c02\u0c21\u0c3f\s*\n?\s*\(\s*(\d{1,2}[\-\/\.]\d{1,2}[\-\/\.]\d{4})\s*\)\s*\u0c35\u0c30\u0c15\u0c41/s);
    if (teluguDateRange) {
        const start = parseDate(teluguDateRange[1]);
        const end = parseDate(teluguDateRange[2]);
        if (start) result.lease_start = start;
        if (end) result.lease_end = end;
    }

    // --- Duration: "కాలపరిమితి" (period/validity) ---
    const durationTe = full.match(/\u0c15\u0c3e\u0c32\u0c2a\u0c30\u0c3f\u0c2e\u0c3f\u0c24\u0c3f\s*[:=\-]?\s*(\d+)\s*\u0c28\u0c46\u0c32\u0c32\u0c41/);
    if (durationTe) addIfNew(result, 'notes', `Duration: ${durationTe[1]} months`);

    // --- Survey/Plot number patterns in text ---
    // Pattern: digit/digit (e.g., 123/4A, 7/12)
    const surveyNums = full.match(/(?:survey|sy|s\.?\s*no|plot|khasra|dag|khata|\u0c38\u0c30\u0c4d\u0c35\u0c47|\u0c16\u0c3e\u0c24\u0c3e|\u0916\u0938\u0930\u093e)\s*(?:no\.?|number|#)?\s*[:=\-]?\s*(\d+(?:[\/\-]\d+[A-Za-z]?)*)/gi);
    if (surveyNums) {
        for (const m of surveyNums) {
            const num = m.match(/(\d+(?:[\/\-]\d+[A-Za-z]?)*)\s*$/);
            if (num && num[1].length <= 20) addIfNew(result, 'plot_references', num[1]);
        }
    }

    // --- Area patterns ---
    const areaEn = full.match(/(\d+(?:\.\d+)?)\s*(?:acres?|hectares?|guntas?|cents?)/gi);
    if (areaEn) {
        for (const m of areaEn) addIfNew(result, 'areas', m.trim());
    }
    // Telugu: ఎకరాలు, హెక్టార్లు, గుంటలు
    const areaTe = full.match(/(\d+(?:\.\d+)?)\s*(?:\u0c0e\u0c15\u0c30\u0c3e\u0c32\u0c41|\u0c39\u0c46\u0c15\u0c4d\u0c1f\u0c3e\u0c30\u0c4d\u0c32\u0c41|\u0c17\u0c41\u0c02\u0c1f\u0c32\u0c41)/gi);
    if (areaTe) {
        for (const m of areaTe) addIfNew(result, 'areas', m.trim());
    }

    // --- Numeric identifier (Aadhaar-like 12-digit or 10-digit mobile) ---
    // Flag if found, but do NOT extract the actual number for privacy
    if (/\u0c06\u0c27\u0c3e\u0c30\u0c4d|aadhaar|aadhar/i.test(full)) {
        addIfNew(result, 'notes', 'Aadhaar reference found in document.');
    }

    // --- English name extraction from S/o D/o patterns ---
    const soDoMatches = [...full.matchAll(/([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)\s+(?:S\/[oO]\/D\/[oO]|s\/o|d\/o|S\/O|D\/O|W\/O|w\/o)\s+([A-Z][a-z]+(?:\s+[A-Z][a-z]+)*)/g)];
    for (const m of soDoMatches) {
        // Check context to determine if owner or cultivator
        const idx = m.index || 0;
      const beforeCtx = full.substring(Math.max(0, idx - 80), idx);
      const afterCtx = full.substring(idx + m[0].length, Math.min(full.length, idx + m[0].length + 120));
      // Check AFTER context first (closest role indicator wins)
      if (/\u0c38\u0c3e\u0c17\u0c41\u0c26\u0c3e\u0c30\u0c41|cultivator|farmer|lessee|tenant/si.test(afterCtx)) {
       addIfNew(result, 'cultivator_names', m[1].trim());
      } else if (/\u0c2d\u0c42\s*\n?\u0c2f\u0c1c\u0c2e\u0c3e\u0c28\u0c3f|owner|landlord|lessor/si.test(afterCtx)) {
       addIfNew(result, 'owner_names', m[1].trim());

        }
    }

    // --- కాల వ్యవధి / lease period text ---
    const periodText = full.match(/(\d+)\s*(?:\u0c28\u0c46\u0c32\u0c32\u0c41|months?|years?|\u0c38\u0c02\u0c35\u0c24\u0c4d\u0c38\u0c30\u0c3e\u0c32\u0c41)/i);
    if (periodText) {
        const unit = /\u0c28\u0c46\u0c32\u0c32\u0c41|months?/i.test(periodText[0]) ? 'months' : 'years';
        addIfNew(result, 'notes', `Lease period: ${periodText[1]} ${unit}`);
    }

    // --- ఒప్పందం (agreement) keyword ---
    if (/\u0c12\u0c2a\u0c4d\u0c2a\u0c02\u0c26\u0c02|agreement|memorandum/i.test(full)) {
        if (result.document_type === 'other') result.document_type = 'lease';
    }
}

function addIfNew(result, field, value) {
    if (!value || value.length < 2) return;
    // Clean common OCR artefacts
    value = value.replace(/[\u200c\u200d]/g, '').replace(/^\s*[.:=\-]+\s*/, '').replace(/\s*[.:=\-]+\s*$/, '').trim();
    if (!value) return;
    if (!result[field]) result[field] = [];
    if (Array.isArray(result[field]) && !result[field].includes(value) && result[field].length < 30) {
        result[field].push(value);
    }
}

export function extractFields(text, confidence) {
    const lines = String(text).normalize('NFKC').split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const result = {
        readability: lines.join('').length < 20 ? 'unreadable' : confidence < 70 ? 'partial' : 'readable',
        document_type: 'other',
        owner_names: [], tenant_names: [], cultivator_names: [],
        plot_references: [], lp_numbers: [], khata_numbers: [], seasons: [], crops: [],
        lease_start: null, lease_end: null,
        districts: [], mandals: [], villages: [], states: [], areas: [],
        notes: []
    };

    // 1) Line-by-line label:value extraction (existing approach)
    const titles = lines.slice(0, 8).join(' ').toLowerCase();
    if (/cultivation (report|certificate|evidence)|\u0c38\u0c3e\u0c17\u0c41 \u0c27\u0c43\u0c35\u0c40\u0c15\u0c30\u0c23|\u0c38\u0c3e\u0c17\u0c41 \u0c38\u0c3e\u0c15\u0c4d\u0c37\u0c4d\u0c2f\u0c2e\u0c41|\u0916\u0947\u0924\u0940 \u092a\u094d\u0930\u092e\u093e\u0923/.test(titles)) result.document_type = 'cultivation_report';
    else if (/lease (agreement|deed|document)|tenancy agreement|\u0c15\u0c4c\u0c32\u0c41 (\u0c12\u0c2a\u0c4d\u0c2a\u0c02\u0c26\u0c02|\u0c2a\u0c24\u0c4d\u0c30\u0c02)|\u092a\u091f\u094d\u091f\u093e (\u0938\u092e\u091d\u094c\u0924\u093e|\u0905\u0928\u0941\u092c\u0902\u0927)/.test(titles)) result.document_type = 'lease';
    else if (/land record|record of rights|pattadar passbook|adangal|pahani|\u0c2a\u0c1f\u0c4d\u0c1f\u0c3e\u0c26\u0c3e\u0c30\u0c41 \u0c2a\u0c3e\u0c38\u0c41|\u0c05\u0c21\u0c02\u0c17\u0c32\u0c4d|\u0c2d\u0c42\u0c2e\u0c3f \u0c30\u0c3f\u0c15\u0c3e\u0c30\u0c4d\u0c21\u0c41|\u092d\u0942\u092e\u093f \u0905\u092d\u093f\u0932\u0947\u0916|khata|khatauni|7\/12|jamabandi|fard/.test(titles)) result.document_type = 'land_record';
    else if (/aadhaar|\u0c06\u0c27\u0c3e\u0c30\u0c4d|\u0906\u0927\u093e\u0930|identity card|voter id|pan card/.test(titles)) result.document_type = 'identity_only';

    for (const [field, labels] of Object.entries(fields)) {
        const re = new RegExp('^(?:' + labels.sort((a, b) => b.length - a.length).map(esc).join('|') + ')(?:\\s*[::=]\\s*|\\s+)(.{1,200})$', 'iu');
        for (const line of lines) {
            const m = line.match(re);
            if (!m) continue;
            const value = m[1].trim();
            if (/names$/.test(field) && (/\d/.test(value) || value.length > 100 || /[:=]/.test(value))) continue;
            if (field.startsWith('lease_')) { const parsed = parseDate(value); if (parsed) result[field] = parsed; }
            else if (!result[field].includes(value) && result[field].length < 30) result[field].push(value);
        }
    }

    // 2) Contextual extraction on full text (new approach for Indian docs)
    extractContextual(text, result);

    // Keep labelled parcel and account identifiers separate for comparison.
    for (const [field, pattern] of [
        ['lp_numbers', /(?:\bLP\s*(?:number|no\.?|నంబర్|నెంబర్|సంఖ్య))\s*[:=]?\s*(\d[\dA-Za-z/.-]*)/giu],
        ['khata_numbers', /(?:\bkhata\s*(?:number|no\.?)|ఖాతా\s*(?:నంబర్|నెంబర్|సంఖ్య))\s*[:=]?\s*(\d[\dA-Za-z/.-]*)/giu]
    ]) {
        for (const match of text.matchAll(pattern)) {
            if (!result[field].includes(match[1])) result[field].push(match[1]);
        }
    }

    // 3) Standard notes
    result.notes.push('Local OCR reads printed English, Telugu and Hindi. Unrecognized layouts or unclear text may leave details missing.');
    if (confidence < 70) result.notes.push('Some text was unclear. Upload a clearer scan before relying on these matches.');
    return result;
}
