export type SmsMedium = 'en' | 'si' | 'ta';
export type LocalizedSms = Record<SmsMedium, string>;

export function smsMedium(value: unknown): SmsMedium {
  return value === 'si' || value === 'ta' ? value : 'en';
}

const school: LocalizedSms = {
  en: 'Ruwansiri Driving School',
  si: 'රුවන්සිරි රියදුරු පාසල',
  ta: 'ருவன்சிறி சாரதி பயிற்சிப் பள்ளி',
};

export function learnerMessage(medium: unknown, text: LocalizedSms) {
  const language = smsMedium(medium);
  const english = `${school.en}: ${text.en}`;
  return language === 'en' ? english : `${school[language]}: ${text[language]}\n\n${english}`;
}

const money = new Intl.NumberFormat('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function registrationWelcome(reference: string): LocalizedSms {
  return {
    en: `Thank you for choosing Ruwansiri Driving School! A warm welcome to our driving school family. Your registration ${reference} is confirmed. Stay tuned for updates on your driving journey. We look forward to helping you become a confident driver!`,
    si: `රුවන්සිරි රියදුරු පාසල තෝරා ගැනීම ගැන ස්තුතියි! ඔබව සාදරයෙන් පිළිගනිමු. ඔබගේ ${reference} ලියාපදිංචිය තහවුරු කර ඇත. ඉදිරි පුහුණු කටයුතු පිළිබඳ පණිවිඩ ගැන අවධානයෙන් සිටින්න. ඔබට විශ්වාසයෙන් රිය පැදවීමට අපි සහාය වන්නෙමු.`,
    ta: `ருவன்சிறி சாரதி பயிற்சிப் பள்ளியைத் தேர்வு செய்ததற்கு நன்றி! உங்களை அன்புடன் வரவேற்கிறோம். உங்கள் ${reference} பதிவு உறுதிசெய்யப்பட்டது. பயிற்சி தொடர்பான அடுத்த அறிவிப்புகளைக் கவனியுங்கள். நம்பிக்கையுடன் வாகனம் ஓட்ட உங்களுக்கு உதவுகிறோம்.`,
  };
}

export function paymentConfirmation(receipt: string, amount: number, paid: number, balance: number): LocalizedSms {
  const lkr = (cents: number) => `LKR ${money.format(cents / 100)}`;
  const reference = `RC-${receipt.padStart(6, '0')}`;
  return {
    en: `Thank you for your payment of ${lkr(amount)}. Receipt ${reference}. Total paid: ${lkr(paid)}. Remaining balance: ${lkr(balance)}. Thank you for choosing Ruwansiri Driving School!`,
    si: `ඔබ ගෙවූ ${lkr(amount)} සඳහා ස්තුතියි. රිසිට්පත ${reference}. මෙතෙක් ගෙවූ මුළු මුදල: ${lkr(paid)}. ඉතිරි මුදල: ${lkr(balance)}. අප තෝරා ගැනීම ගැන ස්තුතියි!`,
    ta: `நீங்கள் செலுத்திய ${lkr(amount)} தொகைக்கு நன்றி. ரசீது ${reference}. மொத்தம் செலுத்தியது: ${lkr(paid)}. மீதித் தொகை: ${lkr(balance)}. எங்களைத் தேர்வு செய்ததற்கு நன்றி!`,
  };
}

export function extraLessonPayment(amount: number, lessons: number, paid: number, balance: number): LocalizedSms {
  const lkr = (value: number) => `LKR ${money.format(value)}`;
  return {
    en: `Thank you for your extra lesson payment of ${lkr(amount)}. ${lessons} additional lesson(s) credited. Total paid including extra lessons: ${lkr(paid)}. Remaining package balance: ${lkr(balance)}.`,
    si: `අමතර පුහුණු පාඩම් සඳහා ගෙවූ ${lkr(amount)} ගැන ස්තුතියි. අමතර පාඩම් ${lessons}ක් එකතු කර ඇත. අමතර පාඩම් ඇතුළුව ගෙවූ මුළු මුදල: ${lkr(paid)}. පැකේජයේ ඉතිරි මුදල: ${lkr(balance)}.`,
    ta: `கூடுதல் பயிற்சிக்காகச் செலுத்திய ${lkr(amount)} தொகைக்கு நன்றி. ${lessons} கூடுதல் பாடங்கள் சேர்க்கப்பட்டன. கூடுதல் பாடங்கள் உட்பட மொத்தம் செலுத்தியது: ${lkr(paid)}. பயிற்சித் தொகுப்பின் மீதி: ${lkr(balance)}.`,
  };
}

