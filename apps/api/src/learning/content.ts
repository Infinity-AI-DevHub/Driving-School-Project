import { roadSignGroups } from './road-sign-library';
import { drivingInstructions } from './driving-instructions';

export const media = ['en', 'si', 'ta'] as const;
export type Medium = typeof media[number];
type Text = readonly [string, string, string];
type Concept = readonly [Text, Text];
const concept = (en: string, si: string, ta: string, answer: string, answerSi: string, answerTa: string): Concept =>
  [[en, si, ta], [answer, answerSi, answerTa]];

const topics: { title: Text; items: Concept[] }[] = [
  { title: ['Signs that give orders', 'අණ දෙන මාර්ග සංඥා', 'கட்டளையிடும் சாலைச் சின்னங்கள்'], items: [
    concept('Red octagonal STOP sign', 'රතු අටපැති STOP සංඥාව', 'சிவப்பு எண்கோண STOP சின்னம்', 'Come to a complete stop before the line, then proceed when safe.', 'රේඛාවට පෙර සම්පූර්ණයෙන් නවතා, ආරක්ෂිත වූ විට ඉදිරියට යන්න.', 'கோட்டுக்கு முன் முழுமையாக நிறுத்தி, பாதுகாப்பானபோது செல்லுங்கள்.'),
    concept('Inverted triangle with a red border', 'රතු දාරයක් ඇති උඩුයටිකුරු ත්‍රිකෝණය', 'சிவப்பு விளிம்புள்ள தலைகீழ் முக்கோணம்', 'Give way to conflicting traffic. Stop if necessary.', 'ගැටෙන ගමනාගමනයට ඉඩ දෙන්න. අවශ්‍ය නම් නවත්වන්න.', 'குறுக்கிடும் போக்குவரத்துக்கு வழிவிடுங்கள். தேவைப்பட்டால் நிறுத்துங்கள்.'),
    concept('Red circle with a horizontal white bar', 'තිරස් සුදු තීරුවක් ඇති රතු වෘත්තය', 'கிடைமட்ட வெள்ளைப் பட்டையுள்ள சிவப்பு வட்டம்', 'Entry is prohibited from this direction.', 'මේ දිශාවෙන් ඇතුළු වීම තහනම්.', 'இந்தத் திசையிலிருந்து நுழையத் தடை.'),
    concept('Red circle displaying 50', '50 දැක්වෙන රතු දාර සහිත වෘත්තය', '50 காட்டும் சிவப்பு விளிம்பு வட்டம்', 'Do not exceed 50 km/h, and slow further when conditions require it.', 'පැයට කි.මී. 50 ඉක්මවන්න එපා. තත්ත්වය අනුව තවත් වේගය අඩු කරන්න.', 'மணிக்கு 50 கி.மீ. வேகத்தைத் தாண்டாதீர்கள். சூழலுக்கு ஏற்ப மேலும் குறையுங்கள்.'),
    concept('Blue circle with a white arrow pointing straight up', 'සුදු ඊතලය කෙළින් ඉහළට යොමු වූ නිල් වෘත්තය', 'மேல்நோக்கிய வெள்ளை அம்புள்ள நீல வட்டம்', 'Continue straight ahead in the direction shown.', 'දක්වා ඇති දිශාවට කෙළින් ඉදිරියට යන්න.', 'காட்டப்பட்ட திசையில் நேராகச் செல்லுங்கள்.'),
    concept('Right-turn arrow crossed by a red bar', 'රතු ඉරකින් කපා ඇති දකුණට හැරෙන ඊතලය', 'சிவப்புக் கோட்டால் குறுக்கப்பட்ட வலதுபுற அம்பு', 'Do not turn right at this point.', 'මෙම ස්ථානයේ දකුණට හරවන්න එපා.', 'இந்த இடத்தில் வலதுபுறம் திரும்பாதீர்கள்.'),
  ]},
  { title: ['Warning signs', 'අනතුරු ඇඟවීමේ සංඥා', 'எச்சரிக்கைச் சின்னங்கள்'], items: [
    concept('A warning sign showing children', 'ළමයින් දැක්වෙන අනතුරු සංඥාව', 'சிறுவர்கள் காட்டப்படும் எச்சரிக்கைச் சின்னம்', 'Slow down and look for children who may cross.', 'වේගය අඩු කර පාර මාරුවිය හැකි ළමයින් ගැන බලන්න.', 'வேகத்தைக் குறைத்து, சாலையைக் கடக்கக்கூடிய சிறுவர்களைக் கவனியுங்கள்.'),
    concept('A warning sign showing a sharp bend', 'තද වංගුවක් දැක්වෙන සංඥාව', 'கூர்மையான வளைவைக் காட்டும் சின்னம்', 'Reduce speed before the bend and stay in your lane.', 'වංගුවට පෙර වේගය අඩු කර ඔබේ මංතීරුවේ සිටින්න.', 'வளைவுக்கு முன் வேகத்தைக் குறைத்து உங்கள் பாதையில் இருங்கள்.'),
    concept('A warning sign showing a slippery road', 'ලිස්සන මාර්ගය දැක්වෙන අනතුරු සංඥාව', 'வழுக்கும் சாலையைக் காட்டும் எச்சரிக்கை', 'Steer and brake gently, especially when the surface is wet.', 'විශේෂයෙන් මාර්ගය තෙත් නම්, මෘදුව හරවා තිරිංග යොදන්න.', 'குறிப்பாக ஈரமான சாலையில் மெதுவாகத் திருப்பி பிரேக் செய்யுங்கள்.'),
    concept('A warning sign showing road works', 'මාර්ග වැඩ දැක්වෙන අනතුරු සංඥාව', 'சாலைப் பணி எச்சரிக்கைச் சின்னம்', 'Expect workers, temporary signs and changes to the road layout.', 'සේවකයින්, තාවකාලික සංඥා සහ මාර්ග සැලැස්මේ වෙනස්කම් බලාපොරොත්තු වන්න.', 'பணியாளர்கள், தற்காலிகச் சின்னங்கள் மற்றும் பாதை மாற்றங்களைக் கவனியுங்கள்.'),
    concept('A warning sign showing the road narrowing', 'මාර්ගය පටු වන බව දැක්වෙන සංඥාව', 'சாலை குறுகுவதைக் காட்டும் சின்னம்', 'Check for oncoming traffic and leave room through the narrow section.', 'ඉදිරියෙන් එන වාහන බලමින් පටු කොටසේ ප්‍රමාණවත් ඉඩ තබන්න.', 'எதிர்வரும் போக்குவரத்தைக் கவனித்து குறுகிய பகுதியில் போதிய இடைவெளி விடுங்கள்.'),
    concept('A warning sign showing a railway crossing', 'දුම්රිය හරස් මාර්ගයක් දැක්වෙන සංඥාව', 'ரயில் கடவையைக் காட்டும் சின்னம்', 'Slow down, check the railway signals and cross only when clear.', 'වේගය අඩු කර දුම්රිය සංඥා බලන්න. මාර්ගය පැහැදිලි වූ විට පමණක් හරහා යන්න.', 'வேகத்தைக் குறைத்து ரயில் சமிக்ஞைகளைப் பாருங்கள். பாதை தெளிவாக இருந்தால் மட்டுமே கடக்கவும்.'),
  ]},
  { title: ['Signals and markings', 'ආලෝක සංඥා හා මාර්ග සලකුණු', 'விளக்குகளும் சாலைக் குறியீடுகளும்'], items: [
    concept('A steady red traffic light', 'ස්ථිර රතු ආලෝක සංඥාව', 'நிலையான சிவப்பு போக்குவரத்து விளக்கு', 'Stop behind the stop line and wait.', 'නැවතුම් රේඛාවට පිටුපසින් නවතා රැඳී සිටින්න.', 'நிறுத்தக் கோட்டுக்குப் பின்னால் நிறுத்திக் காத்திருங்கள்.'),
    concept('Green light, but the exit across the junction is blocked', 'කොළ එළිය ඇති නමුත් හන්දියෙන් පිටවීම අවහිරයි', 'பச்சை விளக்கு எரிகிறது, ஆனால் சந்திப்பின் மறுபுறம் அடைக்கப்பட்டுள்ளது', 'Wait until there is room to clear the junction.', 'හන්දිය සම්පූර්ණයෙන් පසු කිරීමට ඉඩ ඇතිවන තුරු රැඳෙන්න.', 'சந்திப்பை முழுமையாகக் கடக்க இடம் கிடைக்கும் வரை காத்திருங்கள்.'),
    concept('Amber light and enough distance to stop safely', 'කහ එළිය දැල්වෙන අතර ආරක්ෂිතව නැවැත්විය හැක', 'மஞ்சள் விளக்கு எரிகிறது, பாதுகாப்பாக நிறுத்தப் போதிய தூரம் உள்ளது', 'Slow down and stop before the line.', 'වේගය අඩු කර රේඛාවට පෙර නවත්වන්න.', 'வேகத்தைக் குறைத்து கோட்டுக்கு முன் நிறுத்துங்கள்.'),
    concept('A solid centre line restricting overtaking', 'ඉස්සර කිරීම සීමා කරන අඛණ්ඩ මැද රේඛාව', 'முந்திச் செல்லுதலைக் கட்டுப்படுத்தும் தொடர்ச்சியான நடுக்கோடு', 'Stay on your side and do not cross the line to overtake.', 'ඔබේ පැත්තේ රැඳී සිටින්න. ඉස්සර කිරීමට රේඛාව හරහා නොයන්න.', 'உங்கள் பக்கத்திலேயே இருங்கள். முந்துவதற்காகக் கோட்டைக் கடக்காதீர்கள்.'),
    concept('A zebra crossing with someone already walking across', 'පදික මාරුවක දැනටමත් පාර හරහා යන අයෙක්', 'வரிக்கடவையில் ஒருவர் ஏற்கனவே நடந்து கடக்கிறார்', 'Give way and wait until the crossing is clear.', 'පදිකයාට ඉඩ දී මාරුව හිස් වනතුරු රැඳෙන්න.', 'நடப்பவருக்கு வழிவிட்டு கடவை தெளிவாகும் வரை காத்திருங்கள்.'),
    concept('A traffic officer signals you to stop', 'රථවාහන නිලධාරියෙක් නවත්වන්නැයි සංඥා කරයි', 'போக்குவரத்து அதிகாரி நிறுத்தச் சமிக்ஞை செய்கிறார்', 'Follow the officer’s instruction and stop safely.', 'නිලධාරියාගේ උපදෙස් අනුව ආරක්ෂිතව නවත්වන්න.', 'அதிகாரியின் அறிவுறுத்தலைப் பின்பற்றி பாதுகாப்பாக நிறுத்துங்கள்.'),
  ]},
  { title: ['Junctions and manoeuvres', 'හංදි හා රිය හැසිරවීම', 'சந்திப்புகளும் வாகன இயக்கமும்'], items: [
    concept('Before changing lanes', 'මංතීරුව වෙනස් කිරීමට පෙර', 'பாதையை மாற்றுவதற்கு முன்', 'Check mirrors and the blind spot, signal, and move only into a safe gap.', 'දර්පණ සහ නොපෙනෙන කොටස බලන්න. සංඥා කර ආරක්ෂිත හිඩැසක් ඇති විට පමණක් මාරුවන්න.', 'கண்ணாடிகளையும் மறைவுப் பகுதியையும் பாருங்கள். சமிக்ஞை செய்து பாதுகாப்பான இடைவெளியில் மட்டுமே மாறுங்கள்.'),
    concept('When approaching a roundabout entry', 'වටරවුමකට ඇතුළු වීමට ආසන්න වන විට', 'சுற்றுவட்டத்தில் நுழைவதற்கு முன்', 'Read the signs and markings, and yield to traffic already circulating where required.', 'සංඥා හා සලකුණු බලන්න. අවශ්‍ය තැන වටරවුමේ ගමන් කරන වාහනවලට ඉඩ දෙන්න.', 'சின்னங்களையும் குறியீடுகளையும் பாருங்கள். தேவையான இடத்தில் சுற்றிவரும் வாகனங்களுக்கு வழிவிடுங்கள்.'),
    concept('Before reversing where the rear view is blocked', 'පිටුපස නොපෙනෙන තැනක පසුපසට යාමට පෙර', 'பின்புறக் காட்சி மறைக்கப்பட்ட இடத்தில் பின்னோக்கிச் செல்லும் முன்', 'Check all around and get help to guide you if needed.', 'වටපිටාව බලන්න. අවශ්‍ය නම් මඟ පෙන්වීමට සහාය ගන්න.', 'சுற்றுப்புறத்தைப் பாருங்கள். தேவைப்பட்டால் வழிகாட்ட ஒருவரின் உதவியைப் பெறுங்கள்.'),
    concept('Turning left beside a cyclist', 'පාපැදිකරුවෙකු අසල වමට හැරෙන විට', 'மிதிவண்டி ஓட்டுநருக்கு அருகில் இடப்புறம் திரும்பும்போது', 'Wait for the cyclist to clear your path before turning.', 'හැරීමට පෙර පාපැදිකරු ඔබේ මාර්ගයෙන් ඉවත් වනතුරු රැඳෙන්න.', 'திரும்புவதற்கு முன் மிதிவண்டி உங்கள் பாதையைக் கடந்து செல்லட்டும்.'),
    concept('Moving off from the side of the road', 'මාර්ගය අයිනෙන් පිටත් වන විට', 'சாலையோரத்திலிருந்து புறப்படும்போது', 'Check for approaching road users and join the flow only when safe.', 'ළඟාවන මාර්ග පරිශීලකයින් බලන්න. ආරක්ෂිත වන විට පමණක් ගමනට එක්වන්න.', 'அணுகும் சாலைப் பயனாளர்களைக் கவனித்து பாதுகாப்பானபோது மட்டும் போக்குவரத்துடன் இணையுங்கள்.'),
    concept('Passing a parked vehicle that may open a door', 'දොර විවෘත විය හැකි නවතා ඇති වාහනයක් පසු කරන විට', 'கதவு திறக்கப்படக்கூடிய நிறுத்திய வாகனத்தைக் கடக்கும்போது', 'Leave enough space for a door to open and be ready to slow down.', 'දොරක් විවෘත කිරීමට ඉඩ තබා, වේගය අඩු කිරීමට සූදානම් වන්න.', 'கதவு திறக்கப் போதிய இடைவெளி விட்டு வேகத்தைக் குறைக்கத் தயாராகுங்கள்.'),
  ]},
  { title: ['Safe speed and distance', 'ආරක්ෂිත වේගය හා පරතරය', 'பாதுகாப்பான வேகமும் இடைவெளியும்'], items: [
    concept('Following another vehicle in heavy rain', 'තද වැස්සේ වෙනත් වාහනයක් පසුපස යාම', 'கடும் மழையில் மற்றொரு வாகனத்தைப் பின்தொடர்தல்', 'Increase the following gap because it can take longer to stop.', 'නැවැත්වීමට වැඩි කාලයක් ගත විය හැකි නිසා පරතරය වැඩි කරන්න.', 'நிறுத்த அதிக நேரம் ஆகலாம் என்பதால் பின்தொடரும் இடைவெளியை அதிகரியுங்கள்.'),
    concept('Visibility becomes poor in fog', 'මීදුම නිසා දෘශ්‍යතාව අඩු වේ', 'மூடுபனியால் பார்வை குறைகிறது', 'Drive slowly enough to stop within the road you can see.', 'ඔබට පෙනෙන දුර තුළ නැවැත්විය හැකි වේගයකින් පදවන්න.', 'தெரியும் தூரத்திற்குள் நிறுத்தக்கூடிய வேகத்தில் ஓட்டுங்கள்.'),
    concept('Another vehicle is following too closely', 'පසුපස වාහනය ඉතා ළඟින් එයි', 'பின்னால் வரும் வாகனம் மிக அருகில் வருகிறது', 'Leave more space ahead, so you can slow gradually.', 'මෘදුව වේගය අඩු කිරීමට ඉදිරියෙන් වැඩි ඉඩක් තබන්න.', 'மெதுவாக வேகத்தைக் குறைக்க முன்னால் கூடுதல் இடைவெளி விடுங்கள்.'),
    concept('You approach a blind crest', 'ඉදිරිය නොපෙනෙන කඳු මුදුනකට ළඟා වේ', 'மறுபுறம் தெரியாத மேட்டின் உச்சியை அணுகுகிறீர்கள்', 'Stay in lane and avoid overtaking with the view blocked.', 'ඔබේ මංතීරුවේ සිටින්න. දර්ශනය අවහිර විට ඉස්සර නොකරන්න.', 'உங்கள் பாதையில் இருங்கள். பார்வை மறைந்திருக்கும்போது முந்தாதீர்கள்.'),
    concept('You are approaching a steep downhill section', 'බෑවුම් සහිත පහළ මාර්ගයකට ළඟා වේ', 'கடும் இறக்கத்தை அணுகுகிறீர்கள்', 'Select a suitable lower gear before descending to help control speed.', 'වේගය පාලනයට බැසීමට පෙර සුදුසු පහළ ගියරයක් තෝරන්න.', 'வேகத்தைக் கட்டுப்படுத்த இறங்குவதற்கு முன் பொருத்தமான குறைந்த கியரைத் தேர்ந்தெடுங்கள்.'),
    concept('Oncoming headlights make it hard to see at night', 'රාත්‍රියේ ඉදිරියෙන් එන ප්‍රධාන ලාම්පු නිසා දර්ශනය අපහසුයි', 'இரவில் எதிர்வரும் முன்விளக்குகள் பார்வையைப் பாதிக்கின்றன', 'Reduce speed and use your lane edge as a guide without staring at the lights.', 'වේගය අඩු කරන්න. ආලෝකය දෙස නොබලා ඔබේ මංතීරුවේ දාරය මඟපෙන්වීමක් ලෙස භාවිතා කරන්න.', 'வேகத்தைக் குறைத்து விளக்குகளை உற்றுப் பார்க்காமல் உங்கள் பாதையின் ஓரத்தைக் கவனியுங்கள்.'),
  ]},
  { title: ['People and hazards', 'මාර්ග පරිශීලකයින් හා අවදානම්', 'சாலைப் பயனாளர்களும் அபாயங்களும்'], items: [
    concept('Passing a cyclist on an open road', 'විවෘත මාර්ගයක පාපැදිකරුවෙකු පසු කිරීම', 'திறந்த சாலையில் மிதிவண்டியை முந்துதல்', 'Wait for a safe gap and pass slowly with plenty of side clearance.', 'ආරක්ෂිත හිඩැසක් ලැබෙනතුරු රැඳී, පැත්තෙන් හොඳ පරතරයක් තබා මෘදුව පසු කරන්න.', 'பாதுகாப்பான இடம் கிடைக்கும் வரை காத்திருந்து போதிய பக்க இடைவெளியுடன் மெதுவாக முந்துங்கள்.'),
    concept('A ball rolls into the road ahead', 'ඉදිරියෙන් බෝලයක් මාර්ගයට පෙරළී එයි', 'முன்னால் ஒரு பந்து சாலைக்குள் உருண்டு வருகிறது', 'Slow down and be ready to stop for a child following it.', 'වේගය අඩු කර බෝලය පසුපස එන දරුවෙකු වෙනුවෙන් නැවතීමට සූදානම් වන්න.', 'வேகத்தைக் குறைத்து பந்தைப் பின்தொடரும் குழந்தைக்காக நிறுத்தத் தயாராகுங்கள்.'),
    concept('A bus is stopped at a bus stop', 'බසයක් බස් නැවතුමේ නවතා ඇත', 'பேருந்து நிறுத்தத்தில் பேருந்து நிற்கிறது', 'Watch for people stepping out from around the bus.', 'බසය වටා සිට මාර්ගයට එන අය ගැන විමසිලිමත් වන්න.', 'பேருந்தைச் சுற்றி சாலைக்கு வரக்கூடியவர்களைக் கவனியுங்கள்.'),
    concept('An emergency vehicle approaches with lights and siren', 'හදිසි සේවා රථයක් ආලෝක හා සයිරන් සමඟ ළඟා වේ', 'அவசர வாகனம் விளக்குகளுடனும் ஒலியுடனும் அணுகுகிறது', 'Make room safely without creating another hazard.', 'වෙනත් අවදානමක් ඇති නොකර ආරක්ෂිතව ඉඩ දෙන්න.', 'வேறொரு அபாயத்தை உருவாக்காமல் பாதுகாப்பாக வழிவிடுங்கள்.'),
    concept('A pedestrian is waiting beside a crossing', 'පදිකයෙක් මාරුව අසල රැඳී සිටී', 'ஒருவர் கடவையின் அருகே காத்திருக்கிறார்', 'Slow on approach and be ready to give way.', 'ළඟා වන විට වේගය අඩු කර ඉඩ දීමට සූදානම් වන්න.', 'அணுகும்போது வேகத்தைக் குறைத்து வழிவிடத் தயாராகுங்கள்.'),
    concept('An animal is standing close to the carriageway', 'සතෙකු මාර්ගයට ඉතා ආසන්නයේ සිටී', 'ஒரு விலங்கு சாலைக்கு மிக அருகில் நிற்கிறது', 'Reduce speed and avoid startling it with sudden horn use.', 'වේගය අඩු කර හදිසියේ නළාව හඬවා සතා බිය ගන්වන්න එපා.', 'வேகத்தைக் குறைத்து திடீரென ஒலிப்பானைப் பயன்படுத்தி விலங்கைப் பயமுறுத்தாதீர்கள்.'),
  ]},
  { title: ['Vehicle checks', 'වාහනය පරීක්ෂා කිරීම', 'வாகனச் சோதனைகள்'], items: [
    concept('Checking tyres before a journey', 'ගමනකට පෙර ටයර් පරීක්ෂා කිරීම', 'பயணத்திற்கு முன் டயர்களைச் சோதித்தல்', 'Check pressure and look for damage or worn tread.', 'වායු පීඩනය, හානි සහ ගෙවී ඇති කට්ට පරීක්ෂා කරන්න.', 'காற்றழுத்தம், சேதம் மற்றும் தேய்ந்த தடங்களைச் சோதியுங்கள்.'),
    concept('Setting the driver’s seat before moving', 'පිටත් වීමට පෙර රියදුරු අසුන සකස් කිරීම', 'புறப்படுவதற்கு முன் ஓட்டுநர் இருக்கையைச் சரிசெய்தல்', 'Set the seat so you can fully use the pedals and see the road clearly.', 'පැඩල් සම්පූර්ණයෙන් භාවිතා කිරීමටත් මාර්ගය පැහැදිලිව දැකීමටත් අසුන සකස් කරන්න.', 'பெடல்களை முழுமையாகப் பயன்படுத்தவும் சாலையைத் தெளிவாகப் பார்க்கவும் இருக்கையைச் சரிசெய்யுங்கள்.'),
    concept('An engine-temperature warning appears while driving', 'ධාවනයේදී එන්ජින් උෂ්ණත්ව අනතුරු ඇඟවීමක් දිස් වේ', 'ஓட்டும்போது இயந்திர வெப்பநிலை எச்சரிக்கை தோன்றுகிறது', 'Stop in a safe place and check the vehicle guidance before continuing.', 'ආරක්ෂිත ස්ථානයක නවතා, නැවත යාමට පෙර වාහනයේ උපදෙස් බලන්න.', 'பாதுகாப்பான இடத்தில் நிறுத்தி தொடர்வதற்கு முன் வாகன வழிகாட்டியைப் பாருங்கள்.'),
    concept('The windscreen is misted inside', 'ඉදිරි වීදුරුව ඇතුළතින් මීදුම් වී ඇත', 'முன்கண்ணாடியின் உட்புறத்தில் பனி படிந்துள்ளது', 'Clear it with the demister before driving on.', 'ඉදිරියට යාමට පෙර මීදුම ඉවත් කරන උපකරණයෙන් එය පැහැදිලි කරන්න.', 'தொடர்ந்து ஓட்டுவதற்கு முன் பனி அகற்றியைப் பயன்படுத்தி கண்ணாடியைத் தெளிவாக்குங்கள்.'),
    concept('Preparing passengers before moving off', 'පිටත් වීමට පෙර මගීන් සූදානම් කිරීම', 'புறப்படுவதற்கு முன் பயணிகளைத் தயார்செய்தல்', 'Check that everyone is seated and wearing a seat belt where fitted.', 'සියලු දෙනා අසුන්ගෙන ඇති බවත් සවි කළ තැන්වල ආසන පටි පැළඳ ඇති බවත් බලන්න.', 'அனைவரும் அமர்ந்துள்ளார்களா, பொருத்தப்பட்டுள்ள இருக்கைப் பட்டைகளை அணிந்துள்ளார்களா எனச் சரிபாருங்கள்.'),
    concept('Checking lights before night driving', 'රාත්‍රියේ පදවීමට පෙර ලාම්පු පරීක්ෂා කිරීම', 'இரவில் ஓட்டுவதற்கு முன் விளக்குகளைச் சோதித்தல்', 'Check that headlights, rear lights, brake lights and indicators work.', 'ඉදිරි, පසුපස, තිරිංග හා දිශා ලාම්පු ක්‍රියා කරන බව බලන්න.', 'முன்விளக்கு, பின்விளக்கு, பிரேக் விளக்கு மற்றும் திருப்பு விளக்குகள் வேலை செய்கிறதா எனச் சோதியுங்கள்.'),
  ]},
  { title: ['Driver decisions', 'රියදුරු තීරණ', 'ஓட்டுநரின் முடிவுகள்'], items: [
    concept('You are too tired to concentrate', 'අවධානය යොමු කිරීමට නොහැකි තරම් වෙහෙසයි', 'கவனம் செலுத்த முடியாத அளவுக்குச் சோர்வாக இருக்கிறீர்கள்', 'Stop somewhere safe and rest before continuing.', 'ආරක්ෂිත තැනක නවතා ඉදිරියට යාමට පෙර විවේක ගන්න.', 'பாதுகாப்பான இடத்தில் நிறுத்தி ஓய்வெடுத்த பின் தொடருங்கள்.'),
    concept('Your phone rings while you are driving', 'පදවන අතරතුර දුරකථනය නාද වේ', 'ஓட்டும்போது தொலைபேசி ஒலிக்கிறது', 'Leave the phone alone until you are safely parked.', 'ආරක්ෂිතව නවතා තබන තුරු දුරකථනය භාවිතා නොකරන්න.', 'பாதுகாப்பாக நிறுத்தும் வரை தொலைபேசியைப் பயன்படுத்தாதீர்கள்.'),
    concept('You have been drinking alcohol', 'ඔබ මත්පැන් පානය කර ඇත', 'நீங்கள் மது அருந்தியுள்ளீர்கள்', 'Arrange another way to travel and do not drive.', 'ගමනට වෙනත් ක්‍රමයක් යොදාගන්න. වාහනය පදවන්න එපා.', 'வேறொரு பயண முறையை ஏற்பாடு செய்யுங்கள். வாகனம் ஓட்டாதீர்கள்.'),
    concept('You miss your turn on a busy road', 'කාර්යබහුල මාර්ගයක ඔබේ හැරීම මඟ හැරේ', 'பரபரப்பான சாலையில் திருப்பத்தைத் தவறவிட்டீர்கள்', 'Continue to a safe place to change route.', 'මාර්ගය වෙනස් කිරීමට ආරක්ෂිත තැනක් ලැබෙනතුරු ඉදිරියට යන්න.', 'பாதையை மாற்றப் பாதுகாப்பான இடம் கிடைக்கும் வரை தொடருங்கள்.'),
    concept('Your vehicle breaks down in traffic', 'ගමනාගමනය අතරතුර වාහනය බිඳ වැටේ', 'போக்குவரத்தில் உங்கள் வாகனம் பழுதடைகிறது', 'Move out of traffic if safe, warn others and arrange help.', 'ආරක්ෂිත නම් ගමනාගමනයෙන් ඉවත් වී අනෙක් අයට අනතුරු අඟවා සහාය ලබාගන්න.', 'பாதுகாப்பானால் போக்குவரத்திலிருந்து விலகி, பிறரை எச்சரித்து உதவி பெறுங்கள்.'),
    concept('An injured person needs help after a crash', 'අනතුරකින් පසු තුවාල ලැබූ අයෙකුට සහාය අවශ්‍යයි', 'விபத்துக்குப் பின் காயமுற்ற ஒருவருக்கு உதவி தேவை', 'Make the scene safe, call emergency help and avoid unnecessary movement of the casualty.', 'ස්ථානය ආරක්ෂිත කර හදිසි සහාය අමතන්න. තුවාලකරු අනවශ්‍ය ලෙස නොසොලවන්න.', 'இடத்தைப் பாதுகாப்பாக்கி அவசர உதவியை அழையுங்கள். காயமுற்றவரை தேவையின்றி நகர்த்தாதீர்கள்.'),
  ]},
];

