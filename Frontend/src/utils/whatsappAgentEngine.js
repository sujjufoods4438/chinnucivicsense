/**
 * CivicSense AI 2.0 — AP Governance ("Mana Mitra") Style WhatsApp AI Service Engine
 * Guided 3-Step Flow:
 *   0) Login with WhatsApp Mobile Number
 *   1) Select Language FIRST (English, Telugu, Hindi, Tamil, Kannada, Marathi)
 *   2) Learn about CivicSense AI 2.0 Civic Services & Pick a Service
 *   3) Upload Civic Issue Image -> Redirects to /report-issue -> Auto-GPS -> Auto-DB Submit!
 */

import {
  mergeWithLocalIssues,
  getCityBenchmarkIssues,
  getCategoryMeta,
  getMergedLeaderboard,
} from './civicStore';
import { getCommunityIoT } from './civic20Store';

export const WA_AGENT_CATEGORIES = [
  { id: 'cat_garbage', key: 'garbage', num: '1', icon: '🗑️', label: 'Garbage Overflow', dept: 'Sanitation Dept' },
  { id: 'cat_pothole', key: 'pothole', num: '2', icon: '🕳️', label: 'Road Pothole', dept: 'Roads & Highways' },
  { id: 'cat_water_leak', key: 'water_leak', num: '3', icon: '💧', label: 'Water Pipe Leak', dept: 'Water Supply Board' },
  { id: 'cat_streetlight', key: 'streetlight', num: '4', icon: '💡', label: 'Broken Streetlight', dept: 'Electrical Dept' },
  { id: 'cat_drainage', key: 'drainage', num: '5', icon: '🌊', label: 'Open / Blocked Drain', dept: 'Stormwater & Drainage' },
  { id: 'cat_road_damage', key: 'road_damage', num: '6', icon: '🚧', label: 'Damaged Road', dept: 'Public Works Dept' },
];

export const WA_AGENT_LANGUAGES = [
  { id: 'lang_en', code: 'en', num: '1', label: 'English', desc: 'Continue in English' },
  { id: 'lang_te', code: 'te', num: '2', label: 'తెలుగు (Telugu)', desc: 'తెలుగులో కొనసాగండి' },
  { id: 'lang_hi', code: 'hi', num: '3', label: 'हिन्दी (Hindi)', desc: 'हिंदी में जारी रखें' },
  { id: 'lang_ta', code: 'ta', num: '4', label: 'தமிழ் (Tamil)', desc: 'தமிழில் தொடரவும்' },
  { id: 'lang_kn', code: 'kn', num: '5', label: 'ಕನ್ನಡ (Kannada)', desc: 'ಕನ್ನಡದಲ್ಲಿ ಮುಂದುವರಿಸಿ' },
  { id: 'lang_mr', code: 'mr', num: '6', label: 'मराठी (Marathi)', desc: 'मराठीत सुरू ठेवा' },
];

