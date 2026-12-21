const fs = require('fs');
const c = fs.readFileSync('public/languages.js', 'utf8');

// The languages.js uses a pattern where each pack ends with specific keys.
// We'll inject into each pack using a unique last-key anchor pattern.
// Each non-English pack ends with the last few entries before its closing brace.
// Strategy: find each pack and inject new keys before its closing brace.

const lvKeys = {
  te: {
    "Official-source land verification": "అధికారిక-మూల భూమి ధృవీకరణ",
    "These checks are separate from your seller-approval decision. A matching record on an official portal does not automatically grant a verified-farmer or government-verified badge.": "ఈ తనిఖీలు మీ విక్రేత-ఆమోద నిర్ణయంతో విడిగా ఉంటాయి. అధికారిక పోర్టల్‌లో సరిపోలే రికార్డు స్వయంచాలకంగా ధృవీకరించబడిన-రైతు లేదా ప్రభుత్వ-ధృవీకరణ బ్యాడ్జ్‌ను ఇవ్వదు.",
    "OCR document check:": "OCR పత్రం తనిఖీ:",
    "See Free document check panel": "ఉచిత పత్రం తనిఖీ ప్యానెల్ చూడండి",
    "Official-source check:": "అధికారిక-మూల తనిఖీ:",
    "Land details": "భూమి వివరాలు",
    "Official source guidance": "అధికారిక మూల మార్గదర్శకత",
    "Check history": "తనిఖీ చరిత్ర",
    "Land location": "భూమి స్థానం",
    "State": "రాష్ట్రం",
    "Select state": "రాష్ట్రం ఎంచుకోండి",
    "District": "జిల్లా",
    "Taluk / Mandal": "తాలూకా / మండలం",
    "Village": "గ్రామం",
    "Village name as on record": "రికార్డులో ఉన్న గ్రామం పేరు",
    "Survey / plot number": "సర్వే / ప్లాట్ నంబర్",
    "Subdivision": "ఉప-విభాగం",
    "Type of document uploaded": "అప్‌లోడ్ చేసిన పత్రం రకం",
    "Select document type": "పత్రం రకం ఎంచుకోండి",
    "Land record (Adangal / Patta / 7-12)": "భూమి రికార్డు (అడంగల్ / పట్టా / 7-12)",
    "Agricultural lease agreement": "వ్యవసాయ కౌలు ఒప్పందం",
    "Cultivation certificate": "సాగు ధృవీకరణ పత్రం",
    "CCRC (Andhra Pradesh cultivator certificate)": "CCRC (ఆంధ్ర ప్రదేశ్ సాగుదారు ధృవీకరణ పత్రం)",
    "Other evidence": "ఇతర ఆధారాలు",
    "Lease start date": "కౌలు ప్రారంభ తేదీ",
    "Lease end date": "కౌలు ముగింపు తేదీ",
    "Registration number": "నమోదు నంబర్",
    "Registration year": "నమోదు సంవత్సరం",
    "Sub-Registrar Office (SRO)": "సబ్-రిజిస్ట్రార్ కార్యాలయం",
    "e-Stamp certificate number": "ఇ-స్టాంప్ సర్టిఫికెట్ నంబర్",
    "Save land details": "భూమి వివరాలు సేవ్ చేయండి",
    "Save my findings": "నా ఫలితాలు సేవ్ చేయండి",
    "Open official website": "అధికారిక వెబ్‌సైట్ తెరవండి",
    "Record what you found on the official portal": "అధికారిక పోర్టల్‌లో మీరు కనుగొన్నది నమోదు చేయండి",
    "Recorded holder / owner name (as shown on portal)": "నమోదైన హోల్డర్ / యజమాని పేరు (పోర్టల్‌లో చూపినట్లు)",
    "Village (as shown on portal)": "గ్రామం (పోర్టల్‌లో చూపినట్లు)",
    "Survey number (as shown on portal)": "సర్వే నంబర్ (పోర్టల్‌లో చూపినట్లు)",
    "Area (as shown on portal)": "విస్తీర్ణం (పోర్టల్‌లో చూపినట్లు)",
    "Land classification (as shown on portal)": "భూమి వర్గీకరణ (పోర్టల్‌లో చూపినట్లు)",
    "Your findings": "మీ ఫలితాలు",
    "Record found and details match my submission": "రికార్డు కనుగొనబడింది మరియు వివరాలు నా సమర్పణతో సరిపోతున్నాయి",
    "Record found but details differ from my submission": "రికార్డు కనుగొనబడింది కానీ వివరాలు నా సమర్పణతో భిన్నంగా ఉన్నాయి",
    "Record not found or I could not complete the check": "రికార్డు కనుగొనబడలేదు లేదా నేను తనిఖీ పూర్తి చేయలేకపోయాను",
    "No official-source checks recorded yet.": "ఇంకా అధికారిక-మూల తనిఖీలు నమోదు కాలేదు.",
    "Official record matched": "అధికారిక రికార్డు సరిపోయింది",
    "Official-source mismatch": "అధికారిక-మూల వ్యత్యాసం",
    "Unable to confirm \u2014 additional evidence needed": "నిర్ధారించలేకపోయాను \u2014 అదనపు ఆధారాలు అవసరం",
    "Official-source check pending": "అధికారిక-మూల తనిఖీ పెండింగ్‌లో ఉంది",
    "Not checked": "తనిఖీ చేయలేదు",
    "Meebhoomi (Andhra Pradesh)": "మీభూమి (ఆంధ్ర ప్రదేశ్)",
    "Bhu Bharati (Telangana)": "భూభారతి (తెలంగాణ)",
    "Meebhoomi, Bhu Bharati, Tamil Nadu e-Services, MahaBhumi and NGDRS are government portals. No automated API connection exists. You must check these portals manually and enter the values you find.": "మీభూమి, భూభారతి, తమిళనాడు ఇ-సర్వీసులు, మహాభూమి మరియు NGDRS ప్రభుత్వ పోర్టల్‌లు. స్వయంచాలక API కనెక్షన్ లేదు. మీరు ఈ పోర్టల్‌లను మాన్యువల్‌గా తనిఖీ చేసి కనుగొన్న విలువలను నమోదు చేయాలి.",
    "land_verify_unavailable": "భూమి ధృవీకరణ సేవ తాత్కాలికంగా అందుబాటులో లేదు. దయచేసి మళ్ళీ ప్రయత్నించండి.",
    "Optional": "ఐచ్ఛికం"
  },
  hi: {
    "Official-source land verification": "आधिकारिक-स्रोत भूमि सत्यापन",
    "These checks are separate from your seller-approval decision. A matching record on an official portal does not automatically grant a verified-farmer or government-verified badge.": "ये जांचें आपके विक्रेता-अनुमोदन निर्णय से अलग हैं। किसी आधिकारिक पोर्टल पर मिलता रिकॉर्ड स्वचालित रूप से सत्यापित-किसान या सरकारी-सत्यापित बैज नहीं देता।",
    "OCR document check:": "OCR दस्तावेज़ जांच:",
    "See Free document check panel": "मुफ़्त दस्तावेज़ जांच पैनल देखें",
    "Official-source check:": "आधिकारिक-स्रोत जांच:",
    "Land details": "भूमि विवरण",
    "Official source guidance": "आधिकारिक स्रोत मार्गदर्शन",
    "Check history": "जांच इतिहास",
    "Land location": "भूमि स्थान",
    "State": "राज्य",
    "Select state": "राज्य चुनें",
    "District": "जिला",
    "Taluk / Mandal": "तालुक / मंडल",
    "Village": "गांव",
    "Village name as on record": "रिकॉर्ड में दर्ज गांव का नाम",
    "Survey / plot number": "सर्वे / प्लॉट नंबर",
    "Subdivision": "उपखंड",
    "Type of document uploaded": "अपलोड किए गए दस्तावेज़ का प्रकार",
    "Select document type": "दस्तावेज़ प्रकार चुनें",
    "Land record (Adangal / Patta / 7-12)": "भूमि रिकॉर्ड (अडंगल / पट्टा / 7-12)",
    "Agricultural lease agreement": "कृषि पट्टा समझौता",
    "Cultivation certificate": "खेती प्रमाण पत्र",
    "CCRC (Andhra Pradesh cultivator certificate)": "CCRC (आंध्र प्रदेश कृषक प्रमाण पत्र)",
    "Other evidence": "अन्य साक्ष्य",
    "Lease start date": "पट्टा प्रारंभ तिथि",
    "Lease end date": "पट्टा समाप्ति तिथि",
    "Registration number": "पंजीकरण संख्या",
    "Registration year": "पंजीकरण वर्ष",
    "Sub-Registrar Office (SRO)": "उप-पंजीयक कार्यालय",
    "e-Stamp certificate number": "ई-स्टाम्प प्रमाण पत्र संख्या",
    "Save land details": "भूमि विवरण सहेजें",
    "Save my findings": "मेरे निष्कर्ष सहेजें",
    "Open official website": "आधिकारिक वेबसाइट खोलें",
    "Record what you found on the official portal": "आधिकारिक पोर्टल पर जो मिला उसे दर्ज करें",
    "Recorded holder / owner name (as shown on portal)": "दर्ज धारक / स्वामी का नाम (पोर्टल पर दिखाए अनुसार)",
    "Village (as shown on portal)": "गांव (पोर्टल पर दिखाए अनुसार)",
    "Survey number (as shown on portal)": "सर्वे नंबर (पोर्टल पर दिखाए अनुसार)",
    "Area (as shown on portal)": "क्षेत्र (पोर्टल पर दिखाए अनुसार)",
    "Land classification (as shown on portal)": "भूमि वर्गीकरण (पोर्टल पर दिखाए अनुसार)",
    "Your findings": "आपके निष्कर्ष",
    "Record found and details match my submission": "रिकॉर्ड मिला और विवरण मेरे सबमिशन से मेल खाता है",
    "Record found but details differ from my submission": "रिकॉर्ड मिला लेकिन विवरण मेरे सबमिशन से अलग है",
    "Record not found or I could not complete the check": "रिकॉर्ड नहीं मिला या मैं जांच पूरी नहीं कर सका",
    "No official-source checks recorded yet.": "अभी तक कोई आधिकारिक-स्रोत जांच दर्ज नहीं हुई।",
    "Official record matched": "आधिकारिक रिकॉर्ड मिला",
    "Official-source mismatch": "आधिकारिक-स्रोत विसंगति",
    "Unable to confirm \u2014 additional evidence needed": "पुष्टि नहीं हो सकी \u2014 अतिरिक्त साक्ष्य आवश्यक",
    "Official-source check pending": "आधिकारिक-स्रोत जांच लंबित",
    "Not checked": "जांच नहीं हुई",
    "Meebhoomi (Andhra Pradesh)": "मीभूमि (आंध्र प्रदेश)",
    "Bhu Bharati (Telangana)": "भू भारती (तेलंगाना)",
    "Meebhoomi, Bhu Bharati, Tamil Nadu e-Services, MahaBhumi and NGDRS are government portals. No automated API connection exists. You must check these portals manually and enter the values you find.": "मीभूमि, भू भारती, तमिलनाडु ई-सेवाएं, महाभूमि और NGDRS सरकारी पोर्टल हैं। कोई स्वचालित API कनेक्शन नहीं है। आपको इन पोर्टलों की मैन्युअल जांच करनी होगी और जो मिले वह दर्ज करना होगा।",
    "land_verify_unavailable": "भूमि सत्यापन सेवा अस्थायी रूप से अनुपलब्ध है। कृपया पुनः प्रयास करें।",
    "Optional": "वैकल्पिक"
  },
  ta: {
    "Official-source land verification": "அதிகாரப்பூர்வ-மூல நில சரிபார்ப்பு",
    "Land details": "நில விவரங்கள்",
    "Official source guidance": "அதிகாரப்பூர்வ மூல வழிகாட்டுதல்",
    "Check history": "சரிபார்ப்பு வரலாறு",
    "State": "மாநிலம்",
    "District": "மாவட்டம்",
    "Village": "கிராமம்",
    "Survey / plot number": "சர்வே / மனை எண்",
    "Land record (Adangal / Patta / 7-12)": "நில பதிவு (அடங்கல் / பட்டா / 7-12)",
    "Agricultural lease agreement": "விவசாய குத்தகை ஒப்பந்தம்",
    "Official record matched": "அதிகாரப்பூர்வ பதிவு பொருந்தியது",
    "Official-source mismatch": "அதிகாரப்பூர்வ-மூல பொருந்தாமை",
    "Not checked": "சரிபார்க்கப்படவில்லை",
    "e-Services (Tamil Nadu)": "ஈ-சேவைகள் (தமிழ்நாடு)",
    "land_verify_unavailable": "நில சரிபார்ப்பு சேவை தற்காலிகமாக கிடைக்கவில்லை. மீண்டும் முயற்சிக்கவும்.",
    "Optional": "விருப்பத்தேர்வு"
  },
  mr: {
    "Official-source land verification": "अधिकृत-स्रोत जमीन पडताळणी",
    "Land details": "जमीन तपशील",
    "Official source guidance": "अधिकृत स्रोत मार्गदर्शन",
    "Check history": "तपासणी इतिहास",
    "State": "राज्य",
    "District": "जिल्हा",
    "Village": "गाव",
    "Survey / plot number": "सर्व्हे / भूखंड क्रमांक",
    "Land record (Adangal / Patta / 7-12)": "जमीन नोंद (7/12 उतारा)",
    "Agricultural lease agreement": "कृषी भाडेपट्टा करार",
    "Official record matched": "अधिकृत नोंद जुळली",
    "Official-source mismatch": "अधिकृत-स्रोत जुळत नाही",
    "Not checked": "तपासलेले नाही",
    "MahaBhumi / Bhulekh (Maharashtra)": "महाभूमी / भूलेख (महाराष्ट्र)",
    "land_verify_unavailable": "जमीन पडताळणी सेवा तात्पुरती अनुपलब्ध आहे. कृपया पुन्हा प्रयत्न करा.",
    "Optional": "पर्यायी"
  }
};