export const paperCount = 5;
export const questionCount = 40;
export const examMinutes = 60;
export const passMark = 30;

function translate(value: Text, medium: Medium) {
  return value[media.indexOf(medium)];
}

const prompts: Text = ['Choose the correct meaning or safest action', 'නිවැරදි අර්ථය හෝ ආරක්ෂිතම ක්‍රියාව තෝරන්න', 'சரியான பொருளை அல்லது பாதுகாப்பான செயலைத் தேர்ந்தெடுங்கள்'];

const signs = [
  ['LK_road_sign_PRS-01.svg.webp', 'Vienna_Convention_road_sign_B1-V1.svg.webp', 'LK_road_sign_PHS-01.svg.webp',
    'LK_road_sign_RSS-05.svg.webp', 'LK_road_sign_MNS-03.svg.webp', 'LK_road_sign_PHS-03.svg.webp'],
  ['LK_Road_sign_DWS-33.svg.webp', 'LK_Road_sign_DWS-05.svg.webp', 'LK_Road_sign_DWS-29.svg.webp',
    'LK_Road_sign_DWS-35.svg.webp', 'LK_Road_sign_DWS-09.svg.webp', 'LK_Road_sign_DWS-36.svg.webp'],
  ['Traffic_lights_dark_red.svg.webp', 'Traffic_lights_dark_green.svg.webp', 'Traffic_lights_dark_yellow.svg.webp'],
];