const COPY = {
  en: {
    aboutHeading: '🏛️ CivicSense AI 2.0 — Smart Civic Governance Services',
    aboutBody:
      'CivicSense AI 2.0 lets citizens report municipal problems with verified real photos, automatic live GPS location tagging, AI issue classification, real-time SLA Token tracking, IoT city monitoring, and Leaderboard rewards.',
    choosePrompt: 'Select a civic service below:',
    btnReport: '📸 Report Issue (Upload Photo)',
    btnTrack: '🎫 Track Token Status',
    btnIot: '📡 Smart IoT & Emergency',
    btnLang: '🌐 Change Language',
    uploadPrompt:
      '📸 Step 3: Please upload a civic issue image here.\n\nOnce you provide a real Camera or Gallery photo, the Report Issue page opens automatically, captures your live GPS location, and submits straight to the Municipal Database!',
    camBtn: '📷 Camera Photo',
    galBtn: '🖼️ Gallery Photo',
    openReportBtn: '🚀 Open Report Issue Page',
  },
  te: {
    aboutHeading: '🏛️ సివిక్‌సెన్స్ AI 2.0 — స్మార్ట్ పౌర సేవలు',
    aboutBody:
      'సివిక్‌సెన్స్ AI 2.0 ద్వారా మీరు అసలు కెమెరా/గ్యాలరీ ఫోటోలతో చెత్త, రోడ్డు గుంతలు, నీటి లీకేజీ, వీధి దీపాలు మరియు డ్రైనేజీ సమస్యలను తక్షణ GPS స్థానంతో మునిసిపల్ డేటాబేస్‌కు పంపవచ్చు, టోకెన్ స్టేటస్ ట్రాక్ చేయవచ్చు & పాయింట్లు గెలుచుకోవచ్చు.',
    choosePrompt: 'దయచేసి పౌర సేవను ఎంచుకోండి:',
    btnReport: '📸 సమస్యను నివేదించండి (ఫోటో అప్‌లోడ్)',
    btnTrack: '🎫 టోకెన్ స్టేటస్ ట్రాక్ చేయండి',
    btnIot: '📡 IoT & అత్యవసర సహాయం',
    btnLang: '🌐 భాష మార్చండి',
    uploadPrompt:
      '📸 దశ 3: దయచేసి పౌర సమస్య ఫోటోను ఇక్కడ అప్‌లోడ్ చేయండి.\n\nమీరు ఫోటో ఇచ్చిన వెంటనే Report Issue పేజీ ఓపెన్ అయి, మీ లైవ్ GPS లోకేషన్ తీసుకుని నేరుగా డేటాబేస్‌కు సబ్మిట్ చేస్తుంది!',
    camBtn: '📷 లైవ్ కెమెరా',
    galBtn: '🖼️ గ్యాలరీ ఫోటో',
    openReportBtn: '🚀 రిపోర్ట్ పేజీ ఓపెన్ చేయండి',
  },
  hi: {
    aboutHeading: '🏛️ सिविकसेंस AI 2.0 — स्मार्ट नागरिक सेवाएँ',
    aboutBody:
      'सिविकसेंस AI 2.0 एक स्मार्ट शहरी नागरिक सेवा मंच है जहाँ आप असली फ़ोटो अपलोड करके लाइव GPS लोकेशन के साथ कचरा, गड्ढे, पानी रिसाव, स्ट्रीटलाइट और नाली की शिकायत सीधे डेटाबेस में दर्ज कर सकते हैं और टोकन ट्रैक कर सकते हैं।',
    choosePrompt: 'कृपया नीचे से एक नागरिक सेवा चुनें:',
    btnReport: '📸 समस्या रिपोर्ट करें (फ़ोटो अपलोड)',
    btnTrack: '🎫 टोकन स्थिति ट्रैक करें',
    btnIot: '📡 IoT अलर्ट व आपातकाल',
    btnLang: '🌐 भाषा बदलें',
    uploadPrompt:
      '📸 चरण 3: कृपया यहाँ नागरिक समस्या की असली फ़ोटो अपलोड करें।\n\nफ़ोटो देते ही Report Issue पेज खुलेगा, अपने-आप आपका लाइव GPS लेगा और सीधे डेटाबेस में सबमिट कर देगा!',
    camBtn: '📷 लाइव कैमरा',
    galBtn: '🖼️ गैलरी फ़ोटो',
    openReportBtn: '🚀 रिपोर्ट पेज खोलें',
  },
  ta: {
    aboutHeading: '🏛️ சிவிக்சென்ஸ் AI 2.0 — ஸ்மார்ட் நகர சேவைகள்',
    aboutBody:
      'சிவிக்சென்ஸ் AI 2.0 மூலம் உண்மையான புகைப்படம், தானியங்கி GPS இருப்பிடம் மற்றும் AI வகைப்பாட்டுடன் நகரப் பிரச்சினைகளை நேரடியாக தரவுத்தளத்தில் பதிவு செய்து டோக்கன் நிலையை கண்காணிக்கலாம்.',
    choosePrompt: 'ஒரு நகர சேவையைத் தேர்ந்தெடுக்கவும்:',
    btnReport: '📸 புகார் அளிக்கவும் (படம் பதிவேற்றவும்)',
    btnTrack: '🎫 டோக்கன் நிலையை அறியவும்',
    btnIot: '📡 IoT & அவசர உதவி',
    btnLang: '🌐 மொழி மாற்றம்',
    uploadPrompt:
      '📸 படி 3: தயவுசெய்து நகரப் பிரச்சினை புகைப்படத்தை இங்கே பதிவேற்றவும்.\n\nபுகைப்படம் கொடுத்தவுடன் Report Issue பக்கம் திறந்து தானாகவே GPS எடுத்து தரவுத்தளத்தில் சமர்ப்பிக்கும்!',
    camBtn: '📷 கேமரா',
    galBtn: '🖼️ கேலரி படம்',
    openReportBtn: '🚀 புகார் பக்கம் திறக்கவும்',
  },
  kn: {
    aboutHeading: '🏛️ ಸಿವಿಕ್‌ಸೆನ್ಸ್ AI 2.0 — ಸ್ಮಾರ್ಟ್ ನಾಗರಿಕ ಸೇವೆಗಳು',
    aboutBody:
      'ಸಿವಿಕ್‌ಸೆನ್ಸ್ AI 2.0 ನಲ್ಲಿ ನೀವು ನಿಜವಾದ ಫೋಟೋ ಮತ್ತು ಸ್ವಯಂಚಾಲಿತ GPS ಸ್ಥಳದೊಂದಿಗೆ ನಾಗರಿಕ ಸಮಸ್ಯೆಗಳನ್ನು ನೇರವಾಗಿ ಡೇಟಾಬೇಸ್‌ಗೆ ಸಲ್ಲಿಸಬಹುದು ಮತ್ತು ಟೋಕನ್ ಟ್ರ್ಯಾಕ್ ಮಾಡಬಹುದು.',
    choosePrompt: 'ದಯವಿಟ್ಟು ಸೇವೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ:',
    btnReport: '📸 ಸಮಸ್ಯೆ ವರದಿ (ಫೋಟೋ ಅಪ್‌ಲೋಡ್)',
    btnTrack: '🎫 ಟೋಕನ್ ಸ್ಥಿತಿ ನೋಡಿ',
    btnIot: '📡 IoT & ತುರ್ತು ಸಹಾಯ',
    btnLang: '🌐 ಭಾಷೆ ಬದಲಾಯಿಸಿ',
    uploadPrompt:
      '📸 ಹಂತ 3: ದಯವಿಟ್ಟು ನಾಗರಿಕ ಸಮಸ್ಯೆಯ ಫೋಟೋವನ್ನು ಇಲ್ಲಿ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ.\n\nಫೋಟೋ ನೀಡಿದ ತಕ್ಷಣ Report Issue ಪುಟ ತೆರೆದು ಸ್ವಯಂಚಾಲಿತವಾಗಿ GPS ತೆಗೆದುಕೊಂಡು ಡೇಟಾಬೇಸ್‌ಗೆ ಸಲ್ಲಿಸುತ್ತದೆ!',
    camBtn: '📷 ಕ್ಯಾಮೆರಾ',
    galBtn: '🖼️ ಗ್ಯಾಲರಿ ಫೋಟೋ',
    openReportBtn: '🚀 ವರದಿ ಪುಟ ತೆರೆಯಿರಿ',
  },
  mr: {
    aboutHeading: '🏛️ सिव्हिकसेन्स AI 2.0 — स्मार्ट नागरी सेवा',
    aboutBody:
      'सिव्हिकसेन्स AI 2.0 द्वारे तुम्ही खऱ्या फोटोसह स्वयंचलित GPS लोकेशन घेऊन नागरी तक्रारी थेट डेटाबेसमध्ये नोंदवू शकता आणि टोकन ट्रॅक करू शकता.',
    choosePrompt: 'कृपया नागरी सेवा निवडा:',
    btnReport: '📸 तक्रार नोंदवा (फोटो अपलोड)',
    btnTrack: '🎫 टोकन स्थिती पहा',
    btnIot: '📡 IoT व आपत्कालीन मदत',
    btnLang: '🌐 भाषा बदला',
    uploadPrompt:
      '📸 टप्पा 3: कृपया येथे नागरी समस्येचा फोटो अपलोड करा.\n\nफोटो दिल्यावर Report Issue पेज उघडेल, स्वयंचलित GPS घेईल आणि थेट डेटाबेसमध्ये सबमिट करेल!',
    camBtn: '📷 कॅमेरा',
    galBtn: '🖼️ गॅलरी फोटो',
    openReportBtn: '🚀 रिपोर्ट पेज उघडा',
  },
};

