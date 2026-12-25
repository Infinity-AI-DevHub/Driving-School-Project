-- Replace the seeded scan cards with individually redrawn signs and localized captions.

START TRANSACTION;

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "Crossroads ahead",
    "explanation": "",
    "sign": "source-sign-1-001.webp"
  },
  {
    "title": "Staggered junction ahead, first road on the left",
    "explanation": "",
    "sign": "source-sign-1-002.webp"
  },
  {
    "title": "Staggered junction ahead, first road on the right",
    "explanation": "",
    "sign": "source-sign-1-003.webp"
  },
  {
    "title": "T-junction ahead",
    "explanation": "",
    "sign": "source-sign-1-004.webp"
  },
  {
    "title": "Narrow bridge ahead",
    "explanation": "",
    "sign": "source-sign-1-005.webp"
  },
  {
    "title": "Traffic merges from the right ahead",
    "explanation": "",
    "sign": "source-sign-1-006.webp"
  },
  {
    "title": "Traffic merges from the left ahead",
    "explanation": "",
    "sign": "source-sign-1-007.webp"
  },
  {
    "title": "Y-junction ahead",
    "explanation": "",
    "sign": "source-sign-1-008.webp"
  },
  {
    "title": "Left bend ahead",
    "explanation": "",
    "sign": "source-sign-1-009.webp"
  },
  {
    "title": "Right bend ahead",
    "explanation": "",
    "sign": "source-sign-1-010.webp"
  },
  {
    "title": "Double bend ahead, first to the left",
    "explanation": "",
    "sign": "source-sign-1-011.webp"
  },
  {
    "title": "Double bend ahead, first to the right",
    "explanation": "",
    "sign": "source-sign-1-012.webp"
  },
  {
    "title": "Right hairpin bend ahead",
    "explanation": "",
    "sign": "source-sign-1-013.webp"
  },
  {
    "title": "Left hairpin bend ahead",
    "explanation": "",
    "sign": "source-sign-1-014.webp"
  },
  {
    "title": "Dual carriageway ends ahead",
    "explanation": "",
    "sign": "source-sign-1-015.webp"
  },
  {
    "title": "Road narrows ahead",
    "explanation": "",
    "sign": "source-sign-1-016.webp"
  },
  {
    "title": "Gated railway crossing ahead",
    "explanation": "",
    "sign": "source-sign-2-017.webp"
  },
  {
    "title": "Unprotected railway crossing ahead",
    "explanation": "",
    "sign": "source-sign-2-018.webp"
  },
  {
    "title": "Bus lane ahead",
    "explanation": "",
    "sign": "source-sign-2-019.webp"
  },
  {
    "title": "Cycle lane ahead",
    "explanation": "",
    "sign": "source-sign-2-020.webp"
  },
  {
    "title": "Cyclists cross ahead",
    "explanation": "",
    "sign": "source-sign-2-021.webp"
  },
  {
    "title": "Cattle or other animals may cross ahead",
    "explanation": "",
    "sign": "source-sign-2-022.webp"
  },
  {
    "title": "Road slopes down to a body of water ahead",
    "explanation": "",
    "sign": "source-sign-2-023.webp"
  },
  {
    "title": "Stop ahead",
    "explanation": "",
    "sign": "source-sign-2-024.webp"
  },
  {
    "title": "Give way ahead",
    "explanation": "",
    "sign": "source-sign-2-025.webp"
  },
  {
    "title": "Roundabout ahead",
    "explanation": "",
    "sign": "source-sign-2-026.webp"
  },
  {
    "title": "Traffic lights ahead",
    "explanation": "",
    "sign": "source-sign-2-027.webp"
  },
  {
    "title": "Steep descent ahead",
    "explanation": "",
    "sign": "source-sign-2-028.webp"
  },
  {
    "title": "Steep ascent ahead",
    "explanation": "",
    "sign": "source-sign-2-029.webp"
  },
  {
    "title": "Slippery road ahead",
    "explanation": "",
    "sign": "source-sign-2-030.webp"
  },
  {
    "title": "Falling rocks ahead",
    "explanation": "",
    "sign": "source-sign-2-031.webp"
  },
  {
    "title": "Pedestrian crossing ahead",
    "explanation": "",
    "sign": "source-sign-2-032.webp"
  },
  {
    "title": "Children crossing ahead",
    "explanation": "",
    "sign": "source-sign-3-033.webp"
  },
  {
    "title": "Road works ahead",
    "explanation": "",
    "sign": "source-sign-3-034.webp"
  },
  {
    "title": "Speed hump",
    "explanation": "",
    "sign": "source-sign-7-090.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 113 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 4
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-13-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-13-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-13-3.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[3].sign')) = 'pdf-reference-13-4.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "එකිනෙක හරහා ගමන් කරන මාර්ගය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-001.webp"
  },
  {
    "title": "පළමුවෙනි පැති මාර්ගය වම්පැත්තට විහිදෙන විසම සන්ධිය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-002.webp"
  },
  {
    "title": "පළමුවෙනි පැති මාර්ගය දකුණු පැත්තට විහිදෙන විසම සන්ධිය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-003.webp"
  },
  {
    "title": "T හැඩැති මංසන්ධිය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-004.webp"
  },
  {
    "title": "පටු පාලම ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-005.webp"
  },
  {
    "title": "දකුණු පැත්තෙන් රථ වාහන ප්‍රධාන මාර්ගයට එක්වන සන්ධිය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-006.webp"
  },
  {
    "title": "වම් පැත්තෙන් රථ වාහන ප්‍රධාන මාර්ගයට එක්වන සන්ධිය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-007.webp"
  },
  {
    "title": "Y හැඩැති මංසන්ධිය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-008.webp"
  },
  {
    "title": "වම් පැත්තට වංගුව ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-009.webp"
  },
  {
    "title": "දකුණු පැත්තට වංගුව ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-010.webp"
  },
  {
    "title": "වම් පැත්තට ද්විත්ව වංගුව ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-011.webp"
  },
  {
    "title": "දකුණු පැත්තට ද්විත්ව වංගුව ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-012.webp"
  },
  {
    "title": "දකුණු පැත්තට වැලමිට වංගුව ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-013.webp"
  },
  {
    "title": "වම් පැත්තට වැලමිට වංගුව ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-014.webp"
  },
  {
    "title": "ද්විත්ව රථ මාර්ගය අවසානය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-1-015.webp"
  },
  {
    "title": "ඉදිරියෙනි මාර්ගය පටුය",
    "explanation": "",
    "sign": "source-sign-1-016.webp"
  },
  {
    "title": "ගේට්ටුව සහිත දුම්රිය හරස් මාර්ගය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-017.webp"
  },
  {
    "title": "ආරක්ෂා කර නොමැති දුම්රිය හරස් මාර්ගය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-018.webp"
  },
  {
    "title": "බස් රථ ධාවන තීරුව ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-019.webp"
  },
  {
    "title": "පාපැදි ධාවන තීරුව ඉදිරියෙන්",
    "explanation": "",
    "sign": "source-sign-2-020.webp"
  },
  {
    "title": "පාපැදිකරුවන් මාරුවන ස්ථානය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-021.webp"
  },
  {
    "title": "ගවයන් හෝ වෙනත් සතුන් මාර්ගය හරහා ගමන් කිරීමට ඉඩ ඇති ස්ථානය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-022.webp"
  },
  {
    "title": "මාර්ගය පැත්තකින් පිහිටි ජලාශයකට බැවුම් වන ස්ථානය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-023.webp"
  },
  {
    "title": "ඉදිරියෙන් නවතිනු",
    "explanation": "",
    "sign": "source-sign-2-024.webp"
  },
  {
    "title": "ඉදිරියෙන් මාර්ගය ඉඩදෙනු",
    "explanation": "",
    "sign": "source-sign-2-025.webp"
  },
  {
    "title": "වට රවුම ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-026.webp"
  },
  {
    "title": "රථ වාහන ආලෝක සංඥා ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-027.webp"
  },
  {
    "title": "පහතට අවදානම් බෑවුම ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-028.webp"
  },
  {
    "title": "ඉහළට අවදානම් බෑවුම ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-029.webp"
  },
  {
    "title": "ලිස්සන සුළු මාර්ගය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-030.webp"
  },
  {
    "title": "ගල් පර්වත කැබලි වැටෙන ස්ථානය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-031.webp"
  },
  {
    "title": "පදිකයන් මාරුවන ස්ථානය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-2-032.webp"
  },
  {
    "title": "ළමයින් මාරුවන ස්ථානය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-3-033.webp"
  },
  {
    "title": "මිනිසුන් වැඩෙහි යෙදෙන ස්ථානය ඉදිරියෙනි",
    "explanation": "",
    "sign": "source-sign-3-034.webp"
  },
  {
    "title": "(බම්පර්) වේග බාධා",
    "explanation": "",
    "sign": "source-sign-7-090.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 313 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 4
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-13-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-13-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-13-3.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[3].sign')) = 'pdf-reference-13-4.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "குறுக்குச் சந்தி முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-001.webp"
  },
  {
    "title": "முதலாவது கிளை வீதி இடப்புறமாக உள்ள மாறுபட்ட சந்தி முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-002.webp"
  },
  {
    "title": "முதலாவது கிளை வீதி வலப்புறமாக உள்ள மாறுபட்ட சந்தி முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-003.webp"
  },
  {
    "title": "T வடிவச் சந்தி முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-004.webp"
  },
  {
    "title": "குறுகிய பாலம் முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-005.webp"
  },
  {
    "title": "வலப்புறத்திலிருந்து வாகனங்கள் பிரதான வீதியில் இணையும் சந்தி முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-006.webp"
  },
  {
    "title": "இடப்புறத்திலிருந்து வாகனங்கள் பிரதான வீதியில் இணையும் சந்தி முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-007.webp"
  },
  {
    "title": "Y வடிவச் சந்தி முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-008.webp"
  },
  {
    "title": "இடப்புற வளைவு முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-009.webp"
  },
  {
    "title": "வலப்புற வளைவு முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-010.webp"
  },
  {
    "title": "முதல் வளைவு இடப்புறமாக உள்ள இரட்டை வளைவு முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-011.webp"
  },
  {
    "title": "முதல் வளைவு வலப்புறமாக உள்ள இரட்டை வளைவு முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-012.webp"
  },
  {
    "title": "வலப்புறக் கொண்டை ஊசி வளைவு முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-013.webp"
  },
  {
    "title": "இடப்புறக் கொண்டை ஊசி வளைவு முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-014.webp"
  },
  {
    "title": "இரட்டை வண்டிப்பாதையின் முடிவு முன்னால்",
    "explanation": "",
    "sign": "source-sign-1-015.webp"
  },
  {
    "title": "வீதி முன்னால் குறுகுகிறது",
    "explanation": "",
    "sign": "source-sign-1-016.webp"
  },
  {
    "title": "கதவுள்ள புகையிரதக் கடவை முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-017.webp"
  },
  {
    "title": "பாதுகாப்பற்ற புகையிரதக் கடவை முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-018.webp"
  },
  {
    "title": "பேருந்து வழித்தடம் முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-019.webp"
  },
  {
    "title": "மிதிவண்டி வழித்தடம் முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-020.webp"
  },
  {
    "title": "மிதிவண்டி ஓட்டுநர்கள் கடக்கும் இடம் முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-021.webp"
  },
  {
    "title": "மாடுகள் அல்லது பிற விலங்குகள் வீதியைக் கடக்கக்கூடிய இடம் முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-022.webp"
  },
  {
    "title": "வீதியோர நீர்நிலையை நோக்கிச் சரிவு முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-023.webp"
  },
  {
    "title": "முன்னால் நிறுத்துக",
    "explanation": "",
    "sign": "source-sign-2-024.webp"
  },
  {
    "title": "முன்னால் வழி விடுக",
    "explanation": "",
    "sign": "source-sign-2-025.webp"
  },
  {
    "title": "சுற்றுவட்டம் முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-026.webp"
  },
  {
    "title": "போக்குவரத்து விளக்குகள் முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-027.webp"
  },
  {
    "title": "செங்குத்தான இறக்கம் முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-028.webp"
  },
  {
    "title": "செங்குத்தான ஏற்றம் முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-029.webp"
  },
  {
    "title": "வழுக்கும் வீதி முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-030.webp"
  },
  {
    "title": "பாறைத் துண்டுகள் விழும் இடம் முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-031.webp"
  },
  {
    "title": "பாதசாரிக் கடவை முன்னால்",
    "explanation": "",
    "sign": "source-sign-2-032.webp"
  },
  {
    "title": "சிறுவர்கள் கடக்கும் இடம் முன்னால்",
    "explanation": "",
    "sign": "source-sign-3-033.webp"
  },
  {
    "title": "வீதிப் பணிகள் முன்னால்",
    "explanation": "",
    "sign": "source-sign-3-034.webp"
  },
  {
    "title": "வேகத்தடை",
    "explanation": "",
    "sign": "source-sign-7-090.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 513 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 4
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-13-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-13-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-13-3.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[3].sign')) = 'pdf-reference-13-4.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "Road closed to traffic in both directions",
    "explanation": "",
    "sign": "source-sign-3-035.webp"
  },
  {
    "title": "No entry. Vehicles may approach from the opposite direction.",
    "explanation": "",
    "sign": "source-sign-3-036.webp"
  },
  {
    "title": "No overtaking",
    "explanation": "",
    "sign": "source-sign-3-037.webp"
  },
  {
    "title": "No left turn",
    "explanation": "",
    "sign": "source-sign-3-038.webp"
  },
  {
    "title": "No right turn",
    "explanation": "",
    "sign": "source-sign-3-039.webp"
  },
  {
    "title": "No U-turn",
    "explanation": "",
    "sign": "source-sign-3-040.webp"
  },
  {
    "title": "Goods vehicles must not overtake",
    "explanation": "",
    "sign": "source-sign-3-041.webp"
  },
  {
    "title": "No sounding the horn",
    "explanation": "",
    "sign": "source-sign-3-042.webp"
  },
  {
    "title": "Road closed to lorries",
    "explanation": "",
    "sign": "source-sign-3-043.webp"
  },
  {
    "title": "Road closed to buses",
    "explanation": "",
    "sign": "source-sign-3-044.webp"
  },
  {
    "title": "Road closed to all vehicles",
    "explanation": "",
    "sign": "source-sign-3-045.webp"
  },
  {
    "title": "No parking",
    "explanation": "",
    "sign": "source-sign-4-046.webp"
  },
  {
    "title": "No stopping or loading",
    "explanation": "",
    "sign": "source-sign-4-047.webp"
  },
  {
    "title": "No parking on odd dates",
    "explanation": "",
    "sign": "source-sign-4-048.webp"
  },
  {
    "title": "No parking on even dates",
    "explanation": "",
    "sign": "source-sign-4-049.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 114 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 2
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-14-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-14-2.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "මාර්ගය වසා ඇත (මෙම මාර්ගයේ ඇතුල් වීම සහ විරුද්ධ දිසාවේ සිට පැමිණීමද තහනමිය)",
    "explanation": "",
    "sign": "source-sign-3-035.webp"
  },
  {
    "title": "ඇතුළුවීම තහනම් (මෙයින් අදහස් කරන්නේ ඇතුළුවීම තහනම් වුවද විරුද්ධ දිසාවේ සිට එන වාහනවලට පැමිණිය හැකි බවය)",
    "explanation": "",
    "sign": "source-sign-3-036.webp"
  },
  {
    "title": "වාහන ඉස්සරකිරීම තහනම්",
    "explanation": "",
    "sign": "source-sign-3-037.webp"
  },
  {
    "title": "වම් පැත්තට හැරවීම තහනම්",
    "explanation": "",
    "sign": "source-sign-3-038.webp"
  },
  {
    "title": "දකුණු පැත්තට හැරවීම තහනම්",
    "explanation": "",
    "sign": "source-sign-3-039.webp"
  },
  {
    "title": "U හැඩයට සිටින සේ හැරවීම තහනම්",
    "explanation": "",
    "sign": "source-sign-3-040.webp"
  },
  {
    "title": "බඩු පැටවූ වාහන ඉස්සර කිරීම තහනම්",
    "explanation": "",
    "sign": "source-sign-3-041.webp"
  },
  {
    "title": "නලා ශබ්ද කිරීම තහනම්",
    "explanation": "",
    "sign": "source-sign-3-042.webp"
  },
  {
    "title": "ලොරි රථ සඳහා මාර්ගය වසා ඇත",
    "explanation": "",
    "sign": "source-sign-3-043.webp"
  },
  {
    "title": "බස් රථ සඳහා මාර්ගය වසා ඇත",
    "explanation": "",
    "sign": "source-sign-3-044.webp"
  },
  {
    "title": "සියළුම වාහන සඳහා මාර්ගය වසා ඇත",
    "explanation": "",
    "sign": "source-sign-3-045.webp"
  },
  {
    "title": "වාහන නවතා තැබීම තහනම්",
    "explanation": "",
    "sign": "source-sign-4-046.webp"
  },
  {
    "title": "වාහන නැවැත්වීම සහ පැටවීම තහනම්",
    "explanation": "",
    "sign": "source-sign-4-047.webp"
  },
  {
    "title": "ඔත්තේ දිනවල වාහන නැවැත්වීම තහනම්",
    "explanation": "",
    "sign": "source-sign-4-048.webp"
  },
  {
    "title": "ඉරට්ටේ දිනවල වාහන නැවැත්වීම තහනම්",
    "explanation": "",
    "sign": "source-sign-4-049.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 314 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 2
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-14-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-14-2.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "இரு திசைகளிலும் போக்குவரத்துக்கு வீதி மூடப்பட்டுள்ளது",
    "explanation": "",
    "sign": "source-sign-3-035.webp"
  },
  {
    "title": "நுழையத் தடை. எதிர்த்திசையிலிருந்து வாகனங்கள் வரலாம்.",
    "explanation": "",
    "sign": "source-sign-3-036.webp"
  },
  {
    "title": "முந்திச் செல்லத் தடை",
    "explanation": "",
    "sign": "source-sign-3-037.webp"
  },
  {
    "title": "இடப்புறம் திரும்பத் தடை",
    "explanation": "",
    "sign": "source-sign-3-038.webp"
  },
  {
    "title": "வலப்புறம் திரும்பத் தடை",
    "explanation": "",
    "sign": "source-sign-3-039.webp"
  },
  {
    "title": "U வடிவில் திரும்பத் தடை",
    "explanation": "",
    "sign": "source-sign-3-040.webp"
  },
  {
    "title": "சரக்கு வாகனங்கள் முந்திச் செல்லத் தடை",
    "explanation": "",
    "sign": "source-sign-3-041.webp"
  },
  {
    "title": "ஒலிப்பானைப் பயன்படுத்தத் தடை",
    "explanation": "",
    "sign": "source-sign-3-042.webp"
  },
  {
    "title": "சரக்குந்துகளுக்கு வீதி மூடப்பட்டுள்ளது",
    "explanation": "",
    "sign": "source-sign-3-043.webp"
  },
  {
    "title": "பேருந்துகளுக்கு வீதி மூடப்பட்டுள்ளது",
    "explanation": "",
    "sign": "source-sign-3-044.webp"
  },
  {
    "title": "அனைத்து வாகனங்களுக்கும் வீதி மூடப்பட்டுள்ளது",
    "explanation": "",
    "sign": "source-sign-3-045.webp"
  },
  {
    "title": "வாகனங்களை நிறுத்தி வைக்கத் தடை",
    "explanation": "",
    "sign": "source-sign-4-046.webp"
  },
  {
    "title": "நிறுத்தவும் ஏற்றவும் தடை",
    "explanation": "",
    "sign": "source-sign-4-047.webp"
  },
  {
    "title": "ஒற்றைப்படைத் தேதிகளில் வாகனங்களை நிறுத்தத் தடை",
    "explanation": "",
    "sign": "source-sign-4-048.webp"
  },
  {
    "title": "இரட்டைப்படைத் தேதிகளில் வாகனங்களை நிறுத்தத் தடை",
    "explanation": "",
    "sign": "source-sign-4-049.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 514 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 2
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-14-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-14-2.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "Give way",
    "explanation": "",
    "sign": "source-sign-4-056.webp"
  },
  {
    "title": "Stop",
    "explanation": "",
    "sign": "source-sign-4-057.webp"
  },
  {
    "title": "Unprotected railway crossing",
    "explanation": "",
    "sign": "source-sign-4-058.webp"
  },
  {
    "title": "Priority road",
    "explanation": "",
    "sign": "source-sign-5-059.webp"
  },
  {
    "title": "End of priority",
    "explanation": "",
    "sign": "source-sign-5-060.webp"
  },
  {
    "title": "Give priority to oncoming traffic",
    "explanation": "",
    "sign": "source-sign-5-061.webp"
  },
  {
    "title": "Priority over oncoming traffic",
    "explanation": "",
    "sign": "source-sign-5-062.webp"
  },
  {
    "title": "Turn left",
    "explanation": "",
    "sign": "source-sign-5-063.webp"
  },
  {
    "title": "Turn right",
    "explanation": "",
    "sign": "source-sign-5-064.webp"
  },
  {
    "title": "Go straight ahead",
    "explanation": "",
    "sign": "source-sign-5-065.webp"
  },
  {
    "title": "Compulsory roundabout",
    "explanation": "",
    "sign": "source-sign-5-066.webp"
  },
  {
    "title": "Turn left ahead",
    "explanation": "",
    "sign": "source-sign-5-067.webp"
  },
  {
    "title": "Turn right ahead",
    "explanation": "",
    "sign": "source-sign-5-068.webp"
  },
  {
    "title": "Pass on the left",
    "explanation": "",
    "sign": "source-sign-5-069.webp"
  },
  {
    "title": "Pass on the right",
    "explanation": "",
    "sign": "source-sign-5-070.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 115 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 3
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-15-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-15-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-15-3.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "මාර්ගය ඉඩ දෙනු",
    "explanation": "",
    "sign": "source-sign-4-056.webp"
  },
  {
    "title": "නවතිනු",
    "explanation": "",
    "sign": "source-sign-4-057.webp"
  },
  {
    "title": "ආරක්ෂා කර නොමැති දුම්රිය හරස් මාර්ගය",
    "explanation": "",
    "sign": "source-sign-4-058.webp"
  },
  {
    "title": "ප්‍රමුඛතා මාර්ගය",
    "explanation": "",
    "sign": "source-sign-5-059.webp"
  },
  {
    "title": "ප්‍රමුඛතාවය අවසාන වේ",
    "explanation": "",
    "sign": "source-sign-5-060.webp"
  },
  {
    "title": "ඉදිරියෙන් එන වාහනවලට ප්‍රමුඛත්වය දිය යුතුය",
    "explanation": "",
    "sign": "source-sign-5-061.webp"
  },
  {
    "title": "ඉදිරියට යන වාහන වලට ප්‍රමුඛත්වය දිය යුතුය",
    "explanation": "",
    "sign": "source-sign-5-062.webp"
  },
  {
    "title": "වම් පැත්තට හැරවිය යුතුය",
    "explanation": "",
    "sign": "source-sign-5-063.webp"
  },
  {
    "title": "දකුණු පැත්තට හැරවිය යුතුය",
    "explanation": "",
    "sign": "source-sign-5-064.webp"
  },
  {
    "title": "කෙලින්ම ඉදිරියට ගමන් කළයුතුය",
    "explanation": "",
    "sign": "source-sign-5-065.webp"
  },
  {
    "title": "අනිවාර්ය වට රවුම",
    "explanation": "",
    "sign": "source-sign-5-066.webp"
  },
  {
    "title": "ඉදිරියෙන්ම වම් පැත්තට හැරවිය යුතුය",
    "explanation": "",
    "sign": "source-sign-5-067.webp"
  },
  {
    "title": "ඉදිරියෙන්ම දකුණු පැත්තට හැරවිය යුතුය",
    "explanation": "",
    "sign": "source-sign-5-068.webp"
  },
  {
    "title": "වම් පැත්තෙන් පසු කරන්න",
    "explanation": "",
    "sign": "source-sign-5-069.webp"
  },
  {
    "title": "දකුණු පැත්තෙන් පසු කරන්න",
    "explanation": "",
    "sign": "source-sign-5-070.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 315 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 3
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-15-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-15-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-15-3.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "வழி விடுக",
    "explanation": "",
    "sign": "source-sign-4-056.webp"
  },
  {
    "title": "நிறுத்துக",
    "explanation": "",
    "sign": "source-sign-4-057.webp"
  },
  {
    "title": "பாதுகாப்பற்ற புகையிரதக் கடவை",
    "explanation": "",
    "sign": "source-sign-4-058.webp"
  },
  {
    "title": "முன்னுரிமை வீதி",
    "explanation": "",
    "sign": "source-sign-5-059.webp"
  },
  {
    "title": "முன்னுரிமையின் முடிவு",
    "explanation": "",
    "sign": "source-sign-5-060.webp"
  },
  {
    "title": "எதிர்வரும் வாகனங்களுக்கு முன்னுரிமை கொடுக்க வேண்டும்",
    "explanation": "",
    "sign": "source-sign-5-061.webp"
  },
  {
    "title": "முன்னோக்கிச் செல்லும் வாகனங்களுக்கு முன்னுரிமை கொடுக்க வேண்டும்",
    "explanation": "",
    "sign": "source-sign-5-062.webp"
  },
  {
    "title": "இடப்புறம் திரும்ப வேண்டும்",
    "explanation": "",
    "sign": "source-sign-5-063.webp"
  },
  {
    "title": "வலப்புறம் திரும்ப வேண்டும்",
    "explanation": "",
    "sign": "source-sign-5-064.webp"
  },
  {
    "title": "நேராக முன்னோக்கிச் செல்ல வேண்டும்",
    "explanation": "",
    "sign": "source-sign-5-065.webp"
  },
  {
    "title": "கட்டாயச் சுற்றுவட்டம்",
    "explanation": "",
    "sign": "source-sign-5-066.webp"
  },
  {
    "title": "முன்னால் இடப்புறம் திரும்ப வேண்டும்",
    "explanation": "",
    "sign": "source-sign-5-067.webp"
  },
  {
    "title": "முன்னால் வலப்புறம் திரும்ப வேண்டும்",
    "explanation": "",
    "sign": "source-sign-5-068.webp"
  },
  {
    "title": "இடப்புறமாகக் கடந்து செல்லுங்கள்",
    "explanation": "",
    "sign": "source-sign-5-069.webp"
  },
  {
    "title": "வலப்புறமாகக் கடந்து செல்லுங்கள்",
    "explanation": "",
    "sign": "source-sign-5-070.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 515 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 3
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-15-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-15-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-15-3.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "Width limit",
    "explanation": "",
    "sign": "source-sign-4-050.webp"
  },
  {
    "title": "Height limit",
    "explanation": "",
    "sign": "source-sign-4-051.webp"
  },
  {
    "title": "Weight limit",
    "explanation": "",
    "sign": "source-sign-4-052.webp"
  },
  {
    "title": "Axle weight limit",
    "explanation": "",
    "sign": "source-sign-4-053.webp"
  },
  {
    "title": "Speed limit",
    "explanation": "",
    "sign": "source-sign-4-054.webp"
  },
  {
    "title": "End of speed limit",
    "explanation": "",
    "sign": "source-sign-4-055.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 116 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 1
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-16-1.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "පළල සීමාව",
    "explanation": "",
    "sign": "source-sign-4-050.webp"
  },
  {
    "title": "උස සීමාව",
    "explanation": "",
    "sign": "source-sign-4-051.webp"
  },
  {
    "title": "බර සීමාව",
    "explanation": "",
    "sign": "source-sign-4-052.webp"
  },
  {
    "title": "ඇක්සලයක් මත නියමිත බර සීමාව",
    "explanation": "",
    "sign": "source-sign-4-053.webp"
  },
  {
    "title": "වේග සීමාව",
    "explanation": "",
    "sign": "source-sign-4-054.webp"
  },
  {
    "title": "වේග සීමාවෙහි අවසානය",
    "explanation": "",
    "sign": "source-sign-4-055.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 316 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 1
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-16-1.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "அகல வரம்பு",
    "explanation": "",
    "sign": "source-sign-4-050.webp"
  },
  {
    "title": "உயர வரம்பு",
    "explanation": "",
    "sign": "source-sign-4-051.webp"
  },
  {
    "title": "நிறை வரம்பு",
    "explanation": "",
    "sign": "source-sign-4-052.webp"
  },
  {
    "title": "அச்சு நிறை வரம்பு",
    "explanation": "",
    "sign": "source-sign-4-053.webp"
  },
  {
    "title": "வேக வரம்பு",
    "explanation": "",
    "sign": "source-sign-4-054.webp"
  },
  {
    "title": "வேக வரம்பின் முடிவு",
    "explanation": "",
    "sign": "source-sign-4-055.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 516 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 1
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-16-1.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "Start or continuation of a cycle-only lane",
    "explanation": "",
    "sign": "source-sign-5-071.webp"
  },
  {
    "title": "End of cycle-only lane",
    "explanation": "",
    "sign": "source-sign-5-072.webp"
  },
  {
    "title": "Start or continuation of a bus-only lane",
    "explanation": "",
    "sign": "source-sign-5-073.webp"
  },
  {
    "title": "End of bus-only lane",
    "explanation": "",
    "sign": "source-sign-6-074.webp"
  },
  {
    "title": "Bus stop",
    "explanation": "",
    "sign": "source-sign-6-075.webp"
  },
  {
    "title": "One-way road",
    "explanation": "",
    "sign": "source-sign-6-076.webp"
  },
  {
    "title": "Hospital",
    "explanation": "",
    "sign": "source-sign-6-077.webp"
  },
  {
    "title": "Pedestrian crossing",
    "explanation": "",
    "sign": "source-sign-6-078.webp"
  },
  {
    "title": "Parking place",
    "explanation": "",
    "sign": "source-sign-6-079.webp"
  },
  {
    "title": "Start or continuation of a cycle and pedestrian lane",
    "explanation": "",
    "sign": "source-sign-6-080.webp"
  },
  {
    "title": "Expressway",
    "explanation": "",
    "sign": "source-sign-6-081.webp"
  },
  {
    "title": "End of expressway",
    "explanation": "",
    "sign": "source-sign-6-082.webp"
  },
  {
    "title": "End of cycle and pedestrian lane",
    "explanation": "",
    "sign": "source-sign-6-083.webp"
  },
  {
    "title": "Pedestrian-only road",
    "explanation": "",
    "sign": "source-sign-6-084.webp"
  },
  {
    "title": "Road for motor vehicles",
    "explanation": "",
    "sign": "source-sign-6-085.webp"
  },
  {
    "title": "End of road for motor vehicles",
    "explanation": "",
    "sign": "source-sign-6-086.webp"
  },
  {
    "title": "Parking reserved for persons with disabilities",
    "explanation": "",
    "sign": "source-sign-7-087.webp"
  },
  {
    "title": "Pedestrian underpass",
    "explanation": "",
    "sign": "source-sign-7-088.webp"
  },
  {
    "title": "Pedestrian overpass",
    "explanation": "",
    "sign": "source-sign-7-089.webp"
  },
  {
    "title": "Guidance board",
    "explanation": "",
    "sign": "source-sign-10-116.webp"
  },
  {
    "title": "Hazard board",
    "explanation": "The chevrons show which way to go when diverting from the normal route.",
    "sign": "source-sign-11-117.webp"
  },
  {
    "title": "Advance direction sign",
    "explanation": "",
    "sign": "source-sign-11-118.webp"
  },
  {
    "title": "Direction sign at a junction",
    "explanation": "",
    "sign": "source-sign-11-119.webp"
  },
  {
    "title": "Destination direction sign",
    "explanation": "",
    "sign": "source-sign-11-120.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 117 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 4
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-17-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-17-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-17-3.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[3].sign')) = 'pdf-reference-17-4.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "පාපැදි සඳහා පමණක් ඇති ධාවන තීරුව ආරම්භය හෝ ඉදිරියට පැවතීම",
    "explanation": "",
    "sign": "source-sign-5-071.webp"
  },
  {
    "title": "පාපැදි සඳහා පමණක් ඇති ධාවන තීරුව අවසානය",
    "explanation": "",
    "sign": "source-sign-5-072.webp"
  },
  {
    "title": "බස් රථ සඳහා පමණක් ඇති ධාවන තීරුව ආරම්භය හෝ ඉදිරියට පැවතීම",
    "explanation": "",
    "sign": "source-sign-5-073.webp"
  },
  {
    "title": "බස් රථ සඳහා පමණක් ඇති ධාවන තීරුව අවසානය",
    "explanation": "",
    "sign": "source-sign-6-074.webp"
  },
  {
    "title": "බස් රථ නැවතුම",
    "explanation": "",
    "sign": "source-sign-6-075.webp"
  },
  {
    "title": "තනි අතට ගමන් කරන මාර්ගය",
    "explanation": "",
    "sign": "source-sign-6-076.webp"
  },
  {
    "title": "රෝහල",
    "explanation": "",
    "sign": "source-sign-6-077.webp"
  },
  {
    "title": "පදිකයන් මාරුවන ස්ථානය",
    "explanation": "",
    "sign": "source-sign-6-078.webp"
  },
  {
    "title": "වාහන නවත්වන ස්ථානය",
    "explanation": "",
    "sign": "source-sign-6-079.webp"
  },
  {
    "title": "පා පැදි හා පදික ගමන් තීරුවේ ආරම්භය හෝ ඉදිරියට පැවතීම",
    "explanation": "",
    "sign": "source-sign-6-080.webp"
  },
  {
    "title": "අධිවේගී මාර්ගය",
    "explanation": "",
    "sign": "source-sign-6-081.webp"
  },
  {
    "title": "අධිවේගී මාර්ගය අවසානය",
    "explanation": "",
    "sign": "source-sign-6-082.webp"
  },
  {
    "title": "පා පැදි හා පදික ගමන් තීරුවේ අවසානය",
    "explanation": "",
    "sign": "source-sign-6-083.webp"
  },
  {
    "title": "පදිකයන් සඳහා පමණක් ඇති මාර්ගය",
    "explanation": "",
    "sign": "source-sign-6-084.webp"
  },
  {
    "title": "මෝටර් වාහන සඳහා ඇති මාර්ගය",
    "explanation": "",
    "sign": "source-sign-6-085.webp"
  },
  {
    "title": "මෝටර් වාහන සඳහා ඇති මාර්ගය අවසානය",
    "explanation": "",
    "sign": "source-sign-6-086.webp"
  },
  {
    "title": "ආබාධිත පුද්ගලයන් සඳහා වෙන් කළ වාහන නවත්වන ස්ථානය",
    "explanation": "",
    "sign": "source-sign-7-087.webp"
  },
  {
    "title": "පදිකයන් සඳහා යටි මග",
    "explanation": "",
    "sign": "source-sign-7-088.webp"
  },
  {
    "title": "පදිකයන් සඳහා උඩු මග",
    "explanation": "",
    "sign": "source-sign-7-089.webp"
  },
  {
    "title": "මග පෙන්වීමේ පුවරු සංඥා",
    "explanation": "",
    "sign": "source-sign-10-116.webp"
  },
  {
    "title": "බාධක පුවරුව",
    "explanation": "මාර්ගයේ නියමිත මාර්ගයෙන් බැහැරව ගමන් කළ යුතු දිසාව ඊතල හිස මගින් දක්වන විකල්ප බාධක පුවරුව",
    "sign": "source-sign-11-117.webp"
  },
  {
    "title": "විකල්ප සංඥාව",
    "explanation": "",
    "sign": "source-sign-11-118.webp"
  },
  {
    "title": "විකල්ප සංඥාව",
    "explanation": "",
    "sign": "source-sign-11-119.webp"
  },
  {
    "title": "විකල්ප සංඥාව",
    "explanation": "",
    "sign": "source-sign-11-120.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 317 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 4
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-17-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-17-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-17-3.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[3].sign')) = 'pdf-reference-17-4.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "மிதிவண்டிகளுக்கான தனி வழித்தடத்தின் தொடக்கம் அல்லது தொடர்ச்சி",
    "explanation": "",
    "sign": "source-sign-5-071.webp"
  },
  {
    "title": "மிதிவண்டிகளுக்கான தனி வழித்தடத்தின் முடிவு",
    "explanation": "",
    "sign": "source-sign-5-072.webp"
  },
  {
    "title": "பேருந்துகளுக்கான தனி வழித்தடத்தின் தொடக்கம் அல்லது தொடர்ச்சி",
    "explanation": "",
    "sign": "source-sign-5-073.webp"
  },
  {
    "title": "பேருந்துகளுக்கான தனி வழித்தடத்தின் முடிவு",
    "explanation": "",
    "sign": "source-sign-6-074.webp"
  },
  {
    "title": "பேருந்து நிறுத்தம்",
    "explanation": "",
    "sign": "source-sign-6-075.webp"
  },
  {
    "title": "ஒருவழி வீதி",
    "explanation": "",
    "sign": "source-sign-6-076.webp"
  },
  {
    "title": "மருத்துவமனை",
    "explanation": "",
    "sign": "source-sign-6-077.webp"
  },
  {
    "title": "பாதசாரிக் கடவை",
    "explanation": "",
    "sign": "source-sign-6-078.webp"
  },
  {
    "title": "வாகனத் தரிப்பிடம்",
    "explanation": "",
    "sign": "source-sign-6-079.webp"
  },
  {
    "title": "மிதிவண்டி மற்றும் பாதசாரி வழித்தடத்தின் தொடக்கம் அல்லது தொடர்ச்சி",
    "explanation": "",
    "sign": "source-sign-6-080.webp"
  },
  {
    "title": "அதிவேக நெடுஞ்சாலை",
    "explanation": "",
    "sign": "source-sign-6-081.webp"
  },
  {
    "title": "அதிவேக நெடுஞ்சாலையின் முடிவு",
    "explanation": "",
    "sign": "source-sign-6-082.webp"
  },
  {
    "title": "மிதிவண்டி மற்றும் பாதசாரி வழித்தடத்தின் முடிவு",
    "explanation": "",
    "sign": "source-sign-6-083.webp"
  },
  {
    "title": "பாதசாரிகளுக்கான வீதி",
    "explanation": "",
    "sign": "source-sign-6-084.webp"
  },
  {
    "title": "மோட்டார் வாகனங்களுக்கான வீதி",
    "explanation": "",
    "sign": "source-sign-6-085.webp"
  },
  {
    "title": "மோட்டார் வாகனங்களுக்கான வீதியின் முடிவு",
    "explanation": "",
    "sign": "source-sign-6-086.webp"
  },
  {
    "title": "மாற்றுத்திறனாளிகளுக்காக ஒதுக்கப்பட்ட வாகனத் தரிப்பிடம்",
    "explanation": "",
    "sign": "source-sign-7-087.webp"
  },
  {
    "title": "பாதசாரிகளுக்கான கீழ்ப்பாதை",
    "explanation": "",
    "sign": "source-sign-7-088.webp"
  },
  {
    "title": "பாதசாரிகளுக்கான மேற்பாதை",
    "explanation": "",
    "sign": "source-sign-7-089.webp"
  },
  {
    "title": "வழிகாட்டிப் பலகை",
    "explanation": "",
    "sign": "source-sign-10-116.webp"
  },
  {
    "title": "தடையைக் குறிக்கும் பலகை",
    "explanation": "வழக்கமான பாதையிலிருந்து விலகிச் செல்ல வேண்டிய திசையை அம்புக்குறிகள் காட்டுகின்றன.",
    "sign": "source-sign-11-117.webp"
  },
  {
    "title": "முன்கூட்டிய திசைச் சின்னம்",
    "explanation": "",
    "sign": "source-sign-11-118.webp"
  },
  {
    "title": "சந்தியில் திசைச் சின்னம்",
    "explanation": "",
    "sign": "source-sign-11-119.webp"
  },
  {
    "title": "செல்லுமிடத் திசைச் சின்னம்",
    "explanation": "",
    "sign": "source-sign-11-120.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 517 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 4
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-17-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-17-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-17-3.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[3].sign')) = 'pdf-reference-17-4.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "Area controlled by zebra-crossing markings",
    "explanation": "Give-way line and edge line.",
    "sign": "source-sign-7-091.webp"
  },
  {
    "title": "Stop line at a stop sign. Stop and give way to traffic from both directions on the main road.",
    "explanation": "",
    "sign": "source-sign-7-092.webp"
  },
  {
    "title": "Give-way line. Give way to traffic from both directions on the main road before proceeding.",
    "explanation": "",
    "sign": "source-sign-7-093.webp"
  },
  {
    "title": "Stop line at a junction controlled by traffic lights or police",
    "explanation": "",
    "sign": "source-sign-8-094.webp"
  },
  {
    "title": "Give-way line at a roundabout",
    "explanation": "The line shows where to give way to traffic approaching from the right at the roundabout.",
    "sign": "source-sign-8-095.webp"
  },
  {
    "title": "Centre-line marking on the road",
    "explanation": "",
    "sign": "source-sign-8-096.webp"
  },
  {
    "title": "Centre line marked with road studs",
    "explanation": "",
    "sign": "source-sign-8-097.webp"
  },
  {
    "title": "Double solid centre lines. Do not cross to turn right or overtake.",
    "explanation": "",
    "sign": "source-sign-8-098.webp"
  },
  {
    "title": "Lane markings",
    "explanation": "",
    "sign": "source-sign-8-099.webp"
  },
  {
    "title": "Line showing the edge of the carriageway on a bend",
    "explanation": "",
    "sign": "source-sign-8-100.webp"
  },
  {
    "title": "Single solid centre line. You may cross it to turn right but not to overtake.",
    "explanation": "",
    "sign": "source-sign-8-101.webp"
  },
  {
    "title": "Edge line showing parking restrictions",
    "explanation": "",
    "sign": "source-sign-8-102.webp"
  },
  {
    "title": "Warning line indicating a hazard ahead",
    "explanation": "",
    "sign": "source-sign-8-103.webp"
  },
  {
    "title": "Oncoming traffic",
    "explanation": "",
    "sign": "source-sign-9-104.webp"
  },
  {
    "title": "Traffic travelling in the same direction",
    "explanation": "",
    "sign": "source-sign-9-105.webp"
  },
  {
    "title": "Markings indicating which lane to use",
    "explanation": "",
    "sign": "source-sign-9-106.webp"
  },
  {
    "title": "Mandatory right-turn road marking",
    "explanation": "",
    "sign": "source-sign-9-107.webp"
  },
  {
    "title": "Mandatory straight-ahead road marking",
    "explanation": "",
    "sign": "source-sign-9-108.webp"
  },
  {
    "title": "Mandatory left-turn road marking",
    "explanation": "",
    "sign": "source-sign-9-109.webp"
  },
  {
    "title": "STOP marking on the approach to a marked junction",
    "explanation": "",
    "sign": "source-sign-9-110.webp"
  },
  {
    "title": "SLOW marking warning of a possible hazard ahead",
    "explanation": "",
    "sign": "source-sign-9-111.webp"
  },
  {
    "title": "Bus lane",
    "explanation": "",
    "sign": "source-sign-9-112.webp"
  },
  {
    "title": "Cyclist crossing",
    "explanation": "",
    "sign": "source-sign-10-113.webp"
  },
  {
    "title": "Line separating a bus or cycle lane",
    "explanation": "",
    "sign": "source-sign-10-114.webp"
  },
  {
    "title": "Box junction markings",
    "explanation": "Do not enter the marked box if stopped traffic ahead would leave any part of your vehicle inside it. The exception is a vehicle turning right that is prevented from proceeding only by other vehicles waiting to complete a right turn in or near the box.",
    "sign": "source-sign-10-115.webp"
  },
  {
    "title": "Red pedestrian figure",
    "explanation": "",
    "sign": "source-sign-11-121.webp"
  },
  {
    "title": "Green pedestrian figure",
    "explanation": "",
    "sign": "source-sign-11-122.webp"
  },
  {
    "title": "Stop.",
    "explanation": "",
    "sign": "source-sign-12-123.webp"
  },
  {
    "title": "Come forward.",
    "explanation": "",
    "sign": "source-sign-12-124.webp"
  },
  {
    "title": "Vehicles approaching from the front and rear must stop.",
    "explanation": "",
    "sign": "source-sign-12-125.webp"
  },
  {
    "title": "Come forward.",
    "explanation": "",
    "sign": "source-sign-12-126.webp"
  },
  {
    "title": "Vehicles approaching from the rear must stop.",
    "explanation": "",
    "sign": "source-sign-12-127.webp"
  },
  {
    "title": "Red light. Stop before the stop line. Amber lights up next while red remains on.",
    "explanation": "",
    "sign": "source-sign-ace-2-128.webp"
  },
  {
    "title": "Red and amber. Green is about to appear. Prepare to move, but do not proceed yet.",
    "explanation": "",
    "sign": "source-sign-ace-2-129.webp"
  },
  {
    "title": "Green light. Proceed straight or turn left or right if safe. Amber follows when green goes out.",
    "explanation": "",
    "sign": "source-sign-ace-2-130.webp"
  },
  {
    "title": "Amber light. Red is about to appear. Obey the traffic signal.",
    "explanation": "",
    "sign": "source-sign-ace-2-131.webp"
  },
  {
    "title": "Red with a green arrow. Proceed only in the direction indicated by the green arrow.",
    "explanation": "",
    "sign": "source-sign-ace-2-132.webp"
  },
  {
    "title": "Flashing amber. Traffic is not controlled by the lights or police signals. Follow the usual junction priority rules.",
    "explanation": "",
    "sign": "source-sign-ace-2-133.webp"
  },
  {
    "title": "Flashing red lights. Stop and give way, for example at railway crossings or fire stations.",
    "explanation": "",
    "sign": "source-sign-ace-3-134.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 118 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 8
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-18-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-18-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-18-3.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[3].sign')) = 'pdf-reference-18-4.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[4].sign')) = 'pdf-reference-18-5.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[5].sign')) = 'pdf-reference-18-6.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[6].sign')) = 'pdf-reference-18-7.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[7].sign')) = 'pdf-reference-18-8.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "සිබ්‍රා ඉරි මගින් පාලනය වන ප්‍රදේශ",
    "explanation": "මාර්ගය ඉඩදෙන රේඛාව. දාර රේඛාව.",
    "sign": "source-sign-7-091.webp"
  },
  {
    "title": "නවතිනු සංඥාවෙහි පිහිටුවන නැවතුම් රේඛාව අනිවාර්යයෙන්ම වාහනය නවතා දෙපැත්තෙන්ම එන වාහනවලට ඉඩ දිය යුතුය (ප්‍රධාන මාර්ගය)",
    "explanation": "",
    "sign": "source-sign-7-092.webp"
  },
  {
    "title": "මාර්ගය ඉඩ දෙනු රේඛාව ප්‍රධාන මාර්ගය දෙපැත්තෙන් එන වාහනවලට ඉඩ දී ධාවනය කළ යුතුය",
    "explanation": "",
    "sign": "source-sign-7-093.webp"
  },
  {
    "title": "රථ වාහන ආලෝක සංඥා හෝ පොලීසිය මගින් පාලනය කරනු ලබන මාර්ගය බෙදීයන ස්ථානය (මංසන්ධි) පිහිටුවන නැවතුම් රේඛාව",
    "explanation": "",
    "sign": "source-sign-8-094.webp"
  },
  {
    "title": "වට රවුමක පිහිටුවන මාර්ගය ඉඩ දෙනු රේඛාව",
    "explanation": "වට රවුමකදී දකුණෙන් එන වාහනවලට ඉඩ දිය යුත්තේ කුමන ස්ථානයකදී ද යන වග පිහිටා ඇති නැවතුම් රේඛාව",
    "sign": "source-sign-8-095.webp"
  },
  {
    "title": "මධ්‍යම රේඛාව සලකුණු කිරීම මාර්ගයේ",
    "explanation": "",
    "sign": "source-sign-8-096.webp"
  },
  {
    "title": "මාර්ගයේ සලකුණු බුබුළු යොදා මාර්ගයේ මධ්‍ය රේඛාව සලකුණු කිරීම",
    "explanation": "",
    "sign": "source-sign-8-097.webp"
  },
  {
    "title": "මාර්ගයේ මැද පිහිටි සුදු ඉරි දෙකක් ඇති කැඩී ඉරි කැපී යන පරිදි මාර්ගය හරහා දකුණට හැරවීම තහනම්ය ඉස්සර කිරීමද තහනම්ය",
    "explanation": "",
    "sign": "source-sign-8-098.webp"
  },
  {
    "title": "ධාවන තීරු සලකුණු",
    "explanation": "",
    "sign": "source-sign-8-099.webp"
  },
  {
    "title": "වංගුවකදී ධාවන පථයේ අගින දැක්වීමට පිහිටුවන ආසන්න රේඛාව",
    "explanation": "",
    "sign": "source-sign-8-100.webp"
  },
  {
    "title": "මාර්ගයේ මැද පිහිටි තනි සුදු ඉර කැපී යන පරිදි මාර්ගය හරහා දකුණට හැරවීමට හැකිවුවත් ඉර කැපී යන පරිදි ඉස්සර කිරීම තහනම්ය",
    "explanation": "",
    "sign": "source-sign-8-101.webp"
  },
  {
    "title": "රථ වාහන ගාල් කිරීම තහනම් කර ඇති බව හෝ සීමා කර ඇති බව දැක්වීමට ධාවන පථයේ අගින දිගේ පිහිටුවන රේඛාව",
    "explanation": "",
    "sign": "source-sign-8-102.webp"
  },
  {
    "title": "මාර්ගයේ අවදානමක් ඇති බවට අනතුරු හැඟවීමේ රේඛාව",
    "explanation": "",
    "sign": "source-sign-8-103.webp"
  },
  {
    "title": "ඉදිරියෙන් එන රථ වාහන",
    "explanation": "",
    "sign": "source-sign-9-104.webp"
  },
  {
    "title": "එම දිසාවටම යන රථ වාහන",
    "explanation": "",
    "sign": "source-sign-9-105.webp"
  },
  {
    "title": "සුදුසු රථ ධාවන තීරයන් වාහනවලට දැක්වීමට යොදා ඇති සලකුණු",
    "explanation": "",
    "sign": "source-sign-9-106.webp"
  },
  {
    "title": "අනිවාර්යයෙන්ම දකුණට හැරවිය යුතු බවට රථ වාහනවලට දැක්වීමට යොදා ඇති සලකුණ",
    "explanation": "",
    "sign": "source-sign-9-107.webp"
  },
  {
    "title": "අනිවාර්යයෙන්ම කෙලින්ම ඉදිරියට ගමන් කළයුතු බවට රථ වාහන වලට දැක්වීමට යොදා ඇති සලකුණ",
    "explanation": "",
    "sign": "source-sign-9-108.webp"
  },
  {
    "title": "අනිවාර්යයෙන්ම වමට හැරවිය යුතු බවට රථ වාහනවලට දැක්වීමට යොදා ඇති සලකුණ",
    "explanation": "",
    "sign": "source-sign-9-109.webp"
  },
  {
    "title": "නවතිනු සංඥාව මාර්ග සලකුණු සහිත මාර්ග සන්ධි ස්ථානයකට ළඟාවන බව දැක්වීමට යොදා ඇති සලකුණ",
    "explanation": "",
    "sign": "source-sign-9-110.webp"
  },
  {
    "title": "ඉදිරියෙන් විභව අවදානමක් ඇති බවට දැක්වීමට යොදා ඇති සලකුණ",
    "explanation": "",
    "sign": "source-sign-9-111.webp"
  },
  {
    "title": "බස් රථ ධාවන තීරුව",
    "explanation": "",
    "sign": "source-sign-9-112.webp"
  },
  {
    "title": "පාපැදි කරුවන් මාරුවන ස්ථානය",
    "explanation": "",
    "sign": "source-sign-10-113.webp"
  },
  {
    "title": "බස් රථ හෝ පාපැදි ධාවන තීරුවක් වෙන්ව දැක්වීමේ රේඛාව",
    "explanation": "",
    "sign": "source-sign-10-114.webp"
  },
  {
    "title": "මංසන්ධි කොටු",
    "explanation": "මංසන්ධි කොටුවක සලකුණු කරන ලද ප්‍රදේශය තුළ හෝ ඒ අසල දකුණට හැරීමක් සම්පූර්ණ කිරීම පිණිස රැඳී සිටින වාහන හේතු කොට ගෙන පමණක් ඉදිරියට යාමට නොහැකිව දකුණට හැරීම සඳහා ඇති වාහන හැරුණු විට ඉදිරියෙන් වාහන නවතා තිබීම හේතු කොට ගෙන කිසියම් වාහනයක කිසිම කොටසක් හෝ ලකුණු කර ඇති ප්‍රදේශය ඇතුළත නැවතී සිටීමට සැලසෙන අයුරින් කිසිම වාහනයක් එහි ඇතුළු නොවිය යුතු බව හැඟවීම පිණිස යොදා ඇති මෙහි මින් මතු “මං සන්ධිය” කොටුව යනුවෙන් හැඳින්වෙන මාර්ග ලකුණු කිරීමකි.",
    "sign": "source-sign-10-115.webp"
  },
  {
    "title": "රතු පැහැති මිනිසා",
    "explanation": "",
    "sign": "source-sign-11-121.webp"
  },
  {
    "title": "කොළ පැහැති මිනිසා",
    "explanation": "",
    "sign": "source-sign-11-122.webp"
  },
  {
    "title": "නවතිනු.",
    "explanation": "",
    "sign": "source-sign-12-123.webp"
  },
  {
    "title": "ඉදිරියට එන්න.",
    "explanation": "",
    "sign": "source-sign-12-124.webp"
  },
  {
    "title": "ඉදිරියෙන් සහ පිටුපසින් එන වාහන නතර වෙනු.",
    "explanation": "",
    "sign": "source-sign-12-125.webp"
  },
  {
    "title": "ඉදිරියට එන්න.",
    "explanation": "",
    "sign": "source-sign-12-126.webp"
  },
  {
    "title": "පිටුපසින් එන වාහන නතර වෙනු.",
    "explanation": "",
    "sign": "source-sign-12-127.webp"
  },
  {
    "title": "ආලෝක සංඥා පුවරුවේ රතු වර්ණය දැල් වූ විට නැවතුම් ඉරෙන් මෙපිට නැවැත්විය යුතුය. ඊළඟ අවස්ථාවේ රතු එසේම තිබියදී කහ බල්බය දැල්වේ",
    "explanation": "",
    "sign": "source-sign-ace-2-128.webp"
  },
  {
    "title": "රතු වර්ණය දැල්වී තිබෙන විට කහ වර්ණය දැල්වුණි නම් කොළ වර්ණය දැල්වීමට ආසන්න බවයි. එම නිසා පිටත් වීමට සූදානම් විය යුතුය. (ඉදිරියට නොයා යුතුය)",
    "explanation": "",
    "sign": "source-sign-ace-2-129.webp"
  },
  {
    "title": "කොළ පැහැති ආලෝකයට මුහුණලා ඇති වාහන වලට කෙලින්ම ඉදිරියට යාමට පුළුවන. ආරක්ෂා සහිත නම් වම් හෝ දකුණු පැත්තටද ධාවනය කළ හැකිය. ඊළඟ අවස්ථාවේ කොළ නිවී කහ දැල්වේ",
    "explanation": "",
    "sign": "source-sign-ace-2-130.webp"
  },
  {
    "title": "රතු පැහැති ආලෝකය වැටෙන්නට ඉතා ආසන්නයි. ආලෝක සංඥා විධානයට අවනතවිය යුතුය",
    "explanation": "",
    "sign": "source-sign-ace-2-131.webp"
  },
  {
    "title": "රතු වර්ණය හා කොළ ඊතලයෙන් අදහස් කරන්නේ කොළ වර්ණයෙන් යුත් ඊතල දිසාවට පමණක් ධාවනය කිරීමට අවසර ඇති බවයි",
    "explanation": "",
    "sign": "source-sign-ace-2-132.webp"
  },
  {
    "title": "නිවෙන දැල්වෙන කහ වර්ණයෙන් අදහස් කරන්නේ ආලෝක සංඥා මගින් හෝ පොලිස් සංඥා මගින් පාලනය නොකරන බවයි. එවිට සාමාන්‍ය මංසන්ධි වලදී අදාළ වන වට රවුමේ නීතිය අනුගමනය කළ යුතුයි.",
    "explanation": "",
    "sign": "source-sign-ace-2-133.webp"
  },
  {
    "title": "නිවෙන දැල්වෙන රතු පැහැති සංඥා :- නවතිනු එයින් අදහස් කරන්නේ දුම්රිය හරස් මාර්ග ගිනි නිවන මධ්‍යස්ථාන ආදියයි. එවැනි ස්ථාන වලදී වාහනය නවතා ඉඩ දිය යුතුය.",
    "explanation": "",
    "sign": "source-sign-ace-3-134.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 318 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 8
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-18-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-18-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-18-3.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[3].sign')) = 'pdf-reference-18-4.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[4].sign')) = 'pdf-reference-18-5.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[5].sign')) = 'pdf-reference-18-6.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[6].sign')) = 'pdf-reference-18-7.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[7].sign')) = 'pdf-reference-18-8.webp';

UPDATE learning_catalog
SET content = JSON_SET(content, '$.cards', JSON_EXTRACT(_utf8mb4'[
  {
    "title": "வரிக்குதிரைக் கடவைக் குறியீடுகளால் கட்டுப்படுத்தப்படும் பகுதி",
    "explanation": "வழிவிடும் கோடும் ஓரக் கோடும்.",
    "sign": "source-sign-7-091.webp"
  },
  {
    "title": "நிறுத்தச் சின்னத்திலுள்ள நிறுத்துக் கோடு. நிறுத்தி பிரதான வீதியில் இரு திசைகளிலிருந்தும் வரும் வாகனங்களுக்கு வழி விட வேண்டும்.",
    "explanation": "",
    "sign": "source-sign-7-092.webp"
  },
  {
    "title": "வழிவிடும் கோடு. பிரதான வீதியில் இரு திசைகளிலிருந்தும் வரும் வாகனங்களுக்கு வழி விட்டுச் செல்ல வேண்டும்.",
    "explanation": "",
    "sign": "source-sign-7-093.webp"
  },
  {
    "title": "போக்குவரத்து விளக்குகள் அல்லது பொலிஸாரால் கட்டுப்படுத்தப்படும் சந்தியின் நிறுத்துக் கோடு",
    "explanation": "",
    "sign": "source-sign-8-094.webp"
  },
  {
    "title": "சுற்றுவட்டத்தில் வழிவிடும் கோடு",
    "explanation": "சுற்றுவட்டத்தில் வலப்புறத்திலிருந்து வரும் வாகனங்களுக்கு எங்கே வழிவிட வேண்டும் என்பதை இந்தக் கோடு காட்டுகிறது.",
    "sign": "source-sign-8-095.webp"
  },
  {
    "title": "வீதியின் மையக் கோட்டுக் குறியீடு",
    "explanation": "",
    "sign": "source-sign-8-096.webp"
  },
  {
    "title": "வீதிக் குமிழ்கள் பதிக்கப்பட்ட மையக் கோடு",
    "explanation": "",
    "sign": "source-sign-8-097.webp"
  },
  {
    "title": "இரட்டைத் தொடர்ச்சியான மையக் கோடுகள். வலப்புறம் திரும்பவோ முந்திச் செல்லவோ இவற்றைக் கடக்கத் தடை.",
    "explanation": "",
    "sign": "source-sign-8-098.webp"
  },
  {
    "title": "வழித்தடக் குறியீடுகள்",
    "explanation": "",
    "sign": "source-sign-8-099.webp"
  },
  {
    "title": "வளைவில் வண்டிப்பாதையின் ஓரத்தைக் காட்டும் கோடு",
    "explanation": "",
    "sign": "source-sign-8-100.webp"
  },
  {
    "title": "ஒற்றைத் தொடர்ச்சியான மையக் கோடு. வலப்புறம் திரும்பக் கடக்கலாம், முந்திச் செல்லக் கூடாது.",
    "explanation": "",
    "sign": "source-sign-8-101.webp"
  },
  {
    "title": "தரிப்புத் தடை அல்லது கட்டுப்பாட்டைக் காட்டும் ஓரக் கோடு",
    "explanation": "",
    "sign": "source-sign-8-102.webp"
  },
  {
    "title": "முன்னால் ஆபத்தைக் குறிக்கும் எச்சரிக்கைக் கோடு",
    "explanation": "",
    "sign": "source-sign-8-103.webp"
  },
  {
    "title": "எதிர்வரும் வாகனங்கள்",
    "explanation": "",
    "sign": "source-sign-9-104.webp"
  },
  {
    "title": "ஒரே திசையில் செல்லும் வாகனங்கள்",
    "explanation": "",
    "sign": "source-sign-9-105.webp"
  },
  {
    "title": "பயன்படுத்த வேண்டிய வழித்தடத்தைக் காட்டும் குறியீடுகள்",
    "explanation": "",
    "sign": "source-sign-9-106.webp"
  },
  {
    "title": "கட்டாய வலப்புறத் திருப்பத்தைக் காட்டும் வீதிக் குறியீடு",
    "explanation": "",
    "sign": "source-sign-9-107.webp"
  },
  {
    "title": "கட்டாயமாக நேராகச் செல்லக் காட்டும் வீதிக் குறியீடு",
    "explanation": "",
    "sign": "source-sign-9-108.webp"
  },
  {
    "title": "கட்டாய இடப்புறத் திருப்பத்தைக் காட்டும் வீதிக் குறியீடு",
    "explanation": "",
    "sign": "source-sign-9-109.webp"
  },
  {
    "title": "குறியிடப்பட்ட சந்தியை அணுகும்போது காணப்படும் STOP குறியீடு",
    "explanation": "",
    "sign": "source-sign-9-110.webp"
  },
  {
    "title": "முன்னால் ஏற்படக்கூடிய ஆபத்தை எச்சரிக்கும் SLOW குறியீடு",
    "explanation": "",
    "sign": "source-sign-9-111.webp"
  },
  {
    "title": "பேருந்து வழித்தடம்",
    "explanation": "",
    "sign": "source-sign-9-112.webp"
  },
  {
    "title": "மிதிவண்டி ஓட்டுநர்கள் கடக்கும் இடம்",
    "explanation": "",
    "sign": "source-sign-10-113.webp"
  },
  {
    "title": "பேருந்து அல்லது மிதிவண்டி வழித்தடத்தைப் பிரிக்கும் கோடு",
    "explanation": "",
    "sign": "source-sign-10-114.webp"
  },
  {
    "title": "சந்திப் பெட்டிக் குறியீடுகள்",
    "explanation": "முன்னால் நிற்கும் வாகனங்களால் உங்கள் வாகனத்தின் எந்தப் பகுதியும் குறியிடப்பட்ட பெட்டிக்குள் நிற்க வேண்டியிருந்தால் அதற்குள் நுழையக் கூடாது. பெட்டிக்குள் அல்லது அருகில் வலப்புறம் திரும்பக் காத்திருக்கும் வாகனங்களால் மட்டும் முன்னேற முடியாத வலப்புறம் திரும்பும் வாகனத்திற்கு விதிவிலக்கு உண்டு.",
    "sign": "source-sign-10-115.webp"
  },
  {
    "title": "சிவப்புப் பாதசாரி உருவம்",
    "explanation": "",
    "sign": "source-sign-11-121.webp"
  },
  {
    "title": "பச்சைப் பாதசாரி உருவம்",
    "explanation": "",
    "sign": "source-sign-11-122.webp"
  },
  {
    "title": "நிறுத்துக.",
    "explanation": "",
    "sign": "source-sign-12-123.webp"
  },
  {
    "title": "முன்னோக்கி வாருங்கள்.",
    "explanation": "",
    "sign": "source-sign-12-124.webp"
  },
  {
    "title": "முன்புறத்திலிருந்தும் பின்புறத்திலிருந்தும் வரும் வாகனங்கள் நிறுத்த வேண்டும்.",
    "explanation": "",
    "sign": "source-sign-12-125.webp"
  },
  {
    "title": "முன்னோக்கி வாருங்கள்.",
    "explanation": "",
    "sign": "source-sign-12-126.webp"
  },
  {
    "title": "பின்புறத்திலிருந்து வரும் வாகனங்கள் நிறுத்த வேண்டும்.",
    "explanation": "",
    "sign": "source-sign-12-127.webp"
  },
  {
    "title": "சிவப்பு விளக்கு. நிறுத்துக் கோட்டுக்கு முன் நிறுத்த வேண்டும். அடுத்து சிவப்பு எரிந்துகொண்டிருக்கும்போது மஞ்சள் ஒளிரும்.",
    "explanation": "",
    "sign": "source-sign-ace-2-128.webp"
  },
  {
    "title": "சிவப்பும் மஞ்சளும். பச்சை விரைவில் ஒளிரும். புறப்படத் தயாராகலாம், ஆனால் இன்னும் முன்னேறக் கூடாது.",
    "explanation": "",
    "sign": "source-sign-ace-2-129.webp"
  },
  {
    "title": "பச்சை விளக்கு. நேராகச் செல்லலாம். பாதுகாப்பாக இருந்தால் இடப்புறமோ வலப்புறமோ திரும்பலாம். பச்சை அணைந்து மஞ்சள் ஒளிரும்.",
    "explanation": "",
    "sign": "source-sign-ace-2-130.webp"
  },
  {
    "title": "மஞ்சள் விளக்கு. சிவப்பு விரைவில் ஒளிரும். போக்குவரத்துச் சமிக்ஞையைப் பின்பற்ற வேண்டும்.",
    "explanation": "",
    "sign": "source-sign-ace-2-131.webp"
  },
  {
    "title": "சிவப்பு விளக்கும் பச்சை அம்பும். பச்சை அம்பு காட்டும் திசையில் மட்டும் செல்லலாம்.",
    "explanation": "",
    "sign": "source-sign-ace-2-132.webp"
  },
  {
    "title": "மின்னும் மஞ்சள். விளக்குகள் அல்லது பொலிஸ் சமிக்ஞைகள் போக்குவரத்தைக் கட்டுப்படுத்தவில்லை. வழக்கமான சந்தி முன்னுரிமை விதிகளைப் பின்பற்ற வேண்டும்.",
    "explanation": "",
    "sign": "source-sign-ace-2-133.webp"
  },
  {
    "title": "மின்னும் சிவப்பு விளக்குகள். புகையிரதக் கடவைகள் அல்லது தீயணைப்பு நிலையங்கள் போன்ற இடங்களில் நிறுத்தி வழி விட வேண்டும்.",
    "explanation": "",
    "sign": "source-sign-ace-3-134.webp"
  }
]', '$')),
    revision = revision + 1
WHERE id = 518 AND kind = 'theory'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.layout')) = 'signs'
  AND JSON_LENGTH(content, '$.cards') = 8
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[0].sign')) = 'pdf-reference-18-1.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[1].sign')) = 'pdf-reference-18-2.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[2].sign')) = 'pdf-reference-18-3.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[3].sign')) = 'pdf-reference-18-4.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[4].sign')) = 'pdf-reference-18-5.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[5].sign')) = 'pdf-reference-18-6.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[6].sign')) = 'pdf-reference-18-7.webp'
  AND JSON_UNQUOTE(JSON_EXTRACT(content, '$.cards[7].sign')) = 'pdf-reference-18-8.webp';

COMMIT;