export function lectures(medium: Medium) {
  const lessons = [...topics, ...drivingInstructions].map(({ title, items }, index) => ({
    id: index + 1, title: translate(title, medium),
    category: index < topics.length ? 'theory' : 'instructions',
    cards: items.map(([scenario, answer], card) => ({
      title: translate(scenario, medium), explanation: translate(answer, medium),
      sign: signs[index]?.[card] ?? null,
    })),
  }));
  return [
    ...lessons,
    ...roadSignGroups.map(({ title, signs }, index) => ({
      id: lessons.length + index + 1,
      title: translate(title, medium),
      category: 'signs',
      cards: signs.map(([sign, ...captions]) => ({
        title: translate(captions, medium),
        explanation: '',
        sign,
      })),
    })),
  ];
}

export function paper(number: number, medium: Medium) {
  const bank = topics.flatMap(({ items }, topic) => items.map((item, index) => ({ item, items, index, topic })));
  return Array.from({ length: questionCount }, (_, position) => {
    const { item, items, index, topic } = bank[(position * 5 + (number - 1) * 9) % bank.length];
    const correct = (position + topic + number) % 4;
    const distractors = [1, 2, 4].map((offset) => translate(items[(index + offset + (number % 2)) % items.length][1], medium));
    const explanation = translate(item[1], medium);
    distractors.splice(correct, 0, explanation);
    return {
      question: `${translate(prompts, medium)} · ${translate(item[0], medium)}`,
      options: distractors,
      sign: signs[topic]?.[index] ?? null,
      correct,
      explanation,
    };
  });
}