export function paymentPlan(date: string): LocalizedSms {
  return {
    en: `Your training payment schedule has been updated. Your next instalment is due on ${date}. Contact your branch for the full schedule.`,
    si: `ඔබගේ පුහුණු ගෙවීම් කාලසටහන යාවත්කාලීන කර ඇත. ඊළඟ වාරිකය ${date} දින ගෙවිය යුතුය. සම්පූර්ණ කාලසටහන සඳහා ශාඛාව අමතන්න.`,
    ta: `உங்கள் பயிற்சிக் கட்டண அட்டவணை புதுப்பிக்கப்பட்டது. அடுத்த தவணையை ${date} அன்று செலுத்த வேண்டும். முழு அட்டவணைக்கு உங்கள் கிளையைத் தொடர்புகொள்ளுங்கள்.`,
  };
}

export function instalmentReminder(date: string, today: boolean): LocalizedSms {
  return {
    en: `Friendly reminder: your training payment instalment is due ${today ? 'today' : 'tomorrow'} (${date}). Please arrange your payment with your branch. Thank you!`,
    si: `මතක් කිරීමයි: ඔබගේ පුහුණු ගෙවීම් වාරිකය ${today ? 'අද' : 'හෙට'} (${date}) ගෙවිය යුතුය. කරුණාකර ශාඛාව හරහා ගෙවීම සකස් කරන්න. ස්තුතියි!`,
    ta: `நினைவூட்டல்: உங்கள் பயிற்சிக் கட்டணத் தவணை ${today ? 'இன்று' : 'நாளை'} (${date}) செலுத்தப்பட வேண்டும். உங்கள் கிளை மூலம் கட்டணத்தைச் செலுத்த ஏற்பாடு செய்யுங்கள். நன்றி!`,
  };
}

function lessonTime(at: string, medium: SmsMedium) {
  return new Intl.DateTimeFormat(`${medium}-LK`, {
    timeZone: 'Asia/Colombo', dateStyle: 'medium', timeStyle: 'short',
  }).format(new Date(at));
}

export function bookingMessage(at: string, action: 'booked' | 'rescheduled' | 'cancelled' | 'reminder'): LocalizedSms {
  const en = lessonTime(at, 'en'), si = lessonTime(at, 'si'), ta = lessonTime(at, 'ta');
  switch (action) {
    case 'booked': return {
      en: `Your driving lesson is confirmed for ${en}. Check your student portal for details.`,
      si: `ඔබගේ රියදුරු පුහුණු පාඩම ${si} සඳහා තහවුරු කර ඇත. විස්තර සඳහා ශිෂ්‍ය ද්වාරය බලන්න.`,
      ta: `உங்கள் வாகன ஓட்டப் பயிற்சி ${ta} அன்று உறுதிசெய்யப்பட்டது. விவரங்களுக்கு மாணவர் தளத்தைப் பாருங்கள்.`,
    };
    case 'rescheduled': return {
      en: `Your driving lesson is rescheduled for ${en}. Check your student portal for details.`,
      si: `ඔබගේ රියදුරු පුහුණු පාඩම ${si} සඳහා නැවත කාලසටහන්ගත කර ඇත. විස්තර සඳහා ශිෂ්‍ය ද්වාරය බලන්න.`,
      ta: `உங்கள் வாகன ஓட்டப் பயிற்சி ${ta} என மாற்றப்பட்டுள்ளது. விவரங்களுக்கு மாணவர் தளத்தைப் பாருங்கள்.`,
    };
    case 'cancelled': return {
      en: `Your driving lesson on ${en} was cancelled. Please rebook in the student portal.`,
      si: `${si} පැවැත්වීමට නියමිත ඔබගේ පුහුණු පාඩම අවලංගු කර ඇත. ශිෂ්‍ය ද්වාරයෙන් නැවත වෙන්කර ගන්න.`,
      ta: `${ta} அன்று இருந்த உங்கள் பயிற்சி ரத்துசெய்யப்பட்டது. மாணவர் தளத்தில் புதிய நேரத்தை முன்பதிவு செய்யுங்கள்.`,
    };
    case 'reminder': return {
      en: `Reminder: your lesson is on ${en}. Bring your student ID.`,
      si: `මතක් කිරීමයි: ඔබගේ පුහුණු පාඩම ${si} පැවැත්වේ. ඔබගේ ශිෂ්‍ය හැඳුනුම්පත රැගෙන එන්න.`,
      ta: `நினைவூட்டல்: உங்கள் பயிற்சி ${ta} அன்று நடைபெறும். மாணவர் அடையாள அட்டையைக் கொண்டு வாருங்கள்.`,
    };
  }
}