export function createInitialAgentState(lang = 'en') {
  return {
    step: 'SELECT_LANGUAGE',
    lang,
    draft: {},
  };
}

export function buildLanguagePrompt(phone = '') {
  return {
    text: [
      `🙏 Welcome to CivicSense AI 2.0 WhatsApp Services${phone ? ` (+${phone})` : ''}!`,
      '',
      '1️⃣ Step 1: Please select your preferred language first:',
    ].join('\n'),
    interactiveType: 'list',
    listButtonLabel: '🌐 1. Select Your Language',
    options: WA_AGENT_LANGUAGES.map((l) => ({
      id: l.id,
      title: `${l.num}. ${l.label}`,
      description: l.desc,
    })),
  };
}

export function buildServiceOverviewReply(lang = 'en') {
  const c = COPY[lang] || COPY.en;
  return {
    text: [
      c.aboutHeading,
      '',
      c.aboutBody,
      '',
      c.choosePrompt,
    ].join('\n'),
    interactiveType: 'button',
    options: [
      { id: 'svc_upload_photo', title: c.btnReport },
      { id: 'svc_track', title: c.btnTrack },
      { id: 'svc_iot', title: c.btnIot },
      { id: 'svc_change_lang', title: c.btnLang },
    ],
  };
}

export function buildUploadImageStepReply(lang = 'en') {
  const c = COPY[lang] || COPY.en;
  return {
    text: c.uploadPrompt,
    interactiveType: 'photo_upload',
    options: [
      { id: 'action_camera', title: c.camBtn },
      { id: 'action_gallery', title: c.galBtn },
      { id: 'action_open_report', title: c.openReportBtn },
      { id: 'svc_home', title: '🏠 Services' },
    ],
  };
}

