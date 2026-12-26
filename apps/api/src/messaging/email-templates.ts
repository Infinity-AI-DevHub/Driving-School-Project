type Language='en'|'si'|'ta';
const escape=(value:string)=>value.replace(/[&<>"']/g,char=>({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' })[char]!);
const languageOf=(value:unknown):Language=>value==='si'||value==='ta' ? value : 'en';
const languageNames={en:'English',si:'සිංහල',ta:'தமிழ்'};

const words={
  en:{student:'Welcome to Ruwansiri Driving School',staff:'Welcome to the Ruwansiri team',intro:'Your portal account is ready. Use the temporary credentials below to get started.',email:'Email address',mobile:'Mobile number / username',password:'Temporary password',steps:'Your next steps',portal:'Open portal',private:'Keep your password and sign-in code private. If you did not expect this account, contact the driving school.',studentSteps:['Open the portal and sign in using your registered mobile number and temporary password.','Choose a new password when prompted.','Sign in again with your new password, capture your digital ID photo and begin learning.'],staffSteps:['Open the portal and sign in using your staff email and temporary password.','Enter the one-time code sent by email and SMS, then choose a new password.','Sign in again using your new password and the new code. Capture your digital ID photo if requested.','Continue to your assigned workspace. Staff can scan their employee ID at the branch attendance phone to record check-in and check-out.'],otpTitle:'Verify your staff sign-in',otpIntro:'Enter this one-time code on the sign-in page. It expires in 5 minutes. If you did not request it, ignore this message. Never share the code.'},
  si:{student:'රුවන්සිරි රියදුරු පාසලට සාදරයෙන් පිළිගනිමු',staff:'රුවන්සිරි කාර්ය මණ්ඩලයට සාදරයෙන් පිළිගනිමු',intro:'ඔබගේ ද්වාර ගිණුම සූදානම්. ආරම්භ කිරීමට පහත තාවකාලික පිවිසුම් විස්තර භාවිතා කරන්න.',email:'විද්‍යුත් තැපැල් ලිපිනය',mobile:'ජංගම දුරකථන අංකය / පරිශීලක නාමය',password:'තාවකාලික මුරපදය',steps:'ඊළඟ පියවර',portal:'ද්වාරයට පිවිසෙන්න',private:'ඔබගේ මුරපදය සහ පිවිසුම් කේතය රහසිගතව තබා ගන්න. මෙම ගිණුම අපේක්ෂා නොකළේ නම් පාසල අමතන්න.',studentSteps:['ද්වාරයට ගොස් ලියාපදිංචි ජංගම දුරකථන අංකය සහ තාවකාලික මුරපදය ඇතුළත් කරන්න.','ඉල්ලා සිටින විට නව මුරපදයක් තෝරන්න.','නව මුරපදයෙන් නැවත පිවිස ඩිජිටල් හැඳුනුම්පත සඳහා ඡායාරූපය ගෙන ඉගෙනීම ආරම්භ කරන්න.'],staffSteps:['ද්වාරයට ගොස් කාර්ය මණ්ඩල විද්‍යුත් තැපැල් ලිපිනය සහ තාවකාලික මුරපදය ඇතුළත් කරන්න.','විද්‍යුත් තැපෑල සහ SMS මගින් එවන එක්වර භාවිත කේතය ඇතුළත් කර නව මුරපදයක් තෝරන්න.','නව මුරපදය සහ නව කේතය භාවිතා කර නැවත පිවිසෙන්න. අවශ්‍ය නම් ඩිජිටල් හැඳුනුම්පත සඳහා ඡායාරූපය ගන්න.','ඔබට පවරා ඇති වැඩබිම භාවිතා කරන්න. සේවකයින්ට ශාඛාවේ පැමිණීමේ දුරකථනයෙන් හැඳුනුම්පත ස්කෑන් කර පැමිණීම සහ පිටවීම සටහන් කළ හැකිය.'],otpTitle:'කාර්ය මණ්ඩල පිවිසුම තහවුරු කරන්න',otpIntro:'මෙම එක්වර භාවිත කේතය පිවිසුම් පිටුවේ ඇතුළත් කරන්න. එය මිනිත්තු 5කින් කල් ඉකුත් වේ. ඔබ මෙය ඉල්ලුවේ නැතිනම් නොසලකා හරින්න. කේතය කිසිවෙකුට ලබා නොදෙන්න.'},
  ta:{student:'ருவன்சிரி ஓட்டுநர் பள்ளிக்கு வரவேற்கிறோம்',staff:'ருவன்சிரி பணியாளர் குழுவிற்கு வரவேற்கிறோம்',intro:'உங்கள் இணையவாயில் கணக்கு தயாராக உள்ளது. தொடங்க கீழுள்ள தற்காலிக உள்நுழைவு விவரங்களைப் பயன்படுத்துங்கள்.',email:'மின்னஞ்சல் முகவரி',mobile:'கைப்பேசி எண் / பயனர்பெயர்',password:'தற்காலிக கடவுச்சொல்',steps:'அடுத்த படிகள்',portal:'இணையவாயிலைத் திறக்கவும்',private:'உங்கள் கடவுச்சொல்லையும் உள்நுழைவுக் குறியீட்டையும் ரகசியமாக வைத்திருங்கள். இந்தக் கணக்கை எதிர்பார்க்கவில்லை என்றால் பள்ளியைத் தொடர்புகொள்ளுங்கள்.',studentSteps:['இணையவாயிலைத் திறந்து பதிவு செய்த கைப்பேசி எண் மற்றும் தற்காலிக கடவுச்சொல்லுடன் உள்நுழையுங்கள்.','கேட்கும்போது புதிய கடவுச்சொல்லைத் தேர்ந்தெடுங்கள்.','புதிய கடவுச்சொல்லுடன் மீண்டும் உள்நுழைந்து டிஜிட்டல் அடையாள அட்டைக்கான புகைப்படத்தை எடுத்து கற்கத் தொடங்குங்கள்.'],staffSteps:['இணையவாயிலைத் திறந்து பணியாளர் மின்னஞ்சல் முகவரி மற்றும் தற்காலிக கடவுச்சொல்லை உள்ளிடுங்கள்.','மின்னஞ்சல் மற்றும் SMS மூலம் பெறும் ஒருமுறை குறியீட்டை உள்ளிட்டு புதிய கடவுச்சொல்லைத் தேர்ந்தெடுங்கள்.','புதிய கடவுச்சொல் மற்றும் புதிய குறியீட்டுடன் மீண்டும் உள்நுழையுங்கள். தேவைப்பட்டால் டிஜிட்டல் அடையாள அட்டைக்கான புகைப்படத்தை எடுங்கள்.','உங்களுக்கு ஒதுக்கப்பட்ட பணிப்பரப்பைப் பயன்படுத்துங்கள். பணியாளர்கள் கிளையின் வருகைப் பதிவு தொலைபேசியில் அடையாள அட்டையை ஸ்கேன் செய்து வருகையையும் வெளியேறுதலையும் பதிவு செய்யலாம்.'],otpTitle:'பணியாளர் உள்நுழைவை உறுதிப்படுத்துங்கள்',otpIntro:'இந்த ஒருமுறை குறியீட்டை உள்நுழைவுப் பக்கத்தில் உள்ளிடுங்கள். இது 5 நிமிடங்களில் காலாவதியாகும். நீங்கள் கோரவில்லை என்றால் இந்தச் செய்தியைப் புறக்கணியுங்கள். குறியீட்டை யாருடனும் பகிர வேண்டாம்.'},
};

const guidance = {
  en: {
    url:'Login URL', username:'Username / email', phone:'Phone number', requirements:'Choose a strong new password',
    password:'Use 6–128 characters. Choose a unique password different from your temporary password and enter it twice to confirm.',
    photoTitle:'Set up your digital ID', photo:'On your first sign-in with the new password, allow front-camera access. Take a clear photo of your own face, looking straight at the camera in good light, with your whole face visible against a simple background. Avoid filters, sunglasses and group photos. Review it and select “Use this photo”.',
    studentUse:'Use the learner portal to read lessons, practise road signs and mock exams, view your progress and manage your profile. Future sign-ins use your registered mobile number and new password.',
    staffUse:'Use your assigned workspace to manage the duties available to your role and branch. On every future sign-in, enter your staff email and new password, then the new six-digit OTP delivered to your email and phone. Record attendance using your digital employee ID at the branch attendance phone.',
  },
  si: {
    url:'පිවිසුම් වෙබ් ලිපිනය', username:'පරිශීලක නාමය / විද්‍යුත් තැපෑල', phone:'දුරකථන අංකය', requirements:'ශක්තිමත් නව මුරපදයක් තෝරන්න',
    password:'අක්ෂර 6–128ක් භාවිතා කරන්න. තාවකාලික මුරපදයට වෙනස්, ඔබටම අනන්‍ය මුරපදයක් තෝරා තහවුරු කිරීමට දෙවරක් ඇතුළත් කරන්න.',
    photoTitle:'ඩිජිටල් හැඳුනුම්පත සකස් කරන්න', photo:'නව මුරපදයෙන් පළමු වරට පිවිසීමේදී ඉදිරිපස කැමරාවට අවසර දෙන්න. හොඳ ආලෝකයක් සහ සරල පසුබිමක් ඇති තැනක මුහුණ සම්පූර්ණයෙන් පෙනෙන සේ කැමරාව දෙස බලා ඔබේම පැහැදිලි ඡායාරූපයක් ගන්න. පෙරහන්, අව් කණ්ණාඩි සහ සමූහ ඡායාරූප භාවිතා නොකරන්න. ඡායාරූපය පරීක්ෂා කර “Use this photo” තෝරන්න.',
    studentUse:'පාඩම් කියවීමට, මාර්ග සංඥා හා ආදර්ශ විභාග පුහුණු වීමට, ප්‍රගතිය සහ ඔබේ පැතිකඩ බැලීමට ශිෂ්‍ය ද්වාරය භාවිතා කරන්න. ඉදිරි පිවිසුම්වලදී ලියාපදිංචි ජංගම අංකය සහ නව මුරපදය භාවිතා කරන්න.',
    staffUse:'ඔබේ තනතුරට සහ ශාඛාවට අදාළ කාර්යයන් සඳහා වැඩබිම භාවිතා කරන්න. සෑම ඉදිරි පිවිසුමකදීම කාර්ය මණ්ඩල ඊමේල් ලිපිනය සහ නව මුරපදය ඇතුළත් කර දුරකථනයට හා ඊමේල් ලිපිනයට ලැබෙන නව අංක හයක OTP කේතය ඇතුළත් කරන්න. ශාඛාවේ පැමිණීමේ දුරකථනයෙන් ඩිජිටල් සේවක හැඳුනුම්පත භාවිතා කර පැමිණීම සටහන් කරන්න.',
  },
  ta: {
    url:'உள்நுழைவு இணைய முகவரி', username:'பயனர்பெயர் / மின்னஞ்சல்', phone:'தொலைபேசி எண்', requirements:'வலுவான புதிய கடவுச்சொல்லைத் தேர்ந்தெடுக்கவும்',
    password:'6–128 எழுத்துகளைப் பயன்படுத்துங்கள். தற்காலிக கடவுச்சொல்லிலிருந்து வேறுபட்ட தனித்துவமான கடவுச்சொல்லை உருவாக்கி இருமுறை உள்ளிட்டு உறுதிப்படுத்துங்கள்.',
    photoTitle:'டிஜிட்டல் அடையாள அட்டையை அமைக்கவும்', photo:'புதிய கடவுச்சொல்லுடன் முதல் முறையாக உள்நுழையும்போது முன்பக்கக் கேமராவுக்கு அனுமதி வழங்குங்கள். நல்ல வெளிச்சத்திலும் எளிய பின்னணியிலும் கேமராவை நேராகப் பார்த்து முழு முகமும் தெரியும் தெளிவான உங்கள் புகைப்படத்தை எடுக்கவும். வடிகட்டிகள், கறுப்புக் கண்ணாடிகள், குழுப் படங்களைத் தவிர்க்கவும். படத்தைப் பார்த்து “Use this photo” என்பதைத் தேர்ந்தெடுக்கவும்.',
    studentUse:'மாணவர் இணையவாயிலில் பாடங்களைப் படிக்கவும், சாலைச் சின்னங்கள் மற்றும் மாதிரித் தேர்வுகளைப் பயிற்சி செய்யவும், முன்னேற்றத்தையும் சுயவிவரத்தையும் பார்க்கவும். அடுத்தடுத்த உள்நுழைவுகளில் பதிவு செய்த கைப்பேசி எண்ணையும் புதிய கடவுச்சொல்லையும் பயன்படுத்துங்கள்.',
    staffUse:'உங்கள் பணி மற்றும் கிளைக்கு உரிய பணிகளை வழங்கப்பட்ட பணிப்பரப்பில் செய்யுங்கள். ஒவ்வொரு அடுத்த உள்நுழைவிலும் பணியாளர் மின்னஞ்சல், புதிய கடவுச்சொல் மற்றும் மின்னஞ்சல், கைப்பேசிக்கு வரும் புதிய ஆறு இலக்க OTP குறியீட்டை உள்ளிடுங்கள். கிளையின் வருகைப் பதிவு தொலைபேசியில் டிஜிட்டல் பணியாளர் அடையாள அட்டையைப் பயன்படுத்தி வருகையைப் பதிவு செய்யுங்கள்.',
  },
};

const footerText = '© Ruwansiri Driving School. All rights reserved.\nDesigned and built by Infinity AI (Pvt) Ltd — https://iinfinityai.com\nhttps://ruwansiri.com';
const footerHtml = '© Ruwansiri Driving School. All rights reserved.<br>Designed and built by <a href="https://iinfinityai.com" style="color:#5d3a97;font-weight:bold">Infinity AI (Pvt) Ltd</a><br><a href="https://ruwansiri.com" style="color:#5d3a97">ruwansiri.com</a>';

function frame(heading:string,body:string,lang:Language) {
  return `<!doctype html><html lang="${lang}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;background:#f3f0f8;color:#241c38;font-family:Arial,sans-serif;line-height:1.55">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f3f0f8">
<tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:640px;background:#ffffff;border-radius:16px;overflow:hidden;border:1px solid #e4dfed">
<tr><td style="background:#30204f;color:#fff;padding:28px 28px 26px;border-bottom:5px solid #8058c7"><div style="font-size:15px;font-weight:bold;letter-spacing:1px;color:#ebdfff">RUWANSIRI DRIVING SCHOOL</div>
<h1 style="font-size:25px;line-height:1.42;margin:16px 0 0">${escape(heading)}</h1></td></tr>
<tr><td style="padding:24px 28px">${body}</td></tr>
<tr><td style="border-top:1px solid #e4dfed;background:#faf8fd;padding:20px 28px;color:#655b78;font-size:13px">${footerHtml}</td></tr>
</table>
</td></tr>
</table></body></html>`;
}

function credentialRow(label:string,value:string) {
  return `<tr><td style="padding:9px 14px;border-bottom:1px solid #e5deef"><div style="font-size:12px;color:#655b78;font-weight:bold">${escape(label)}</div><div style="font-size:16px;color:#241c38;white-space:pre-wrap;overflow-wrap:anywhere;word-break:break-word">${escape(value)}</div></td></tr>`;
}

export function credentialEmail(kind:'staff'|'student',medium:unknown,link:string,email:string|null,mobile:string,password:string) {
  const lang=kind==='staff' ? 'en' : languageOf(medium);
  const langs:Language[]=kind==='staff' ? ['en','si','ta'] : [lang];
  const w=words[lang];
  const label=(key:'email'|'mobile'|'password')=>langs.map(language=>words[language][key]).join(' · ');
  const guideLabel=(key:'url'|'username'|'phone')=>langs.map(language=>guidance[language][key]).join(' · ');
  const sections=langs.map(language=>{
    const content = words[language];
    const guide = guidance[language];
    const steps = kind === 'staff' ? content.staffSteps : content.studentSteps;
    return `<section lang="${language}" style="margin-top:24px;border-top:1px solid #e4dfed;padding-top:18px"><div style="font-size:12px;font-weight:bold;color:#7854b4">${languageNames[language]}</div>
<h2 style="font-size:19px;margin:5px 0 9px">${escape(content.steps)}</h2>${language!==lang ? `<p style="margin:0 0 10px">${escape(content.intro)}</p>` : ''}<ol style="padding-left:22px;margin:0">${steps.map(step=>`<li style="padding-bottom:8px">${escape(step)}</li>`).join('')}</ol>
<div style="padding:12px 16px;background:#f5f0fc;border-left:4px solid #8058c7;margin:16px 0"><strong>${escape(guide.requirements)}</strong><p style="margin:5px 0 0">${escape(guide.password)}</p></div>
<h3 style="font-size:16px;margin:16px 0 6px">${escape(guide.photoTitle)}</h3>
<p>${escape(guide.photo)}</p>
<p>${escape(kind==='staff' ? guide.staffUse:guide.studentUse)}</p>
<p style="font-size:13px;color:#655b78">${escape(content.private)}</p></section>`;
  }).join('');
  const detail=`<div style="text-align:center;margin:0 0 18px"><img src="cid:ruwansiri-car" width="240" alt="" style="max-width:100%;height:auto"></div>
<p style="margin-top:0;color:#514765">${escape(w.intro)}</p>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f8f5fc;border:1px solid #e6deef;border-radius:10px">${credentialRow(guideLabel('url'),link)}${credentialRow(guideLabel('username'),kind==='staff' ? email ?? '' : mobile)}${email && kind==='student' ? credentialRow(label('email'),email) : ''}${credentialRow(guideLabel('phone'),mobile)}${credentialRow(label('password'),password)}</table>
<p style="margin:24px 0"><a href="${escape(link)}" style="display:inline-block;background:#6842b5;color:#fff;text-decoration:none;font-weight:bold;border-radius:9px;padding:13px 22px">${escape(langs.map(language=>words[language].portal).join(' · '))}</a></p>${sections}`;
  const text = [
    ...langs.flatMap(language => [words[language][kind], words[language].intro]),
    `${guideLabel('url')}: ${link}`,
    `${guideLabel('username')}: ${kind === 'staff' ? email : mobile}`,
    email && kind === 'student' ? `${label('email')}: ${email}` : '',
    `${guideLabel('phone')}: ${mobile}`,
    `${label('password')}: ${password}`,
    ...langs.flatMap(language => {
      const content = words[language];
      const guide = guidance[language];
      const steps = kind === 'staff' ? content.staffSteps : content.studentSteps;
      return [
        content.steps,
        ...steps.map((step, index) => `${index + 1}. ${step}`),
        guide.requirements, guide.password, guide.photoTitle, guide.photo,
        kind === 'staff' ? guide.staffUse : guide.studentUse, content.private,
      ];
    }),
    footerText,
  ].filter(Boolean).join('\n');

  return {subject:kind==='staff' ? 'Your Ruwansiri staff portal account · කාර්ය මණ්ඩල ගිණුම · பணியாளர் கணக்கு' : w.student,html:frame(w[kind],detail,lang),text};
}

export function staffOtpEmail(code:string,purpose:'signin'|'reset'='signin') {
  if (purpose === 'reset') {
    const subject = 'Ruwansiri password reset code';
    const instructions = 'Enter this code on the password reset screen. It expires in 5 minutes. Never share it. If you did not request a reset, ignore this message.';
    return {subject,text:[code,instructions,footerText].join('\n\n'),
      html:frame(subject,`<p style="font-size:32px;font-weight:bold;text-align:center;letter-spacing:8px">${escape(code)}</p><p>${escape(instructions)}</p>`,'en')};
  }
  const langs:Language[]=['en','si','ta'];
  const body=`<div style="background:#f0e9fd;border:1px solid #dfd2f5;text-align:center;padding:22px;border-radius:12px;font-size:34px;font-weight:bold;letter-spacing:8px;color:#452681">${escape(code)}</div>${langs.map(lang=>`<section lang="${lang}" style="margin:22px 0"><h2 style="font-size:18px;margin-bottom:6px">${escape(words[lang].otpTitle)}</h2><p>${escape(words[lang].otpIntro)}</p></section>`).join('')}`;
  return {subject:'Ruwansiri staff sign-in verification',text:[code,...langs.map(lang=>words[lang].otpIntro),footerText].join('\n\n'),html:frame(words.en.otpTitle,body,'en')};
}