export const lessonRecorded: LocalizedSms = {
  en: 'Your driving lesson has been recorded. Keep practising and check your student portal for your progress.',
  si: 'ඔබගේ රියදුරු පුහුණු පාඩම සටහන් කර ඇත. දිගටම පුහුණු වන්න. ඔබගේ ප්‍රගතිය සඳහා ශිෂ්‍ය ද්වාරය බලන්න.',
  ta: 'உங்கள் வாகன ஓட்டப் பயிற்சி பதிவு செய்யப்பட்டது. தொடர்ந்து பயிற்சி செய்யுங்கள். உங்கள் முன்னேற்றத்தை மாணவர் தளத்தில் பாருங்கள்.',
};

export const lessonCompleted: LocalizedSms = {
  en: 'Well done on completing your driving lesson! Your instructor has recorded your progress. Keep practising and check your student portal for feedback.',
  si: 'පුහුණු පාඩම සාර්ථකව අවසන් කිරීම ගැන සුබ පැතුම්! උපදේශකවරයා ඔබගේ ප්‍රගතිය සටහන් කර ඇත. දිගටම පුහුණු වන්න. අදහස් සඳහා ශිෂ්‍ය ද්වාරය බලන්න.',
  ta: 'பயிற்சியை முடித்ததற்கு வாழ்த்துகள்! பயிற்றுநர் உங்கள் முன்னேற்றத்தைப் பதிவு செய்துள்ளார். தொடர்ந்து பயிற்சி செய்யுங்கள். கருத்துகளுக்கு மாணவர் தளத்தைப் பாருங்கள்.',
};

type ExamType = 'written' | 'practical' | 'retest';
const examLabels: Record<ExamType, LocalizedSms> = {
  written: { en: 'written exam', si: 'ලිඛිත විභාගය', ta: 'எழுத்துப் பரீட்சை' },
  practical: { en: 'practical driving test', si: 'ප්‍රායෝගික රියදුරු පරීක්ෂණය', ta: 'நடைமுறை ஓட்டப் பரீட்சை' },
  retest: { en: 'retest', si: 'නැවත පරීක්ෂණය', ta: 'மறுபரீட்சை' },
};

function marksText(marks?: number | null): LocalizedSms {
  return marks === undefined || marks === null ? { en: '', si: '', ta: '' } : {
    en: ` Recorded marks: ${marks}.`, si: ` ලබාගත් ලකුණු: ${marks}.`, ta: ` பெற்ற புள்ளிகள்: ${marks}.`,
  };
}

export function examScheduled(type: ExamType, date: string, reminder = false): LocalizedSms {
  const label = examLabels[type];
  const englishLabel = reminder ? ({ written: 'written test', practical: 'practical test', retest: 'retest' })[type] : label.en;
  return {
    en: `Your DMT ${englishLabel} is scheduled for ${date}. ${reminder ? 'Contact your branch for details.' : 'Please contact your branch for reporting details. Good luck!'}`,
    si: `ඔබගේ මෝටර් රථ ප්‍රවාහන දෙපාර්තමේන්තුවේ ${label.si} ${date} දින පැවැත්වේ. වැඩි විස්තර සඳහා ඔබගේ ශාඛාව අමතන්න. සුබ පැතුම්!`,
    ta: `உங்கள் மோட்டார் போக்குவரத்துத் திணைக்கள ${label.ta} ${date} அன்று நடைபெறவுள்ளது. மேலதிக விவரங்களுக்கு உங்கள் கிளையைத் தொடர்புகொள்ளுங்கள். வாழ்த்துகள்!`,
  };
}