export function runClientWhatsAppAgent(state, { text = '', optionId = '' }) {
  const nextState = {
    step: state.step || 'SELECT_LANGUAGE',
    lang: state.lang || 'en',
    draft: { ...(state.draft || {}) },
  };

  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();
  const picked = String(optionId || '').trim().toLowerCase();

  // Language reset / start from beginning
  if (picked === 'svc_change_lang' || /^(language|lang|restart|start|hi|hello|hey)$/i.test(lower)) {
    nextState.step = 'SELECT_LANGUAGE';
    return { state: nextState, reply: buildLanguagePrompt() };
  }

  // Return to Service Overview (Step 2)
  if (picked === 'svc_home' || /^(0|menu|home|services|civic)$/i.test(lower)) {
    nextState.step = 'SERVICE_OVERVIEW';
    return { state: nextState, reply: buildServiceOverviewReply(nextState.lang) };
  }

  // STEP 1: SELECT LANGUAGE -> goes to STEP 2 (About CivicSense AI & Civic Services)
  if (picked.startsWith('lang_') || nextState.step === 'SELECT_LANGUAGE') {
    const foundLang = WA_AGENT_LANGUAGES.find(
      (l) =>
        l.id === picked ||
        l.num === lower ||
        lower.includes(l.code) ||
        l.label.toLowerCase().includes(lower)
    );
    if (foundLang) {
      nextState.lang = foundLang.code;
      nextState.step = 'SERVICE_OVERVIEW';
      return {
        state: nextState,
        langChanged: foundLang.code,
        reply: buildServiceOverviewReply(foundLang.code),
      };
    }
    return { state: nextState, reply: buildLanguagePrompt() };
  }

  // STEP 2 -> STEP 3: "Please upload a civic issue image here"
  if (
    picked === 'svc_upload_photo' ||
    (nextState.step === 'SERVICE_OVERVIEW' && (lower === '1' || lower.includes('report') || lower.includes('image') || lower.includes('photo') || lower.includes('upload')))
  ) {
    nextState.step = 'UPLOAD_IMAGE';
    return { state: nextState, reply: buildUploadImageStepReply(nextState.lang) };
  }

  // Track Tokens
  if (picked === 'svc_track' || (nextState.step === 'SERVICE_OVERVIEW' && (lower === '2' || lower.includes('track') || lower.includes('token')))) {
    nextState.step = 'TRACK_TOKEN';
    const issues = mergeWithLocalIssues(getCityBenchmarkIssues());
    const top3 = issues.slice(0, 3);
    return {
      state: nextState,
      reply: {
        text: [
          '🎫 Live CivicSense Token Tracker:',
          '',
          ...top3.map((it) => {
            const meta = getCategoryMeta(it.issueType);
            return `• ${it.tokenId} — ${meta.icon} ${meta.label} (${String(it.status || 'reported').toUpperCase()})`;
          }),
          '',
          'Tap a Token ID below or type your Token ID:',
        ].join('\n'),
        interactiveType: 'button',
        options: [
          ...top3.slice(0, 2).map((it) => ({
            id: `track_${it.tokenId}`,
            title: `🎫 ${it.tokenId}`,
          })),
          { id: 'svc_upload_photo', title: '📸 Report New Issue' },
          { id: 'svc_home', title: '🏠 Services Menu' },
        ],
      },
    };
  }

  if (picked.startsWith('track_') || nextState.step === 'TRACK_TOKEN' || /^cs-[a-z0-9-]+$/i.test(raw)) {
    const tokenQuery = picked.startsWith('track_') ? picked.replace(/^track_/i, '').toUpperCase() : raw.toUpperCase();
    const issues = mergeWithLocalIssues(getCityBenchmarkIssues());
    const found = issues.find((it) => String(it.tokenId || '').toUpperCase() === tokenQuery) || issues[0];
    const meta = getCategoryMeta(found?.issueType);
    nextState.step = 'SERVICE_OVERVIEW';
    return {
      state: nextState,
      reply: {
        text: [
          `🎫 Token Status: ${found?.tokenId || tokenQuery}`,
          `🏷️ Issue: ${meta.icon} ${meta.label} (${meta.department})`,
          `📍 Location: ${found?.location?.streetName || 'City Center'}`,
          `📊 Status: ${String(found?.status || 'reported').toUpperCase()}`,
        ].join('\n'),
        interactiveType: 'button',
        options: [
          { id: 'svc_upload_photo', title: '📸 Upload Issue Photo' },
          { id: 'svc_home', title: '🏠 Services Menu' },
        ],
      },
    };
  }

  // IoT & Emergency
  if (picked === 'svc_iot' || (nextState.step === 'SERVICE_OVERVIEW' && (lower === '3' || lower.includes('iot') || lower.includes('emerg')))) {
    const iot = getCommunityIoT();
    const hotBin = iot.smartBins[0];
    const drain = iot.drainSensors[0];
    return {
      state: nextState,
      reply: {
        text: [
          '📡 Live City IoT & Emergency Helplines:',
          `• Smart Bin ${hotBin.id} (${hotBin.location}): ${hotBin.fillLevel}%`,
          `• Drain Sensor ${drain.id} (${drain.location}): ${drain.waterLevelCm}cm`,
          '• Municipal Control Room: 1913 | Flood Rescue: 1077 | Power: 1912',
        ].join('\n'),
        interactiveType: 'button',
        options: [
          { id: 'svc_upload_photo', title: '📸 Report Civic Issue' },
          { id: 'svc_home', title: '🏠 Services Menu' },
        ],
      },
    };
  }

  // Leaderboard quick query
  if (lower.includes('rank') || lower.includes('point') || lower.includes('leader')) {
    const user = (() => {
      try {
        return JSON.parse(localStorage.getItem('user') || '{}');
      } catch {
        return {};
      }
    })();
    const board = getMergedLeaderboard([], user);
    return {
      state: nextState,
      reply: {
        text: `🏆 Top Citizen: ${board[0]?.name || 'Citizen'} (${board[0]?.points || 0} pts). Upload a real civic photo to earn +25 points!`,
        interactiveType: 'button',
        options: [
          { id: 'svc_upload_photo', title: '📸 Upload Issue Photo' },
          { id: 'svc_home', title: '🏠 Services Menu' },
        ],
      },
    };
  }

  // Step 3 reminder
  if (nextState.step === 'UPLOAD_IMAGE') {
    return { state: nextState, reply: buildUploadImageStepReply(nextState.lang) };
  }

  // Default: show Civic Services Overview
  nextState.step = 'SERVICE_OVERVIEW';
  return { state: nextState, reply: buildServiceOverviewReply(nextState.lang) };
}
