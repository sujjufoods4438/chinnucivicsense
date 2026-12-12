/**
 * CivicSense AI — AP Governance ("Mana Mitra") Style WhatsApp AI Service Engine
 * Guided 3-Step Flow:
 *   0) Login with WhatsApp Mobile Number
 *   1) Select Language FIRST (English, Telugu, Hindi, Tamil, Kannada, Marathi)
 *   2) Learn about CivicSense AI Civic Services & Pick a Service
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
    aboutHeading: '🏛️ Language Selected: English — Ready to Report Your Civic Issue!',
    aboutBody:
      'Open the Report Issue form (https://chinnicivic.netlify.app/report-issue) below or upload a civic issue photo right here. It will automatically capture your GPS location and submit straight to the database!',
    choosePrompt: 'Choose an action:',
    btnReport: '📸 Open Report Issue Form (Auto-GPS + Submit)',
    btnUploadHere: '📷 Upload Civic Image Here',
    btnTrack: '🎫 Track Token Status',
    btnIot: '📡 Smart IoT & Emergency',
    btnLang: '🌐 Change Language',
    uploadPrompt:
      '📸 Please upload or capture your civic issue image here (or tap Open Report Issue Form). Live GPS will capture automatically and submit to the database!',
    camBtn: '📷 Camera Photo',
    galBtn: '🖼️ Gallery Photo',
    openReportBtn: '🚀 Open Report Issue Form (chinnicivic.netlify.app)',
  },
  te: {
    aboutHeading: '🏛️ ఎంచుకున్న భాష: తెలుగు — పౌర సమస్యను నివేదించడానికి సిద్ధంగా ఉంది!',
    aboutBody:
      'సమస్యను సమర్పించడానికి క్రింది Report Issue ఫారమ్ (https://chinnicivic.netlify.app/report-issue) తెరవండి లేదా ఇక్కడే ఫోటో ఇవ్వండి — ఆటోమేటిక్ GPS లోకేషన్‌తో డేటాబేస్‌కు సబ్మిట్ అవుతుంది!',
    choosePrompt: 'ఒక ఎంపికను ఎంచుకోండి:',
    btnReport: '📸 రిపోర్ట్ ఇష్యూ ఫారమ్ తెరవండి (Auto-GPS + Submit)',
    btnUploadHere: '📷 ఇక్కడే ఫోటో అప్‌లోడ్ చేయండి',
    btnTrack: '🎫 టోకెన్ స్టేటస్ ట్రాక్ చేయండి',
    btnIot: '📡 IoT & అత్యవసర సహాయం',
    btnLang: '🌐 భాష మార్చండి',
    uploadPrompt:
      '📸 దయచేసి పౌర సమస్య ఫోటోను ఇక్కడ అప్‌లోడ్ చేయండి లేదా రిపోర్ట్ ఫారమ్ తెరవండి — GPS లోకేషన్ ఆటోమేటిక్‌గా తీసుకుని డేటాబేస్‌కు సబ్మిట్ అవుతుంది!',
    camBtn: '📷 లైవ్ కెమెరా',
    galBtn: '🖼️ గ్యాలరీ ఫోటో',
    openReportBtn: '🚀 రిపోర్ట్ ఫారమ్ తెరవండి',
  },
  hi: {
    aboutHeading: '🏛️ चुनी गई भाषा: हिन्दी — नागरिक समस्या दर्ज करने के लिए तैयार!',
    aboutBody:
      'अपनी समस्या दर्ज करने के लिए नीचे Report Issue फ़ॉर्म (https://chinnicivic.netlify.app/report-issue) खोलें या यहीं फ़ोटो दें — लाइव GPS लोकेशन स्वतः लेकर डेटाबेस में सबमिट हो जाएगी!',
    choosePrompt: 'नीचे से एक विकल्प चुनें:',
    btnReport: '📸 Report Issue फ़ॉर्म खोलें (Auto-GPS + Submit)',
    btnUploadHere: '📷 यहीं फ़ोटो अपलोड करें',
    btnTrack: '🎫 टोकन स्थिति ट्रैक करें',
    btnIot: '📡 IoT अलर्ट व आपातकाल',
    btnLang: '🌐 भाषा बदलें',
    uploadPrompt:
      '📸 कृपया यहाँ नागरिक समस्या की फ़ोटो अपलोड करें या Report Issue फ़ॉर्म खोलें — लाइव GPS स्वतः लेकर डेटाबेस में सबमिट होगा!',
    camBtn: '📷 लाइव कैमरा',
    galBtn: '🖼️ गैलरी फ़ोटो',
    openReportBtn: '🚀 रिपोर्ट फ़ॉर्म खोलें',
  },
  ta: {
    aboutHeading: '🏛️ தேர்ந்தெடுக்கப்பட்ட மொழி: தமிழ் — புகார் அளிக்க தயார்!',
    aboutBody:
      'புகார் அளிக்க Report Issue படிவத்தை (https://chinnicivic.netlify.app/report-issue) திறக்கவும் அல்லது இங்கே படம் கொடுக்கவும் — தானியங்கி GPS உடன் தரவுத்தளத்தில் சமர்ப்பிக்கப்படும்!',
    choosePrompt: 'ஒரு விருப்பத்தைத் தேர்ந்தெடுக்கவும்:',
    btnReport: '📸 Report Issue படிவத்தைத் திற (Auto-GPS)',
    btnUploadHere: '📷 இங்கே படம் பதிவேற்றவும்',
    btnTrack: '🎫 டோக்கன் நிலையை அறியவும்',
    btnIot: '📡 IoT & அவசர உதவி',
    btnLang: '🌐 மொழி மாற்றம்',
    uploadPrompt:
      '📸 நகரப் பிரச்சினை புகைப்படத்தை இங்கே பதிவேற்றவும் அல்லது படிவத்தைத் திறக்கவும் — தானாக GPS எடுத்து தரவுத்தளத்தில் சமர்ப்பிக்கும்!',
    camBtn: '📷 கேமரா',
    galBtn: '🖼️ கேலரி படம்',
    openReportBtn: '🚀 புகார் படிவம் திறக்கவும்',
  },
  kn: {
    aboutHeading: '🏛️ ಆಯ್ಕೆ ಮಾಡಿದ ಭಾಷೆ: ಕನ್ನಡ — ಸಮಸ್ಯೆ ಸಲ್ಲಿಸಲು ಸಿದ್ಧವಾಗಿದೆ!',
    aboutBody:
      'ಸಮಸ್ಯೆ ಸಲ್ಲಿಸಲು Report Issue ಫಾರ್ಮ್ (https://chinnicivic.netlify.app/report-issue) ತೆರೆಯಿರಿ ಅಥವಾ ಇಲ್ಲಿ ಫೋಟೋ ನೀಡಿ — ಸ್ವಯಂಚಾಲಿತ GPS ಸ್ಥಳದೊಂದಿಗೆ ಡೇಟಾಬೇಸ್‌ಗೆ ಸಲ್ಲಿಸುತ್ತದೆ!',
    choosePrompt: 'ಒಂದು ಆಯ್ಕೆಯನ್ನು ಆರಿಸಿ:',
    btnReport: '📸 Report Issue ಫಾರ್ಮ್ ತೆರೆಯಿರಿ (Auto-GPS)',
    btnUploadHere: '📷 ಇಲ್ಲಿಯೇ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ',
    btnTrack: '🎫 ಟೋಕನ್ ಸ್ಥಿತಿ ನೋಡಿ',
    btnIot: '📡 IoT & ತುರ್ತು ಸಹಾಯ',
    btnLang: '🌐 ಭಾಷೆ ಬದಲಾಯಿಸಿ',
    uploadPrompt:
      '📸 ದಯವಿಟ್ಟು ಸಮಸ್ಯೆಯ ಫೋಟೋವನ್ನು ಇಲ್ಲಿ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ ಅಥವಾ ಫಾರ್ಮ್ ತೆರೆಯಿರಿ — ಸ್ವಯಂಚಾಲಿತ GPS ನೊಂದಿಗೆ ಡೇಟಾಬೇಸ್‌ಗೆ ಸಲ್ಲಿಸುತ್ತದೆ!',
    camBtn: '📷 ಕ್ಯಾಮೆರಾ',
    galBtn: '🖼️ ಗ್ಯಾಲರಿ ಫೋಟೋ',
    openReportBtn: '🚀 ವರದಿ ಪುಟ ತೆರೆಯಿರಿ',
  },
  mr: {
    aboutHeading: '🏛️ निवडलेली भाषा: मराठी — तक्रार नोंदवण्यासाठी तयार!',
    aboutBody:
      'तक्रार नोंदवण्यासाठी Report Issue फॉर्म (https://chinnicivic.netlify.app/report-issue) उघडा किंवा येथे फोटो द्या — स्वयंचलित GPS लोकेशनसह थेट डेटाबेसमध्ये सबमिट होईल!',
    choosePrompt: 'खालीलपैकी एक पर्याय निवडा:',
    btnReport: '📸 Report Issue फॉर्म उघडा (Auto-GPS)',
    btnUploadHere: '📷 येथे फोटो अपलोड करा',
    btnTrack: '🎫 टोकन स्थिती पहा',
    btnIot: '📡 IoT व आपत्कालीन मदत',
    btnLang: '🌐 भाषा बदला',
    uploadPrompt:
      '📸 कृपया येथे नागरी समस्येचा फोटो अपलोड करा किंवा रिपोर्ट फॉर्म उघडा — स्वयंचलित GPS सह डेटाबेसमध्ये सबमिट होईल!',
    camBtn: '📷 कॅमेरा',
    galBtn: '🖼️ गॅलरी फोटो',
    openReportBtn: '🚀 रिपोर्ट फॉर्म उघडा',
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
      `🙏 Welcome to CivicSense AI WhatsApp Services${phone ? ` (+${phone})` : ''}!`,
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
      { id: 'action_open_report', title: c.btnReport },
      { id: 'svc_upload_photo', title: c.btnUploadHere },
      { id: 'svc_track', title: c.btnTrack },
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