export function examResult(type: 'written' | 'practical', date: string, result: 'Passed' | 'Failed' | 'Cancelled' | 'Absent', marks?: number): LocalizedSms {
  const label = examLabels[type], score = marksText(marks);
  if (result === 'Passed') return {
    en: `Congratulations! You passed your DMT ${label.en} on ${date}.${score.en} We are proud of your progress. Contact your branch for the next steps.`,
    si: `සුබ පැතුම්! ඔබ ${date} දින පැවති ${label.si} සමත් වී ඇත.${score.si} ඉදිරි කටයුතු සඳහා ශාඛාව අමතන්න.`,
    ta: `வாழ்த்துகள்! ${date} அன்று நடைபெற்ற ${label.ta}யில் நீங்கள் சித்தியடைந்துள்ளீர்கள்.${score.ta} அடுத்த நடவடிக்கைகளுக்கு உங்கள் கிளையைத் தொடர்புகொள்ளுங்கள்.`,
  };
  if (result === 'Failed') return {
    en: `Your DMT ${label.en} result for ${date} is unsuccessful.${score.en} Keep going! We are here to help you prepare for your next attempt.`,
    si: `${date} දින පැවති ${label.si} ඔබ අසමත් වී ඇත.${score.si} අධෛර්ය නොවන්න! ඊළඟ උත්සාහය සඳහා සූදානම් වීමට අපි සහාය වන්නෙමු.`,
    ta: `${date} அன்று நடைபெற்ற ${label.ta}யில் நீங்கள் சித்தியடையவில்லை.${score.ta} மனம் தளர வேண்டாம்! அடுத்த முயற்சிக்குத் தயாராக நாங்கள் உதவுகிறோம்.`,
  };
  return {
    en: `Your DMT ${label.en} on ${date} is marked ${result.toLowerCase()}. Please contact your branch for next steps.`,
    si: `${date} දිනට නියමිත ${label.si} ${result === 'Cancelled' ? 'අවලංගු කර ඇති' : 'ඔබ නොපැමිණි'} බව සටහන් කර ඇත. ඉදිරි කටයුතු සඳහා ශාඛාව අමතන්න.`,
    ta: `${date} அன்றைய ${label.ta} ${result === 'Cancelled' ? 'ரத்து செய்யப்பட்டதாக' : 'நீங்கள் வருகை தரவில்லை என'} பதிவு செய்யப்பட்டுள்ளது. அடுத்த நடவடிக்கைகளுக்கு உங்கள் கிளையைத் தொடர்புகொள்ளுங்கள்.`,
  };
}

export function examRemoved(type: ExamType, date: string): LocalizedSms {
  const label = examLabels[type];
  return {
    en: `Your previously scheduled ${type === 'retest' ? '' : 'DMT '}${label.en} on ${date} is no longer scheduled. Contact your branch for updated details.`,
    si: `${date} දිනට කලින් නියම කර තිබූ ${label.si} දැන් නියමිත නොවේ. නව විස්තර සඳහා ශාඛාව අමතන්න.`,
    ta: `${date} அன்று முன்னர் திட்டமிடப்பட்ட ${label.ta} தற்போது நடைபெறாது. புதுப்பிக்கப்பட்ட விவரங்களுக்கு உங்கள் கிளையைத் தொடர்புகொள்ளுங்கள்.`,
  };
}

export const dmtReference: LocalizedSms = {
  en: 'Your DMT reference record has been updated. Contact your branch for details.',
  si: 'ඔබගේ මෝටර් රථ ප්‍රවාහන දෙපාර්තමේන්තුවේ යොමු අංක සටහන යාවත්කාලීන කර ඇත. විස්තර සඳහා ශාඛාව අමතන්න.',
  ta: 'உங்கள் மோட்டார் போக்குவரத்துத் திணைக்களக் குறிப்பு பதிவு புதுப்பிக்கப்பட்டது. விவரங்களுக்கு உங்கள் கிளையைத் தொடர்புகொள்ளுங்கள்.',
};
export const permitUpdate: LocalizedSms = {
  en: 'Your learner permit record has been updated. Contact your branch for the next steps.',
  si: 'ඔබගේ පුහුණු අවසරපත්‍ර සටහන යාවත්කාලීන කර ඇත. ඉදිරි කටයුතු සඳහා ශාඛාව අමතන්න.',
  ta: 'உங்கள் பயிலுநர் அனுமதிப் பத்திரப் பதிவு புதுப்பிக்கப்பட்டது. அடுத்த நடவடிக்கைகளுக்கு உங்கள் கிளையைத் தொடர்புகொள்ளுங்கள்.',
};

