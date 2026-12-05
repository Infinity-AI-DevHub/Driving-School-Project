type Text = readonly [string, string, string];
type Instruction = readonly [Text, Text];

export const drivingInstructions: { title: Text; items: Instruction[] }[] = [
  {
    title: ['Getting ready to drive', 'රිය පැදවීමට සූදානම් වීම', 'ஓட்டத் தயாராதல்'],
    items: [
      [
        ['Set your seat and mirrors', 'අසුන හා දර්පණ සකස් කරන්න', 'இருக்கையையும் கண்ணாடிகளையும் சரிசெய்யுங்கள்'],
        ['Before starting, adjust your seat so you can press the pedals fully. Adjust all mirrors, fasten your seat belt, and check that your passengers are secured.',
          'පිටත් වීමට පෙර පැඩල් සම්පූර්ණයෙන් ඔබන්න හැකි ලෙස අසුන සකස් කරන්න. දර්පණ සකසා ආසන පටිය පළඳින්න. මගීන්ගේ ආසන පටිත් පරීක්ෂා කරන්න.',
          'புறப்படுவதற்கு முன் பெடல்களை முழுமையாக அழுத்தக்கூடியவாறு இருக்கையைச் சரிசெய்யுங்கள். கண்ணாடிகளை அமைத்து உங்கள் இருக்கைப் பட்டையை அணியுங்கள். பயணிகளின் பட்டைகளையும் சரிபாருங்கள்.'],
      ],
      [
        ['Hold the steering wheel with both hands', 'සුක්කානම අත් දෙකෙන් අල්ලා ගන්න', 'ஸ்டியரிங்கை இரு கைகளாலும் பிடியுங்கள்'],
        ['Place your hands on opposite sides of the wheel, around the 9 and 3 positions on a clock. Keep your arms relaxed and steer smoothly.',
          'ඔරලෝසුවක 9 හා 3 ස්ථාන වටා සුක්කානමේ දෙපස අත් තබන්න. අත් සැහැල්ලුවෙන් තබා මෘදුව හරවන්න.',
          'கடிகாரத்தின் 9, 3 இடங்களைப் போல ஸ்டியரிங்கின் இருபுறமும் கைகளை வையுங்கள். கைகளைத் தளர்வாக வைத்து மெதுவாகத் திருப்புங்கள்.'],
      ],
      [
        ['Check the blind spot before moving', 'පිටත් වීමට පෙර නොපෙනෙන කොටස බලන්න', 'புறப்படுமுன் மறைவுப் பகுதியைப் பாருங்கள்'],
        ['Check your mirrors and glance over your shoulder for people or vehicles the mirrors may miss. Signal in good time and move away when the gap is safe.',
          'දර්පණ බලන්න. ඒවාට නොපෙනෙන මිනිසුන් හෝ වාහන සඳහා උරහිසට ඉහළින් හැරී බලන්න. කලින් සංඥා කර ආරක්ෂිත ඉඩක් ලැබුණු විට පිටත් වන්න.',
          'கண்ணாடிகளைப் பார்த்து, அவற்றில் தெரியாத மனிதர்கள் அல்லது வாகனங்களுக்காகத் தோளுக்கு மேலாகத் திரும்பிப் பாருங்கள். முன்கூட்டியே சமிக்ஞை செய்து பாதுகாப்பான இடைவெளியில் புறப்படுங்கள்.'],
      ],
    ],
  },
  {
    title: ['Overtaking, parking and reversing', 'ඉස්සර කිරීම, නැවැත්වීම හා පසුපසට යාම', 'முந்துதல், நிறுத்துதல், பின்னோக்கிச் செல்லுதல்'],
    items: [
      [
        ['Decide whether you can overtake', 'ඉස්සර කළ හැකිදැයි තීරණය කරන්න', 'முந்துவது பாதுகாப்பானதா எனத் தீர்மானியுங்கள்'],
        ['Check the markings, the road ahead, your mirrors and your blind spot. If you can pass and return with room, signal and pass within the speed limit. Wait when the view is blocked.',
          'මාර්ග සලකුණු, ඉදිරි මාර්ගය, දර්පණ හා නොපෙනෙන කොටස බලන්න. පසු කර නැවත මංතීරුවට ඒමට ඉඩ තිබේ නම් සංඥා කර වේග සීමාව තුළ පසු කරන්න. ඉදිරිය නොපෙනේ නම් රැඳෙන්න.',
          'சாலைக் குறியீடுகள், முன்னுள்ள பாதை, கண்ணாடிகள், மறைவுப் பகுதி ஆகியவற்றைப் பாருங்கள். முந்தி மீண்டும் பாதைக்குத் திரும்ப இடம் இருந்தால் சமிக்ஞை செய்து வேக வரம்புக்குள் முந்துங்கள். பார்வை மறைந்தால் காத்திருங்கள்.'],
      ],
      [
        ['Choose a safe place to park', 'වාහනය නැවැත්වීමට ආරක්ෂිත තැනක් තෝරන්න', 'நிறுத்தப் பாதுகாப்பான இடத்தைத் தேர்ந்தெடுங்கள்'],
        ['Choose a permitted space with enough room. Signal, check for pedestrians and move slowly into it. Secure the vehicle with the parking brake before getting out.',
          'ඉඩ ඇති, වාහන නැවැත්වීමට අවසර ඇති තැනක් තෝරන්න. සංඥා කර පදිකයන් බලමින් මෘදුව ඇතුළු වන්න. පිටවීමට පෙර අත් තිරිංගය යොදා වාහනය සුරක්ෂිත කරන්න.',
          'போதிய இடமுள்ள, அனுமதிக்கப்பட்ட நிறுத்துமிடத்தைத் தேர்ந்தெடுங்கள். சமிக்ஞை செய்து நடப்பவர்களைக் கவனித்து மெதுவாக நுழையுங்கள். இறங்குமுன் நிறுத்துப் பிரேக்கைப் பயன்படுத்துங்கள்.'],
      ],
      [
        ['Reverse slowly and keep looking', 'මෘදුව පසුපසට යමින් නිරතුරුව බලන්න', 'மெதுவாகப் பின்னோக்கிச் சென்று தொடர்ந்து கவனியுங்கள்'],
        ['Check all around before the vehicle moves. Reverse slowly while checking both sides and behind. Stop if someone enters your path or the view is lost.',
          'වාහනය චලනයට පෙර වටපිටාව බලන්න. දෙපස හා පිටුපස බලමින් මෘදුව පසුපසට යන්න. කෙනෙකු මාර්ගයට ඇතුළු වුවහොත් හෝ දර්ශනය නැති වුවහොත් නවත්වන්න.',
          'வாகனம் நகருமுன் சுற்றிலும் பாருங்கள். இருபுறமும் பின்னாலும் கவனித்தபடி மெதுவாகப் பின்னோக்கிச் செல்லுங்கள். ஒருவர் பாதைக்குள் வந்தாலோ பார்வை மறைந்தாலோ நிறுத்துங்கள்.'],
      ],
    ],
  },
  {
    title: ['Following distance, rain and night driving', 'පරතරය, වැස්ස හා රාත්‍රී ධාවනය', 'இடைவெளி, மழை மற்றும் இரவு ஓட்டம்'],
    items: [
      [
        ['Practise the three-second gap', 'තත්පර තුනක පරතරය පුහුණු වන්න', 'மூன்று விநாடி இடைவெளியைப் பயிற்சி செய்யுங்கள்'],
        ['Pick a fixed marker ahead. When the vehicle in front passes it, count three seconds. If you reach it sooner, fall back. Increase the gap when grip or visibility is poor.',
          'ඉදිරියේ ස්ථිර සලකුණක් තෝරන්න. ඉදිරි වාහනය එය පසු කරන විට තත්පර තුනක් ගණන් කරන්න. ඊට කලින් ඔබ එතැනට ළඟා වුවහොත් පරතරය වැඩි කරන්න. දෘශ්‍යතාව හෝ ග්‍රහණය අඩු විට තවත් ඉඩ තබන්න.',
          'முன்னால் நிலையான அடையாளம் ஒன்றைத் தேர்ந்தெடுங்கள். முன்னுள்ள வாகனம் அதைக் கடந்ததும் மூன்று விநாடிகள் எண்ணுங்கள். அதற்கு முன் நீங்கள் அங்கு வந்தால் இடைவெளியை அதிகரியுங்கள். பிடிப்பு அல்லது பார்வை குறைந்தால் மேலும் இடம் விடுங்கள்.'],
      ],
      [
        ['Adjust before a wet bend', 'තෙත් වංගුවකට පෙර සූදානම් වන්න', 'ஈரமான வளைவுக்கு முன் வேகத்தைச் சரிசெய்யுங்கள்'],
        ['Reduce speed before entering the bend. Leave more room ahead and steer, accelerate and brake gently.',
          'වංගුවට ඇතුළු වීමට පෙර වේගය අඩු කරන්න. ඉදිරියෙන් වැඩි ඉඩක් තබා මෘදුව සුක්කානම හරවන්න, වේගය වැඩි කරන්න හා තිරිංග යොදන්න.',
          'வளைவுக்குள் நுழைவதற்கு முன் வேகத்தைக் குறையுங்கள். முன்னால் கூடுதல் இடம் விட்டு மெதுவாகத் திருப்புங்கள், வேகமெடுங்கள், பிரேக் செய்யுங்கள்.'],
      ],
      [
        ['Prepare for a night drive', 'රාත්‍රී ධාවනයට සූදානම් වන්න', 'இரவு ஓட்டத்துக்குத் தயாராகுங்கள்'],
        ['Clean the windscreen and check your lights before leaving. Use dipped headlights near other traffic and keep your speed low enough to stop within what you can see.',
          'පිටත් වීමට පෙර ඉදිරි වීදුරුව පිරිසිදු කර ලාම්පු පරීක්ෂා කරන්න. වෙනත් වාහන අසල පහළ ආලෝකය භාවිතා කර ඔබට පෙනෙන දුර තුළ නැවැත්විය හැකි වේගයකින් පදවන්න.',
          'புறப்படுமுன் முன்கண்ணாடியைச் சுத்தம் செய்து விளக்குகளைச் சோதியுங்கள். மற்ற வாகனங்களுக்கு அருகில் தாழ்வொளியைப் பயன்படுத்தி, தெரியும் தூரத்திற்குள் நிறுத்தக்கூடிய வேகத்தில் ஓட்டுங்கள்.'],
      ],
    ],
  },
  {
    title: ['Defensive driving and emergencies', 'ආරක්ෂාකාරී ධාවනය හා හදිසි අවස්ථා', 'தற்காப்பு ஓட்டமும் அவசரநிலைகளும்'],
    items: [
      [
        ['Look beyond the vehicle in front', 'ඉදිරි වාහනයෙන් ඔබ්බට අවධානය දෙන්න', 'முன்னுள்ள வாகனத்துக்கு அப்பாலும் கவனியுங்கள்'],
        ['Keep scanning ahead for slowing traffic, crossings and places where someone could emerge. Ease off early so you have time to decide.',
          'වේගය අඩු වන ගමනාගමනය, පදික මාරු හා අයෙකු මතුවිය හැකි තැන් ඉදිරියෙන් බලන්න. තීරණයක් ගැනීමට කාලය ලැබෙන ලෙස කලින් වේගය අඩු කරන්න.',
          'மெதுவாகும் போக்குவரத்து, கடவைகள், யாராவது வெளிவரக்கூடிய இடங்கள் ஆகியவற்றை முன்னால் கவனியுங்கள். முடிவெடுக்க நேரம் கிடைக்க முன்கூட்டியே வேகத்தைக் குறையுங்கள்.'],
      ],
      [
        ['If the car breaks down', 'වාහනය බිඳ වැටුණහොත්', 'வாகனம் பழுதானால்'],
        ['If you can, move clear of traffic before stopping. Warn approaching drivers using the hazard lights. Move people to a safe spot and arrange help.',
          'හැකි නම් නවත්වන්න කලින් ගමනාගමනයෙන් ඉවත් වන්න. අනතුරු ලාම්පු මඟින් ළඟාවන රියදුරන්ට අනතුරු අඟවන්න. අය ආරක්ෂිත ස්ථානයකට ගෙන ගොස් සහාය ලබාගන්න.',
          'முடிந்தால் போக்குவரத்திலிருந்து விலகி நிறுத்துங்கள். அபாய விளக்குகளால் அணுகும் ஓட்டுநர்களை எச்சரியுங்கள். மக்களைப் பாதுகாப்பான இடத்துக்கு அழைத்துச் சென்று உதவி பெறுங்கள்.'],
      ],
      [
        ['Take the first steps after a crash', 'අනතුරකට පසු මුල් පියවර ගන්න', 'விபத்துக்குப் பின் முதல் நடவடிக்கைகளை எடுங்கள்'],
        ['Stop safely, warn approaching traffic if you can do so safely, and check for injuries. Call emergency help when needed and give the location and number of injured people.',
          'ආරක්ෂිතව නවත්වන්න. හැකි නම් ආරක්ෂිතව ළඟාවන වාහනවලට අනතුරු අඟවා තුවාල ගැන පරීක්ෂා කරන්න. අවශ්‍ය නම් හදිසි සහාය අමතා ස්ථානය හා තුවාලකරුවන් ගණන කියන්න.',
          'பாதுகாப்பாக நிறுத்துங்கள். பாதுகாப்பாகச் செய்ய முடிந்தால் அணுகும் வாகனங்களை எச்சரித்து காயங்கள் உள்ளதா பாருங்கள். தேவைப்பட்டால் அவசர உதவியை அழைத்து இடத்தையும் காயமுற்றோர் எண்ணிக்கையையும் கூறுங்கள்.'],
      ],
    ],
  },
];