const f = 'public/languages.js';
let content = fs.readFileSync(f, 'utf8');

// For each language pack, find its last key and insert before closing brace
// Each pack ends with a pattern like:  "Random Forest": "..."  (translated)
// But many packs may not have that key. So we find the pack's closing brace
// by looking for the pattern:  },\n  "XX": { or the final };\n at end.

const langCodes = Object.keys(lvKeys);
for (const lang of langCodes) {
  const packStart = content.indexOf('"' + lang + '":');
  if (packStart < 0) { console.log('Pack ' + lang + ' not found'); continue; }
  
  // Find the next top-level pack opener after this pack's start
  // Top-level packs look like:  "XX": {  at the start of the packs object
  const packOpener = /^\s+"[a-z]{2,4}":\s*\{/gm;
  packOpener.lastIndex = packStart + 5;
  const nextMatch = packOpener.exec(content);
  const packEnd = nextMatch ? nextMatch.index : content.lastIndexOf('}');
  
  // Find the last } inside this pack range
  const packSlice = content.slice(packStart, packEnd);
  const lastKeyMatch = packSlice.match(/"[^"]+"\s*:\s*"[^"]*"\s*\n\s*\}/);
  if (!lastKeyMatch) { console.log('No closing pattern in ' + lang); continue; }
  
  // Build injection string
  const keys = lvKeys[lang];
  let injection = '';
  for (const [k, v] of Object.entries(keys)) {
    injection += ',\n    "' + k.replace(/"/g, '\\"') + '": "' + v.replace(/"/g, '\\"') + '"';
  }
  
  // Find the actual last key position and insert before the closing }
  const lastKeyPos = packSlice.lastIndexOf('"');
  // Find the closing " of last value, then find next }
  const closeQuote = packSlice.indexOf('"', lastKeyPos);
  const closeBrace = packSlice.indexOf('}', closeQuote > 0 ? closeQuote : lastKeyPos);
  
  const insertAt = packStart + closeBrace;
  content = content.slice(0, insertAt) + injection + '\n  ' + content.slice(insertAt);
  console.log('Injected ' + Object.keys(keys).length + ' keys into ' + lang);
}

fs.writeFileSync(f, content);
console.log('Done');