export function paperworkUpdate(status: 'Preparing' | 'Submitted' | 'Accepted'): LocalizedSms {
  const si = { Preparing: 'සකස් කරමින් පවතී', Submitted: 'ඉදිරිපත් කර ඇත', Accepted: 'අනුමත කර ඇත' };
  const ta = { Preparing: 'தயாரிக்கப்படுகிறது', Submitted: 'சமர்ப்பிக்கப்பட்டுள்ளது', Accepted: 'ஏற்றுக்கொள்ளப்பட்டுள்ளது' };
  return {
    en: `Your DMT paperwork is ${status.toLowerCase()}. Stay tuned for further updates.`,
    si: `ඔබගේ මෝටර් රථ ප්‍රවාහන දෙපාර්තමේන්තුවේ ලේඛන ${si[status]}. ඉදිරි පණිවිඩ ගැන අවධානයෙන් සිටින්න.`,
    ta: `உங்கள் மோட்டார் போக்குவரத்துத் திணைக்கள ஆவணங்கள் ${ta[status]}. அடுத்த அறிவிப்புகளைக் கவனியுங்கள்.`,
  };
}
export const licenceIssued: LocalizedSms = {
  en: 'Your driving licence issuance was recorded. Contact your branch for the next steps.',
  si: 'ඔබගේ රියදුරු බලපත්‍රය නිකුත් කළ බව සටහන් කර ඇත. ඉදිරි කටයුතු සඳහා ශාඛාව අමතන්න.',
  ta: 'உங்கள் சாரதி அனுமதிப்பத்திரம் வழங்கப்பட்டதாகப் பதிவு செய்யப்பட்டது. அடுத்த நடவடிக்கைகளுக்கு உங்கள் கிளையைத் தொடர்புகொள்ளுங்கள்.',
};
export const caseUpdated: LocalizedSms = {
  en: 'Your DMT case has been updated. Please contact your branch for further details.',
  si: 'ඔබගේ මෝටර් රථ ප්‍රවාහන දෙපාර්තමේන්තුවේ ගොනුව යාවත්කාලීන කර ඇත. වැඩි විස්තර සඳහා ශාඛාව අමතන්න.',
  ta: 'உங்கள் மோட்டார் போக்குவரத்துத் திணைக்களக் கோப்பு புதுப்பிக்கப்பட்டது. மேலதிக விவரங்களுக்கு உங்கள் கிளையைத் தொடர்புகொள்ளுங்கள்.',
};
export function customDmtUpdate(title: string, date: string, marks: number | null): LocalizedSms {
  const score = marksText(marks);
  return {
    en: `Your DMT record was updated: ${title} (${date}).${score.en} Please contact your branch for details.`,
    si: `ඔබගේ මෝටර් රථ ප්‍රවාහන දෙපාර්තමේන්තුවේ සටහන යාවත්කාලීන කර ඇත: ${title} (${date}).${score.si} විස්තර සඳහා ශාඛාව අමතන්න.`,
    ta: `உங்கள் மோட்டார் போக்குவரத்துத் திணைக்களப் பதிவு புதுப்பிக்கப்பட்டது: ${title} (${date}).${score.ta} விவரங்களுக்கு உங்கள் கிளையைத் தொடர்புகொள்ளுங்கள்.`,
  };
}

export function studentLogin(medium: unknown, loginUrl: string, username: string, password: string) {
  const language = smsMedium(medium);
  const messages = {
    en: [`${school.en} student login`, loginUrl, `Username: ${username}`, `Temporary password: ${password}`, 'Sign in, change your password, then sign in again with your new password.'],
    si: [`${school.si} ශිෂ්‍ය ගිණුම`, loginUrl, `පරිශීලක නාමය: ${username}`, `තාවකාලික මුරපදය: ${password}`, 'පිවිස මුරපදය වෙනස් කරන්න. ඉන්පසු නව මුරපදයෙන් නැවත පිවිසෙන්න.'],
    ta: [`${school.ta} மாணவர் கணக்கு`, loginUrl, `பயனர்பெயர்: ${username}`, `தற்காலிக கடவுச்சொல்: ${password}`, 'உள்நுழைந்து கடவுச்சொல்லை மாற்றுங்கள். பின்னர் புதிய கடவுச்சொல்லுடன் மீண்டும் உள்நுழையுங்கள்.'],
  };
  const english = messages.en.join('\n');
  return language === 'en' ? english : `${messages[language].join('\n')}\n\n${english}`;
}
