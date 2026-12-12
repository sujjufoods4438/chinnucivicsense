import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { GoogleGenerativeAI } from '@google/generative-ai';
import * as tf from '@tensorflow/tfjs';
import * as mobilenet from '@tensorflow-models/mobilenet';
import { SUPPORTED_LANGUAGES, getSpeechLocale } from '../i18n/cs2Translations';
import { getChatbotCopy } from '../i18n/chatbotTranslations';
import {
  mergeWithLocalIssues,
  getCityBenchmarkIssues,
  getCategoryMeta,
  getMergedLeaderboard,
  saveSubmittedIssueRecord,
} from '../utils/civicStore';
import {
  detectAIImage,
  classifyCivicContent,
  estimateCivicMetrics,
  computeEvidenceSHA256,
  generateCivicReportContent,
} from '../utils/aiImageDetector';
import { GEMINI_MODELS, inspectCivicPhotoWithGemini, getConfiguredGeminiKey } from '../utils/geminiVision';
import { getCurrentGpsCoords, reverseGeocodeCoords, watchLiveGpsPosition } from '../utils/gpsTracker';
import { getCommunityIoT } from '../utils/civic20Store';
import {
  sendIssueViaWhatsApp,
  sendWhatsAppMessage,
  getWhatsAppConfig,
  saveWhatsAppConfig,
  getWhatsAppIntegrationLinks,
} from '../utils/whatsappConnect';

const LOCAL_KEY_STORAGE = 'civicsense_gemini_api_key';

function formatVoiceTime(sec) {
  const s = Math.max(0, Math.floor(sec || 0));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function cleanTextForSpeech(text) {
  return String(text || '')
    .replace(/[*_`#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

const JOKES = [
  'Why did the pothole go to therapy? Because it felt too deep and empty inside! 😄',
  'Why did the smart trash bin get promoted? Because it always knew when it was full of good ideas! 🗑️',
  'Why do programmers love dark mode? Because light attracts bugs! 💻',
  'What did one streetlight say to the other? "You really brighten up my night!" 💡',
  'Why was the math book sad? Because it had too many problems — good thing CivicSense solves civic ones! 📊',
];

const QUOTES = [
  'Small daily actions build extraordinary cities — one reported issue, one clean street at a time! 🌟',
  'Be the change you wish to see in your neighborhood. Every voice counts! 💪',
  'Consistency beats perfection. Keep moving forward today! 🚀',
  'Great teams and clean cities are built by people who care enough to take the first step. 🌍',
];

function buildHumanAndCivicReply(query, langCode = 'en', history = []) {
  const raw = query.trim();
  const q = raw.toLowerCase();
  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  })();
  const firstName = currentUser.name ? currentUser.name.split(' ')[0] : 'friend';
  const hour = new Date().getHours();
  const timeGreeting =
    hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';

  // ── 1. MULTILINGUAL DAILY HUMAN CONVERSATION ──
  if (/(ela unnav|bagunnava|namaskaram|baunnava|em chestunnav)/i.test(q)) {
    return `నమస్కారం ${firstName}! నేను చాలా బాగున్నాను 😊 మీరు ఎలా ఉన్నారు? ఇక్కడే నాతో మాట్లాడండి లేదా 📷 కెమెరా / 🖼️ గ్యాలరీ ద్వారా అసలు ఫోటో పంపి సమస్యను గుర్తించండి!`;
  }
  if (/(kaise ho|kya hal|kya haal|namaste|kya kar rahe|shukriya|dhanyavaad)/i.test(q)) {
    if (/(shukriya|dhanyavaad)/i.test(q)) {
      return `आपका बहुत-बहुत स्वागत है ${firstName}! 😊 कभी भी बात करने या फ़ोटो भेजने के लिए मैं यहाँ हूँ।`;
    }
    return `नमस्ते ${firstName}! मैं बिल्कुल ठीक हूँ 😊 आप कैसे हैं? आज आपका दिन कैसा चल रहा है? आप यहीं से 📷 कैमरा या 🖼️ गैलरी की असली फ़ोटो भी भेज सकते हैं!`;
  }
  if (/(vanakkam|eppadi iruk|nandri)/i.test(q)) {
    return `வணக்கம் ${firstName}! நான் நலமாக உள்ளேன் 😊 நீங்கள் எப்படி இருக்கிறீர்கள்? என்னுடன் பேசலாம் அல்லது 📷 / 🖼️ மூலம் அசல் புகைப்படம் அனுப்பலாம்!`;
  }
  if (/(hola|como estas|gracias|buenos dias)/i.test(q)) {
    return `¡Hola ${firstName}! Estoy muy bien, gracias 😊 ¿Cómo va tu día? ¡Charlemos o envíame una foto real con 📷 / 🖼️!`;
  }

  // ── 2. ENGLISH DAILY HUMAN CONVERSATION ──
  if (/^(good\s*morning|gm)\b/.test(q)) {
    return `Good morning, ${firstName}! ☀️ Hope you're having a fresh and energetic start to your day. What's on your plan today?`;
  }
  if (/^(good\s*afternoon|ga)\b/.test(q)) {
    return `Good afternoon, ${firstName}! 🌤️ How is your day going so far? Have you had lunch yet?`;
  }
  if (/^(good\s*evening|ge)\b/.test(q)) {
    return `Good evening, ${firstName}! 🌆 Hope you had a great day. Want to chat, hear a joke, or send a photo from your camera/gallery?`;
  }
  if (/^(good\s*night|gn)\b/.test(q)) {
    return `Good night, ${firstName}! 🌙 Get plenty of rest and recharge for an awesome tomorrow. Sweet dreams!`;
  }
  if (/^(hi|hello|hey|hii|heyy|yo|sup|what's up|whats up)\b/.test(q) && q.length < 32) {
    return `${timeGreeting}, ${firstName}! 😊 Great to talk with you! How are you doing today? You can chat with me about anything or share a real photo using 📷 Camera or 🖼️ Gallery below!`;
  }
  if (/(how are you|how r u|how's it going|hows it going|how do you do|you doing)/i.test(q)) {
    return `I'm doing great, thank you for asking, ${firstName}! 😊 Always energized and happy to chat with you. How's your day going — busy or relaxed?`;
  }
  if (/(i am fine|i'm fine|im fine|i am good|i'm good|im good|doing great|all good|doing well|great)/i.test(q) && q.length < 40) {
    return `That's awesome to hear, ${firstName}! 😄 Glad things are going well. Anything fun happening today?`;
  }
  if (/(tired|stressed|sad|bored|exhausted|bad day|lonely|upset|anxious)/i.test(q)) {
    return `I hear you, ${firstName} — tough days happen to all of us. 💙 Take a deep breath, drink some water, and take a 5-minute break. Want a quick joke or quote to cheer you up?`;
  }
  if (/(what are you doing|whatcha doing|what r u doing)/i.test(q)) {
    return `Just hanging out here chatting with you and keeping an eye on our smart city sensors, ${firstName}! 😄 What are you up to?`;
  }
  if (/(who are you|what is your name|your name|who made you|who created you)/i.test(q)) {
    return `I'm CivicBot AI — your friendly daily chat & smart city AI built by Sujju Software Solutions! 🤖 I love everyday conversations and verifying real camera/gallery civic photos.`;
  }
  if (/(tell me a joke|joke|make me laugh|funny)/i.test(q)) {
    return pickRandom(JOKES);
  }
  if (/(motivat|quote|inspire|advice|tip for today)/i.test(q)) {
    return `Here's a thought for today: "${pickRandom(QUOTES)}"`;
  }
  if (/(what time|current time|time now)/i.test(q)) {
    return `Right now it's ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })} ⏰. Make the most of your day!`;
  }
  if (/(what date|today's date|todays date|what day is it)/i.test(q)) {
    return `Today is ${new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} 📅!`;
  }
  if (/(thank you|thanks|thx|tysm|appreciate)/i.test(q)) {
    return `You're most welcome, ${firstName}! 😊 Always happy to help — anytime you want to chat, I'm right here!`;
  }
  if (/^(bye|goodbye|see you|cya|take care|ttyl)\b/i.test(q)) {
    return `Take care, ${firstName}! 👋 Have a wonderful rest of your day — come back and chat anytime!`;
  }
  if (/(awesome|nice|cool|wow|super|great job|love you|good job)/i.test(q) && q.length < 35) {
    return `Aww, thank you ${firstName}! 😄 You made my circuits smile! What should we talk about next?`;
  }

  // Simple arithmetic helper
  const mathMatch = raw.match(/^\s*(\d+(?:\.\d+)?)\s*([+\-*/x])\s*(\d+(?:\.\d+)?)\s*\??\s*$/i);
  if (mathMatch) {
    const a = parseFloat(mathMatch[1]);
    const op = mathMatch[2].toLowerCase();
    const b = parseFloat(mathMatch[3]);
    let ans = 0;
    if (op === '+') ans = a + b;
    else if (op === '-') ans = a - b;
    else if (op === '*' || op === 'x') ans = a * b;
    else if (op === '/') ans = b !== 0 ? Number((a / b).toFixed(4)) : 'undefined';
    return `Easy math! ${a} ${op} ${b} = ${ans} 🧮`;
  }

  // ── 3. LIVE CIVICSENSE AI 2.0 INTELLIGENCE ──
  const issues = mergeWithLocalIssues(getCityBenchmarkIssues());
  const iot = getCommunityIoT();

  if (q.includes('whatsapp') || q.includes('wa.me') || q.includes('wa link')) {
    const waLinks = getWhatsAppIntegrationLinks();
    return `Here are your CivicSense AI WhatsApp links — WhatsApp Web: ${waLinks.waWebLink} | WhatsApp API: ${waLinks.waApiLink} — Tap 💬 WA at the top of this chat to enter your number, copy, or open WhatsApp Web directly!`;
  }

  if (q.includes('noise') || q.includes('clarity') || q.includes('cancel') || q.includes('background') || q.includes('echo')) {
    return `Noise Cancellation & Voice Clarity is built right into CivicBot AI! Keep ✨ NC enabled in the top bar — it combines hardware noise suppression, echo cancellation, 115Hz rumble removal, speech-presence boost, compression, and an adaptive noise gate so your 🎙️ Voice Messages sound crisp and clear!`;
  }

  if (q.includes('voice') || q.includes('speak') || q.includes('audio') || q.includes('mic') || q.includes('call')) {
    return `You can have a full voice conversation with me right here! Tap 🎙️ at the bottom to record and send a noise-cancelled playable voice message, or tap 📞 Live Voice to chat hands-free back and forth with voice replies!`;
  }

  if (q.includes('camera') || q.includes('gallery') || q.includes('photo') || q.includes('image') || q.includes('garbage') || q.includes('pothole') || q.includes('report')) {
    return `You can send a real photo RIGHT HERE in this chat! Tap 📷 (Live Camera) or 🖼️ (Gallery Photo) at the bottom of the chat box — I'll verify it's a real photo (blocking AI-generated images), identify the exact issue, and let you raise a Token ID in 1 tap!`;
  }

  if (q.includes('token') || q.includes('track') || q.includes('status') || q.includes('my issue') || q.includes('complaint')) {
    const resolved = issues.filter((i) => i.status === 'resolved').length;
    const open = issues.length - resolved;
    const latest = issues[0];
    const cat = latest ? getCategoryMeta(latest.issueType) : null;
    return `Live Token Summary: ${issues.length} total tokens (${resolved} resolved, ${open} active). Latest token: ${latest?.tokenId || 'N/A'} (${cat ? `${cat.icon} ${cat.label}` : 'Civic Issue'} — ${latest?.status || 'reported'}).`;
  }

  if (q.includes('iot') || q.includes('bin') || q.includes('drain') || q.includes('sensor') || q.includes('flood')) {
    const binAlerts = iot.smartBins.filter((b) => b.fillLevel >= 80);
    const drainAlerts = iot.drainSensors.filter((d) => d.waterLevelCm >= d.thresholdCm);
    return `Smart City IoT: ${iot.smartBins.length} Smart Bins (${binAlerts.length} overflow: ${binAlerts.map((b) => `${b.id} ${b.fillLevel}%`).join(', ') || 'None'}), ${iot.drainSensors.length} Drain Sensors (${drainAlerts.length} flood alert: ${drainAlerts.map((d) => `${d.id} ${d.waterLevelCm}cm`).join(', ') || 'None'}).`;
  }

  if (q.includes('leaderboard') || q.includes('point') || q.includes('rank')) {
    const board = getMergedLeaderboard([], currentUser);
    const myIdx = board.findIndex(
      (u) =>
        (currentUser.id && (u._id === currentUser.id || u.citizenId === currentUser.id)) ||
        (currentUser.email && u.email?.toLowerCase() === currentUser.email.toLowerCase())
    );
    const me = myIdx >= 0 ? board[myIdx] : null;
    return me
      ? `You're Rank #${myIdx + 1} with ${me.points || 0} points (${me.reportsCount || 0} tokens raised) 🏆!`
      : `Every verified civic report raises a Token ID and awards +25 Leaderboard points 🏆!`;
  }

  const prevUserMsgs = history.filter((m) => m.sender === 'user').length;
  const shortLang = String(langCode || 'en').split('-')[0].toLowerCase();
  if (shortLang === 'te' || /(నమస్కారం|టోకెన్|జోక్|అలర్ట్)/.test(raw)) {
    if (/(టోకెన్|స్థితి)/.test(raw)) {
      const resolved = issues.filter((i) => i.status === 'resolved').length;
      return `లైవ్ టోకెన్ సారాంశం: మొత్తం ${issues.length} టోకెన్లు (${resolved} పరిష్కరించబడినవి, ${issues.length - resolved} యాక్టివ్). తాజా టోకెన్: ${issues[0]?.tokenId || 'N/A'}.`;
    }
    if (/(బిన్|డ్రెయిన్|అలర్ట్|IoT)/i.test(raw)) {
      const binAlerts = iot.smartBins.filter((b) => b.fillLevel >= 80);
      return `స్మార్ట్ సిటీ IoT: ${iot.smartBins.length} స్మార్ట్ బిన్లు (${binAlerts.length} ఓవర్‌ఫ్లో అలర్ట్‌లు), ${iot.drainSensors.length} డ్రెయిన్ సెన్సార్లు యాక్టివ్‌గా ఉన్నాయి.`;
    }
    if (/(జోక్|హాస్యం)/.test(raw)) {
      return `ఒక స్మార్ట్ డస్ట్‌బిన్ ప్రమోషన్ ఎందుకు పొందింది? ఎందుకంటే అది ఎప్పుడూ మంచి ఐడియాలతో నిండి ఉండేది! 😄🗑️`;
    }
    return `నమస్కారం ${firstName}! 😊 "${raw}" గురించి వినడం చాలా బాగుంది — మీరు ఇక్కడ చాట్ చేయవచ్చు, 📷 కెమెరా / 🖼️ గ్యాలరీ ఫోటో పంపవచ్చు లేదా 📍 GPS ట్రాక్ చేయవచ్చు!`;
  }
  if (shortLang === 'hi' || /(नमस्ते|टोकन|चुटकुला|अलर्ट)/.test(raw)) {
    if (/(टोकन|स्टेटस)/.test(raw)) {
      const resolved = issues.filter((i) => i.status === 'resolved').length;
      return `लाइव टोकन सारांश: कुल ${issues.length} टोकन (${resolved} हल हो चुके, ${issues.length - resolved} सक्रिय)। नवीनतम टोकन: ${issues[0]?.tokenId || 'N/A'}।`;
    }
    if (/(बिन|ड्रेन|अलर्ट|IoT)/i.test(raw)) {
      const binAlerts = iot.smartBins.filter((b) => b.fillLevel >= 80);
      return `स्मार्ट सिटी IoT: ${iot.smartBins.length} स्मार्ट बिन (${binAlerts.length} ओवरफ़्लो अलर्ट) और ${iot.drainSensors.length} ड्रेन सेंसर सक्रिय हैं।`;
    }
    if (/(चुटकुला|जोक)/.test(raw)) {
      return `स्मार्ट कूड़ेदान को प्रमोशन क्यों मिला? क्योंकि वह हमेशा अच्छे आइडियाज़ से भरा रहता था! 😄🗑️`;
    }
    return `नमस्ते ${firstName}! 😊 "${raw}" के बारे में बात करके अच्छा लगा — आप यहाँ बात कर सकते हैं, 📷 कैमरा / 🖼️ गैलरी से फ़ोटो भेज सकते हैं या 📍 GPS ट्रैक कर सकते हैं!`;
  }
  if (shortLang === 'ta' || /(வணக்கம்|டோக்கன்|நகைச்சுவை|எச்சரிக்கை)/.test(raw)) {
    return `வணக்கம் ${firstName}! 😊 "${raw}" குறித்து உரையாடலாம் — 📷 கேமரா / 🖼️ கேலரி புகைப்படம் அனுப்பலாம் அல்லது 📍 GPS கண்காணிக்கலாம்!`;
  }
  if (shortLang === 'kn' || /(ನಮಸ್ಕಾರ|ಟೋಕನ್|ಜೋಕ್|ಎಚ್ಚರಿಕೆ)/.test(raw)) {
    return `ನಮಸ್ಕಾರ ${firstName}! 😊 "${raw}" ಬಗ್ಗೆ ಮಾತನಾಡೋಣ — ನೀವು 📷 ಕ್ಯಾಮೆರಾ / 🖼️ ಗ್ಯಾಲರಿ ಫೋಟೋ ಕಳುಹಿಸಬಹುದು ಅಥವಾ 📍 GPS ಟ್ರ್ಯಾಕ್ ಮಾಡಬಹುದು!`;
  }
  if (shortLang === 'mr' || /(नमस्कार|टोकन|विनोद|अलर्ट)/.test(raw)) {
    return `नमस्कार ${firstName}! 😊 "${raw}" बद्दल बोलूया — तुम्ही 📷 कॅमेरा / 🖼️ गॅलरीतून फोटो पाठवू शकता किंवा 📍 GPS ट्रॅक करू शकता!`;
  }
  if (shortLang === 'es' || /(hola|chiste|tokens|alertas)/i.test(raw)) {
    return `¡Hola ${firstName}! 😊 Me alegra hablar contigo sobre "${raw}" — ¡puedes enviar una foto real con 📷 / 🖼️ o rastrear tu 📍 GPS arriba!`;
  }
  return prevUserMsgs % 2 === 0
    ? `That's really interesting, ${firstName}! 😊 Tell me more about "${raw}" — or snap a real photo with 📷 / 🖼️ right below, ask for a joke, or check your CivicSense tokens!`
    : `Got it, ${firstName}! I enjoy chatting with you. You can keep talking about your day, share a real camera/gallery photo below, or tap 🔑 Key above for live Gemini AI! 💬`;
}

const AIChatbot = () => {
  const { t, i18n } = useTranslation();
  const botCopy = getChatbotCopy(i18n.language);
  const [isOpen, setIsOpen] = useState(false);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
  const [showWhatsAppPanel, setShowWhatsAppPanel] = useState(false);
  const [waPhoneDraft, setWaPhoneDraft] = useState(() => {
    const cfg = getWhatsAppConfig();
    return cfg.citizenPhone || cfg.helplinePhone || '';
  });
  const [waCopyNotice, setWaCopyNotice] = useState('');
  const [autoSpeak, setAutoSpeak] = useState(true);

  // Voice Message Recording & Continuous Hands-Free Voice Conversation state
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceError, setVoiceError] = useState('');
  const [voiceChatMode, setVoiceChatMode] = useState(false);
  const [voiceCallState, setVoiceCallState] = useState('idle'); // idle | listening | thinking | speaking
  const [speakingMsgIdx, setSpeakingMsgIdx] = useState(null);
  const [noiseCancellation, setNoiseCancellation] = useState(true);
  const [voiceClarityLevel, setVoiceClarityLevel] = useState(0);
  const [noiseGateActive, setNoiseGateActive] = useState(false);

  const mediaRecorderRef = useRef(null);
  const micStreamRef = useRef(null);
  const processedStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const clarityRafRef = useRef(null);
  const noiseCancellationRef = useRef(true);
  const audioChunksRef = useRef([]);
  const recordTimerRef = useRef(null);
  const recordSecondsRef = useRef(0);
  const recognitionRef = useRef(null);
  const finalTranscriptRef = useRef('');
  const interimTranscriptRef = useRef('');
  const cancelRecordingRef = useRef(false);
  const audioUrlsRef = useRef([]);
  const voiceChatModeRef = useRef(false);
  const autoSpeakRef = useRef(true);
  const i18nLangRef = useRef(i18n.language);
  const messagesRef = useRef([]);
  const savedKeyRef = useRef('');

  // In-chat Live Camera & MobileNet Civic Classifier state
  const [chatCamOpen, setChatCamOpen] = useState(false);
  const [chatCamError, setChatCamError] = useState('');
  const chatVideoRef = useRef(null);
  const chatStreamRef = useRef(null);
  const chatModelRef = useRef(null);

  // Live GPS Tracker state & refs (matches /report-issue GPS & Nominatim address lock)
  const [gpsStatus, setGpsStatus] = useState('idle'); // 'idle' | 'acquiring' | 'locked' | 'error'
  const [gpsData, setGpsData] = useState({
    latitude: null,
    longitude: null,
    accuracy: null,
    location: null,
    updatedAt: null,
  });
  const [gpsError, setGpsError] = useState('');
  const [liveGpsActive, setLiveGpsActive] = useState(false);
  const gpsDataRef = useRef(gpsData);
  const gpsWatchStopRef = useRef(null);

  useEffect(() => {
    gpsDataRef.current = gpsData;
  }, [gpsData]);

  const refreshChatGps = async ({ silent = false } = {}) => {
    setGpsStatus('acquiring');
    if (!silent) setGpsError('');
    try {
      const coords = await getCurrentGpsCoords();
      const quickLoc = {
        streetName: `GPS (${Number(coords.latitude).toFixed(4)}, ${Number(coords.longitude).toFixed(4)})`,
        area: 'Acquiring address...',
        city: 'City Center',
        district: 'Local District',
        state: 'Andhra Pradesh',
        municipality: 'Municipal Corporation',
      };
      const immediateFix = {
        latitude: coords.latitude,
        longitude: coords.longitude,
        accuracy: coords.accuracy,
        location: gpsDataRef.current?.location || quickLoc,
        updatedAt: new Date().toISOString(),
      };
      gpsDataRef.current = immediateFix;
      setGpsData(immediateFix);
      setGpsStatus('locked');
      setGpsError('');

      const resolvedLoc = await reverseGeocodeCoords(coords.latitude, coords.longitude);
      const fullFix = { ...immediateFix, location: resolvedLoc, updatedAt: new Date().toISOString() };
      gpsDataRef.current = fullFix;
      setGpsData(fullFix);
      return fullFix;
    } catch (err) {
      setGpsStatus('error');
      const msg = err?.message || 'Location permission denied or unavailable';
      setGpsError(msg);
      return null;
    }
  };

  const toggleLiveGpsTracking = () => {
    if (liveGpsActive) {
      if (gpsWatchStopRef.current) {
        gpsWatchStopRef.current();
        gpsWatchStopRef.current = null;
      }
      setLiveGpsActive(false);
      return;
    }

    setLiveGpsActive(true);
    setGpsStatus('acquiring');
    setGpsError('');
    const stop = watchLiveGpsPosition(
      (fix) => {
        setGpsData((prev) => {
          const next = {
            latitude: fix.latitude,
            longitude: fix.longitude,
            accuracy: fix.accuracy,
            location: fix.location || prev.location || {
              streetName: 'GPS Location',
              area: 'Detected Zone',
              city: `Lat ${Number(fix.latitude).toFixed(4)}`,
              district: 'Local District',
              state: 'Andhra Pradesh',
              municipality: 'Municipal Corporation',
            },
            updatedAt: fix.updatedAt,
          };
          gpsDataRef.current = next;
          return next;
        });
        setGpsStatus('locked');
        setGpsError('');
      },
      (err) => {
        setGpsStatus('error');
        setGpsError(err?.message || 'Unable to track live GPS');
        setLiveGpsActive(false);
      }
    );
    gpsWatchStopRef.current = stop;
  };

  useEffect(() => {
    if (isOpen && gpsStatus === 'idle') {
      refreshChatGps({ silent: true });
    }
  }, [isOpen, gpsStatus]);

  useEffect(() => {
    return () => {
      if (gpsWatchStopRef.current) {
        gpsWatchStopRef.current();
        gpsWatchStopRef.current = null;
      }
    };
  }, []);

  // Lazy-load MobileNet V2 when chatbot opens so civic vs non-civic verification runs accurately
  useEffect(() => {
    if (!isOpen || chatModelRef.current) return;
    let active = true;
    (async () => {
      try {
        await tf.ready();
        const loaded = await mobilenet.load({ version: 2, alpha: 1.0 });
        if (active) chatModelRef.current = loaded;
      } catch {
        // Fallback visual classifier still runs if offline
      }
    })();
    return () => {
      active = false;
    };
  }, [isOpen]);

  const [savedKey, setSavedKey] = useState(
    () => localStorage.getItem(LOCAL_KEY_STORAGE) || process.env.REACT_APP_GEMINI_API_KEY || ''
  );
  const [keyDraft, setKeyDraft] = useState('');
  const [messages, setMessages] = useState([
    {
      text: t('cs2.bot.greeting'),
      sender: 'bot',
    },
  ]);

  useEffect(() => {
    setMessages((prev) =>
      prev.length === 1 && prev[0].sender === 'bot'
        ? [{ text: t('cs2.bot.greeting'), sender: 'bot' }]
        : prev
    );
  }, [i18n.language, t]);

  useEffect(() => {
    if (chatCamOpen && chatVideoRef.current && chatStreamRef.current) {
      chatVideoRef.current.srcObject = chatStreamRef.current;
      chatVideoRef.current.play().catch(() => {});
    }
  }, [chatCamOpen]);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    autoSpeakRef.current = autoSpeak;
  }, [autoSpeak]);

  useEffect(() => {
    noiseCancellationRef.current = noiseCancellation;
  }, [noiseCancellation]);

  useEffect(() => {
    i18nLangRef.current = i18n.language;
  }, [i18n.language]);

  useEffect(() => {
    savedKeyRef.current = savedKey;
  }, [savedKey]);

  useEffect(() => {
    const urlsToRevoke = audioUrlsRef.current;
    return () => {
      if (chatStreamRef.current) {
        chatStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      voiceChatModeRef.current = false;
      if (recordTimerRef.current) clearInterval(recordTimerRef.current);
      if (recognitionRef.current) {
        try {
          recognitionRef.current.onend = null;
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          cancelRecordingRef.current = true;
          mediaRecorderRef.current.stop();
        } catch {
          // ignore
        }
      }
      if (micStreamRef.current) {
        micStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      if (processedStreamRef.current) {
        processedStreamRef.current.getTracks().forEach((tr) => tr.stop());
      }
      if (clarityRafRef.current) {
        cancelAnimationFrame(clarityRafRef.current);
      }
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      urlsToRevoke.forEach((u) => {
        try {
          URL.revokeObjectURL(u);
        } catch {
          // ignore
        }
      });
    };
  }, []);

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const hasValidGeminiKey = Boolean(savedKey && savedKey.trim() && savedKey !== 'YOUR_API_KEY');

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, chatCamOpen]);

  const stopChatCamera = () => {
    if (chatStreamRef.current) {
      chatStreamRef.current.getTracks().forEach((tr) => tr.stop());
      chatStreamRef.current = null;
    }
    if (chatVideoRef.current) {
      chatVideoRef.current.srcObject = null;
    }
    setChatCamOpen(false);
  };

  const startChatCamera = async () => {
    setChatCamError('');
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      document.getElementById('chatDirectCamInput')?.click();
      return;
    }
    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      chatStreamRef.current = stream;
      setChatCamOpen(true);
    } catch {
      setChatCamError('Camera permission denied — opening device camera/gallery picker instead.');
      document.getElementById('chatDirectCamInput')?.click();
    }
  };

  // Accept ONLY REAL CIVIC PHOTOS from Camera or Gallery (rejects screenshots, AI-generated, & non-civic photos)
  const analyzeChatPhoto = async (file, dataUrl, isLiveCamera) => {
    setMessages((prev) => [
      ...prev,
      {
        sender: 'user',
        text: isLiveCamera ? '📷 Captured live camera photo' : `🖼️ Shared gallery photo (${file.name})`,
        image: dataUrl,
      },
    ]);
    setIsLoading(true);

    try {
      const img = new Image();
      await new Promise((resolve, reject) => {
        img.onload = resolve;
        img.onerror = reject;
        img.src = dataUrl;
      });

      // 0. Run Gemini Vision verification first if API key is configured (instant without waiting for TFJS MobileNet)
      const activeCopy = getChatbotCopy(i18nLangRef.current);
      const activeLangName =
        SUPPORTED_LANGUAGES.find((l) => l.code === i18nLangRef.current)?.name || 'English';
      const chatApiKey = getConfiguredGeminiKey(savedKeyRef.current);
      if (chatApiKey) {
        const geminiRes = await inspectCivicPhotoWithGemini({
          file,
          dataUrl,
          explicitKey: chatApiKey,
          isLiveCamera,
          langName: activeLangName,
        });
        if (geminiRes?.analyzed && geminiRes.analysis) {
          const g = geminiRes.analysis;
          const isSpoofFlag = g.spoofType && !['none', 'selfie_or_indoor', 'non_civic'].includes(g.spoofType);
          if (g.isAIOrFake || g.isRealPhoto === false || isSpoofFlag) {
            deliverBotReply(
              activeCopy.photoRejectedFake(g.fakeReason || 'Fake, AI-generated, or screenshot image detected')
            );
            setIsLoading(false);
            return;
          }
          if (g.isHumanOrSelfie || g.isCivic === false) {
            deliverBotReply(
              activeCopy.photoRejectedNonCivic(g.fakeReason || 'Not a civic issue photo.')
            );
            setIsLoading(false);
            return;
          }
          if (g.isCivic) {
            const validTypes = ['garbage', 'pothole', 'water_leak', 'streetlight', 'damaged_road', 'road_crack', 'open_drain'];
            const cleanType = validTypes.includes(g.issueType) ? g.issueType : 'garbage';
            const cat = getCategoryMeta(cleanType);
            const metric = estimateCivicMetrics(cat.key, img);
            const sha256 = await computeEvidenceSHA256(file);
            const gpsFix =
              gpsDataRef.current?.latitude != null
                ? gpsDataRef.current
                : await refreshChatGps({ silent: true });
            const resolvedLoc = gpsFix?.location || {
              streetName: 'GPS Location',
              area: 'City Center',
              city: 'Vijayawada',
            };
            const generated = generateCivicReportContent(cat.key, {
              location: resolvedLoc,
              confidence: 98,
            });
            const gpsText =
              gpsFix?.latitude != null
                ? ` • 📍 ${resolvedLoc.streetName}, ${resolvedLoc.area} (${Number(gpsFix.latitude).toFixed(4)}, ${Number(gpsFix.longitude).toFixed(4)})`
                : '';
            const metricText = metric ? ` • ${metric.label}: ${metric.value}` : '';
            const replyText = activeCopy.photoVerified({
              source: isLiveCamera ? activeCopy.cameraBtn.replace(/^📷\s*/, '') : activeCopy.galleryBtn.replace(/^🖼️\s*/, ''),
              icon: cat.icon,
              label: t(`cs2.categories.${cat.key}`, cat.label),
              confidence: 98,
              metricText,
              gpsText,
              hash: sha256.slice(0, 12),
            });

            setMessages((prev) => [
              ...prev,
              {
                sender: 'bot',
                text: replyText,
                actionReport: {
                  issueType: cat.key,
                  title: g.title && !/^untitled$/i.test(g.title.trim()) ? g.title.trim() : generated.title,
                  description: g.description && g.description.trim().length >= 20 ? g.description.trim() : generated.description,
                  imagePreview: dataUrl.length < 1_400_000 ? dataUrl : null,
                  latitude: gpsFix?.latitude ?? null,
                  longitude: gpsFix?.longitude ?? null,
                  location: resolvedLoc,
                },
              },
            ]);
            if (autoSpeakRef.current) speakMessage(replyText, 'latest');
            setIsLoading(false);
            return;
          }
        }
      }

      // 1. Heuristic fallback check (only loads MobileNet if Gemini wasn't available)
      if (!chatModelRef.current) {
        try {
          await tf.ready();
          chatModelRef.current = await mobilenet.load({ version: 2, alpha: 1.0 });
        } catch {
          // continue with visual fallback
        }
      }
      let predictions = [];
      if (chatModelRef.current) {
        try {
          predictions = await chatModelRef.current.classify(img, 5);
        } catch {
          predictions = [];
        }
      }

      const detection = await detectAIImage(img, file, predictions, { isLiveCamera });
      if (detection.isScreenshot) {
        deliverBotReply(activeCopy.photoRejectedFake('Screenshot detected'));
        setIsLoading(false);
        return;
      }
      if (!detection.isReal || detection.googleCheck?.isGoogleImage) {
        deliverBotReply(activeCopy.photoRejectedFake(detection.reason));
        setIsLoading(false);
        return;
      }

      // 2. Strict Civic Content check (blocks selfies/humans, documents/screens, pets, food, non-civic indoor photos)
      const content = detection.contentCheck || (await classifyCivicContent(predictions, file, img));
      if (!content.isCivic) {
        deliverBotReply(activeCopy.photoRejectedNonCivic(content.reason));
        setIsLoading(false);
        return;
      }

      const cat = getCategoryMeta(content.civicType);
      const metric = estimateCivicMetrics(cat.key, img);
      const sha256 = await computeEvidenceSHA256(file);
      const gpsFix =
        gpsDataRef.current?.latitude != null
          ? gpsDataRef.current
          : await refreshChatGps({ silent: true });
      const resolvedLoc = gpsFix?.location || {
        streetName: 'GPS Location',
        area: 'City Center',
        city: 'Vijayawada',
      };
      const generated = generateCivicReportContent(cat.key, {
        location: resolvedLoc,
        confidence: content.civicScore,
      });
      const gpsSummary =
        gpsFix?.latitude != null
          ? ` • 📍 ${resolvedLoc.streetName}, ${resolvedLoc.area} (${Number(gpsFix.latitude).toFixed(4)}, ${Number(gpsFix.longitude).toFixed(4)})`
          : ' • 📍 Tap "Update GPS" below to lock coordinates';

      const replyText = `✅ Verified Real Civic Photo (${isLiveCamera ? 'Camera' : 'Gallery'})! Detected ${cat.icon} ${cat.label} (${content.civicScore}% match)${metric ? ` • ${metric.label}: ${metric.value}` : ''}${gpsSummary}. SHA-256: ${sha256.slice(0, 12)}… Tap below to raise your Token ID!`;

      setMessages((prev) => [
        ...prev,
        {
          sender: 'bot',
          text: replyText,
          actionReport: {
            issueType: cat.key,
            title: generated.title,
            description: generated.description,
            imagePreview: dataUrl.length < 1_400_000 ? dataUrl : null,
            latitude: gpsFix?.latitude ?? null,
            longitude: gpsFix?.longitude ?? null,
            location: resolvedLoc,
          },
        },
      ]);
      if (autoSpeakRef.current) {
        speakMessage(replyText, 'latest');
      }
    } catch {
      deliverBotReply('Could not analyze this photo. Please try another clear real civic photo from 📷 Camera or 🖼️ Gallery.');
    } finally {
      setIsLoading(false);
    }
  };

  const captureChatPhoto = async () => {
    const video = chatVideoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth || 640;
    canvas.height = video.videoHeight || 480;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

    const now = new Date();
    ctx.fillStyle = 'rgba(15,23,42,0.72)';
    ctx.fillRect(8, canvas.height - 28, Math.min(canvas.width - 16, 280), 22);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 11px monospace';
    ctx.fillText(`CIVICBOT LIVE • ${now.toLocaleTimeString('en-IN')}`, 14, canvas.height - 13);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/jpeg', 0.88));
    const file = new File([blob], `chat_live_${now.getTime()}.jpg`, { type: 'image/jpeg' });
    stopChatCamera();
    await analyzeChatPhoto(file, dataUrl, true);
  };

  const handleChatFilePick = (e, isLiveCam = false) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        analyzeChatPhoto(file, reader.result, isLiveCam);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRaiseTokenFromChat = async (actionReport, msgIndex) => {
    const user = (() => {
      try {
        return JSON.parse(localStorage.getItem('user') || '{}');
      } catch {
        return {};
      }
    })();

    let lat = actionReport.latitude ?? gpsDataRef.current?.latitude ?? null;
    let lon = actionReport.longitude ?? gpsDataRef.current?.longitude ?? null;
    let loc = actionReport.location || gpsDataRef.current?.location || null;

    if (lat === null || lon === null) {
      const fix = await refreshChatGps({ silent: true });
      if (fix) {
        lat = fix.latitude;
        lon = fix.longitude;
        loc = fix.location;
      }
    }

    const finalLocation = loc || {
      streetName: 'MG Road, Auto-GPS Zone',
      area: 'City Center',
      city: 'Vijayawada',
      district: 'NTR',
      state: 'Andhra Pradesh',
      municipality: 'Municipal Corporation',
    };
    const finalLat = lat ?? 16.5062;
    const finalLon = lon ?? 80.648;

    const rec = saveSubmittedIssueRecord({
      issueType: actionReport.issueType,
      title: actionReport.title,
      description: actionReport.description,
      location: finalLocation,
      latitude: finalLat,
      longitude: finalLon,
      priority: 'high',
      imagePreview: actionReport.imagePreview,
      user,
    });
    const activeCopy = getChatbotCopy(i18nLangRef.current);
    const cat = getCategoryMeta(actionReport.issueType);
    setMessages((prev) =>
      prev
        .map((m, idx) => (idx === msgIndex ? { ...m, raisedTokenId: rec.tokenId, raisedRecord: rec } : m))
        .concat({
          sender: 'bot',
          text: activeCopy.tokenDone({
            tokenId: rec.tokenId,
            label: t(`cs2.categories.${cat.key}`, cat.label),
            address: `${finalLocation.streetName}, ${finalLocation.area}`,
            lat: Number(finalLat).toFixed(4),
            lon: Number(finalLon).toFixed(4),
          }),
        })
    );
  };

  const handleSaveApiKey = (e) => {
    e.preventDefault();
    const cleaned = keyDraft.trim();
    if (!cleaned) {
      localStorage.removeItem(LOCAL_KEY_STORAGE);
      setSavedKey(process.env.REACT_APP_GEMINI_API_KEY || '');
      setShowKeyConfig(false);
      setMessages((prev) => [
        ...prev,
        { text: 'Switched to CivicBot AI Built-in Daily Chat & Smart Engine (no API key needed).', sender: 'bot' },
      ]);
      return;
    }
    localStorage.setItem(LOCAL_KEY_STORAGE, cleaned);
    setSavedKey(cleaned);
    setKeyDraft('');
    setShowKeyConfig(false);
    setMessages((prev) => [
      ...prev,
      { text: '✅ Gemini API key saved! Full live Google Gemini human conversation mode is active.', sender: 'bot' },
    ]);
  };

  const stopSpeaking = () => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setSpeakingMsgIdx(null);
  };

  const speakMessage = (text, msgKey = 'latest', onComplete = null) => {
    const cleaned = cleanTextForSpeech(text);
    if (!cleaned || !('speechSynthesis' in window)) {
      if (onComplete) onComplete();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = getSpeechLocale(i18nLangRef.current);
      utter.rate = 1.0;
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        setSpeakingMsgIdx(null);
        if (onComplete) onComplete();
      };
      utter.onstart = () => setSpeakingMsgIdx(msgKey);
      utter.onend = done;
      utter.onerror = done;
      window.speechSynthesis.speak(utter);
    } catch {
      setSpeakingMsgIdx(null);
      if (onComplete) onComplete();
    }
  };

  const stopRecognitionSafe = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }
  };

  const stopLiveVoiceCall = () => {
    voiceChatModeRef.current = false;
    setVoiceChatMode(false);
    setVoiceCallState('idle');
    setInterimTranscript('');
    stopRecognitionSafe();
    stopSpeaking();
  };

  const startLiveVoiceTurn = () => {
    if (!voiceChatModeRef.current) return;
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Live Voice Conversation requires Chrome or Edge.');
      stopLiveVoiceCall();
      return;
    }

    stopRecognitionSafe();
    stopSpeaking();
    setVoiceError('');
    setInterimTranscript('');
    setVoiceCallState('listening');

    let finalSpoken = '';
    let latestInterim = '';
    let submitted = false;

    try {
      const rec = new SpeechRec();
      rec.lang = getSpeechLocale(i18nLangRef.current);
      rec.continuous = false;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      recognitionRef.current = rec;

      rec.onresult = (event) => {
        let interim = '';
        for (let idx = event.resultIndex; idx < event.results.length; idx += 1) {
          const piece = event.results[idx][0]?.transcript || '';
          if (event.results[idx].isFinal) {
            finalSpoken += `${piece} `;
          } else {
            interim += piece;
          }
        }
        latestInterim = interim;
        setInterimTranscript((finalSpoken + interim).trim());
      };

      rec.onerror = (ev) => {
        if (!voiceChatModeRef.current) return;
        if (ev.error === 'not-allowed' || ev.error === 'service-not-allowed') {
          setVoiceError('Microphone permission denied. Please allow microphone access to use Live Voice.');
          stopLiveVoiceCall();
          return;
        }
        if (ev.error === 'no-speech' || ev.error === 'aborted') {
          return;
        }
      };

      rec.onend = () => {
        if (!voiceChatModeRef.current || submitted) return;
        const spoken = (finalSpoken || latestInterim).trim();
        setInterimTranscript('');
        if (spoken) {
          submitted = true;
          setVoiceCallState('thinking');
          handleSend(spoken, {
            isVoiceMessage: true,
            speakReply: true,
            fromLiveCall: true,
          });
        } else {
          // Gently keep listening while Live Voice Call is active
          setTimeout(() => {
            if (voiceChatModeRef.current) startLiveVoiceTurn();
          }, 350);
        }
      };

      rec.start();
    } catch {
      setVoiceError('Could not start microphone. Please check browser mic permissions.');
      stopLiveVoiceCall();
    }
  };

  const toggleLiveVoiceCall = () => {
    if (voiceChatModeRef.current) {
      stopLiveVoiceCall();
      return;
    }
    if (isRecordingVoice) {
      stopVoiceMessageRecording(true);
    }
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError('Live Voice Conversation works best in Chrome or Edge. You can still record a 🎙️ Voice Message below!');
      return;
    }
    voiceChatModeRef.current = true;
    setVoiceChatMode(true);
    setAutoSpeak(true);
    autoSpeakRef.current = true;
    startLiveVoiceTurn();
  };

  const cleanupNoiseCancellationPipeline = () => {
    if (clarityRafRef.current) {
      cancelAnimationFrame(clarityRafRef.current);
      clarityRafRef.current = null;
    }
    if (processedStreamRef.current) {
      processedStreamRef.current.getTracks().forEach((tr) => tr.stop());
      processedStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setVoiceClarityLevel(0);
    setNoiseGateActive(false);
  };

  // 5-stage Web Audio API Noise Cancellation & Voice Clarity DSP chain:
  // High-pass (rumble/fan cut) -> Low-pass (hiss cut) -> Vocal Presence EQ -> Compressor -> Adaptive Noise Gate
  const createNoiseCancelledStream = (rawStream) => {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return rawStream;

    try {
      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;

      const source = ctx.createMediaStreamSource(rawStream);

      // 1. High-pass filter: cuts low-frequency AC hum, fan rumble, wind & traffic drone
      const highpass = ctx.createBiquadFilter();
      highpass.type = 'highpass';
      highpass.frequency.value = 115;
      highpass.Q.value = 0.75;

      // 2. Low-pass filter: trims harsh high-frequency static/hiss while keeping crisp speech
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 7000;
      lowpass.Q.value = 0.7;

      // 3. Speech presence boost: enhances human vocal intelligibility around 2.6 kHz
      const presence = ctx.createBiquadFilter();
      presence.type = 'peaking';
      presence.frequency.value = 2600;
      presence.Q.value = 1.1;
      presence.gain.value = 3.5;

      // 4. Dynamics compressor: levels soft and loud voice peaks for clear playback
      const compressor = ctx.createDynamicsCompressor();
      compressor.threshold.value = -26;
      compressor.knee.value = 24;
      compressor.ratio.value = 4;
      compressor.attack.value = 0.004;
      compressor.release.value = 0.14;

      // 5. Analyser + Adaptive Noise Gate: suppresses ambient noise floor during silence
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      const gateGain = ctx.createGain();
      gateGain.gain.value = 1.0;

      const destination = ctx.createMediaStreamDestination();

      source.connect(highpass);
      highpass.connect(lowpass);
      lowpass.connect(presence);
      presence.connect(compressor);
      compressor.connect(analyser);
      analyser.connect(gateGain);
      gateGain.connect(destination);

      processedStreamRef.current = destination.stream;

      const timeData = new Float32Array(analyser.fftSize);
      const NOISE_FLOOR_RMS = 0.015;
      let lastUiUpdate = 0;

      const monitorClarity = () => {
        if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') return;
        analyser.getFloatTimeDomainData(timeData);
        let sumSq = 0;
        for (let idx = 0; idx < timeData.length; idx += 1) {
          sumSq += timeData[idx] * timeData[idx];
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const nowTime = ctx.currentTime;
        const isAmbientNoise = rms < NOISE_FLOOR_RMS;

        if (isAmbientNoise) {
          gateGain.gain.setTargetAtTime(0.07, nowTime, 0.06);
        } else {
          gateGain.gain.setTargetAtTime(1.05, nowTime, 0.012);
        }

        const perfNow = performance.now();
        if (perfNow - lastUiUpdate > 85) {
          lastUiUpdate = perfNow;
          setNoiseGateActive(isAmbientNoise);
          setVoiceClarityLevel(Math.min(100, Math.round(rms * 460)));
        }
        clarityRafRef.current = requestAnimationFrame(monitorClarity);
      };

      clarityRafRef.current = requestAnimationFrame(monitorClarity);
      return destination.stream;
    } catch {
      cleanupNoiseCancellationPipeline();
      return rawStream;
    }
  };

  const startVoiceMessageRecording = async () => {
    setVoiceError('');
    if (voiceChatModeRef.current) {
      stopLiveVoiceCall();
    }
    stopSpeaking();
    stopRecognitionSafe();
    cleanupNoiseCancellationPipeline();

    finalTranscriptRef.current = '';
    interimTranscriptRef.current = '';
    cancelRecordingRef.current = false;
    audioChunksRef.current = [];
    recordSecondsRef.current = 0;
    setRecordSeconds(0);
    setInterimTranscript('');

    let hasAudioRecorder = false;
    const useNC = noiseCancellationRef.current;

    if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        const audioConstraints = useNC
          ? {
              noiseSuppression: true,
              echoCancellation: true,
              autoGainControl: true,
              channelCount: 1,
            }
          : {
              noiseSuppression: false,
              echoCancellation: false,
              autoGainControl: false,
            };

        const rawStream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
        micStreamRef.current = rawStream;

        const recordStream = useNC ? createNoiseCancelledStream(rawStream) : rawStream;

        let recorderOptions = {};
        if (MediaRecorder.isTypeSupported('audio/webm;codecs=opus')) {
          recorderOptions = { mimeType: 'audio/webm;codecs=opus' };
        } else if (MediaRecorder.isTypeSupported('audio/webm')) {
          recorderOptions = { mimeType: 'audio/webm' };
        } else if (MediaRecorder.isTypeSupported('audio/mp4')) {
          recorderOptions = { mimeType: 'audio/mp4' };
        }

        const recorder = new MediaRecorder(recordStream, recorderOptions);
        mediaRecorderRef.current = recorder;

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = () => {
          if (recordTimerRef.current) {
            clearInterval(recordTimerRef.current);
            recordTimerRef.current = null;
          }
          cleanupNoiseCancellationPipeline();
          if (micStreamRef.current) {
            micStreamRef.current.getTracks().forEach((tr) => tr.stop());
            micStreamRef.current = null;
          }
          setIsRecordingVoice(false);

          if (cancelRecordingRef.current) {
            audioChunksRef.current = [];
            setInterimTranscript('');
            return;
          }

          const durationSec = Math.max(1, recordSecondsRef.current);
          const mimeType = recorder.mimeType || 'audio/webm';
          let audioUrl = null;
          if (audioChunksRef.current.length > 0) {
            const blob = new Blob(audioChunksRef.current, { type: mimeType });
            audioUrl = URL.createObjectURL(blob);
            audioUrlsRef.current.push(audioUrl);
          }

          const spokenText = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
          setInterimTranscript('');

          handleSend(spokenText || '🎤 Voice message', {
            audioUrl,
            audioDuration: durationSec,
            isVoiceMessage: true,
            noiseCancelled: useNC,
            speakReply: true,
            noTranscript: !spokenText,
          });
        };

        recorder.start(250);
        hasAudioRecorder = true;
      } catch {
        cleanupNoiseCancellationPipeline();
        setVoiceError('Microphone permission denied. Please allow mic access in your browser.');
        return;
      }
    }

    // Run live SpeechRecognition in parallel to transcribe the voice message
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        const rec = new SpeechRec();
        rec.lang = getSpeechLocale(i18nLangRef.current);
        rec.continuous = true;
        rec.interimResults = true;
        rec.maxAlternatives = 1;
        recognitionRef.current = rec;

        rec.onresult = (event) => {
          let interim = '';
          for (let idx = event.resultIndex; idx < event.results.length; idx += 1) {
            const piece = event.results[idx][0]?.transcript || '';
            if (event.results[idx].isFinal) {
              finalTranscriptRef.current += `${piece} `;
            } else {
              interim += piece;
            }
          }
          interimTranscriptRef.current = interim;
          setInterimTranscript(`${finalTranscriptRef.current}${interim}`.trim());
        };

        rec.onerror = () => {
          // Keep audio recording running even if speech-to-text has a transient error
        };

        rec.start();
      } catch {
        // Audio recording still works without live transcription
      }
    } else if (!hasAudioRecorder) {
      setVoiceError('Voice recording is not supported in this browser. Please use Chrome or Edge.');
      return;
    }

    setIsRecordingVoice(true);
    recordTimerRef.current = setInterval(() => {
      recordSecondsRef.current += 1;
      setRecordSeconds(recordSecondsRef.current);
    }, 1000);
  };

  const stopVoiceMessageRecording = (cancel = false) => {
    cancelRecordingRef.current = cancel;
    stopRecognitionSafe();
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        setIsRecordingVoice(false);
      }
      return;
    }

    // Fallback path when only SpeechRecognition ran without MediaRecorder
    setIsRecordingVoice(false);
    if (!cancel) {
      const spokenText = `${finalTranscriptRef.current} ${interimTranscriptRef.current}`.trim();
      setInterimTranscript('');
      if (spokenText) {
        handleSend(spokenText, {
          audioDuration: Math.max(1, recordSecondsRef.current),
          isVoiceMessage: true,
          speakReply: true,
        });
      }
    } else {
      setInterimTranscript('');
    }
  };

  const deliverBotReply = (replyText, options = {}) => {
    const { speakReply = false, fromLiveCall = false } = options;
    let botIndex = null;
    setMessages((prev) => {
      botIndex = prev.length;
      return [...prev, { text: replyText, sender: 'bot', isVoiceReply: speakReply || autoSpeakRef.current }];
    });

    const shouldSpeak = speakReply || autoSpeakRef.current || fromLiveCall;
    if (shouldSpeak) {
      if (fromLiveCall && voiceChatModeRef.current) {
        setVoiceCallState('speaking');
      }
      speakMessage(replyText, botIndex ?? 'latest', () => {
        if (fromLiveCall && voiceChatModeRef.current) {
          setTimeout(() => {
            if (voiceChatModeRef.current) startLiveVoiceTurn();
          }, 350);
        }
      });
    } else if (fromLiveCall && voiceChatModeRef.current) {
      setTimeout(() => {
        if (voiceChatModeRef.current) startLiveVoiceTurn();
      }, 350);
    }
  };

  const handleSend = async (overrideText = null, options = {}) => {
    const {
      audioUrl = null,
      audioDuration = null,
      isVoiceMessage = false,
      noiseCancelled = false,
      speakReply = false,
      fromLiveCall = false,
      noTranscript = false,
    } = options;

    const userMsg = (overrideText !== null ? overrideText : input).trim();
    if (!userMsg && !audioUrl) return;

    const userBubble = {
      text: userMsg || '🎤 Voice message',
      sender: 'user',
      ...(audioUrl ? { audioUrl } : {}),
      ...(audioDuration ? { audioDuration } : {}),
      ...(isVoiceMessage ? { isVoiceMessage: true } : {}),
      ...(noiseCancelled ? { noiseCancelled: true } : {}),
    };

    const updatedHistory = [...messagesRef.current, userBubble];
    messagesRef.current = updatedHistory;
    setMessages(updatedHistory);
    if (overrideText === null) setInput('');
    setIsLoading(true);

    try {
      if (noTranscript) {
        deliverBotReply(
          '🎙️ I received your voice message! I could not hear clear speech words in that clip — try speaking a little closer to the mic, or tap 📞 Live Voice for real-time voice conversation!',
          { speakReply: true, fromLiveCall }
        );
        setIsLoading(false);
        return;
      }

      const activeCopy = getChatbotCopy(i18nLangRef.current);
      if (/(track my gps|track gps|my gps|my location|where am i|get gps|current location|gps|లోకేషన్|लोकेशन|இருப்பிடம்|ಸ್ಥಳ|ubicación|rastrear)/i.test(userMsg)) {
        const fix = await refreshChatGps();
        if (fix) {
          const mapUrl = `https://www.google.com/maps?q=${fix.latitude},${fix.longitude}`;
          deliverBotReply(
            `${activeCopy.gpsLockedTitle}\n📍 ${fix.location.streetName}, ${fix.location.area}, ${fix.location.city}\n(${Number(fix.latitude).toFixed(5)}, ${Number(fix.longitude).toFixed(5)}${fix.accuracy ? ` • ±${Math.round(fix.accuracy)}m` : ''})\n${activeCopy.gpsMap}: ${mapUrl}`,
            { speakReply, fromLiveCall }
          );
        } else {
          deliverBotReply(activeCopy.gpsDeniedMsg, { speakReply, fromLiveCall });
        }
        setIsLoading(false);
        return;
      }

      const activeKey = savedKeyRef.current;
      const keyReady = Boolean(activeKey && activeKey.trim() && activeKey !== 'YOUR_API_KEY');
      if (keyReady) {
        const genAI = new GoogleGenerativeAI(activeKey.trim());
        const activeLangName =
          SUPPORTED_LANGUAGES.find((l) => l.code === i18nLangRef.current)?.name || 'English';
        const recentContext = updatedHistory
          .slice(-6)
          .map((m) => `${m.sender === 'user' ? 'User' : 'CivicBot'}: ${m.text}`)
          .join('\n');

        const prompt = `You are CivicBot AI, a warm, friendly, natural human-conversation AI companion AND smart city assistant for CivicSense AI (by Sujju Software Solutions).
Chat naturally like a helpful friend for everyday daily human conversations (greetings, feelings, advice, jokes, study/work questions, life chats), AND help with CivicSense AI features (in-chat camera/gallery real photo verification, Token IDs, Community Feed, Leaderboard, Power BI Analytics, Smart Civic Services, Digital Twin, IoT sensors).
The user's active UI language is ${activeLangName}. Respond in ${activeLangName} unless the user writes or speaks in another language.
${isVoiceMessage ? 'The user sent this as a voice message. Keep your reply conversational, concise, and natural when spoken aloud.' : ''}
Recent conversation:
${recentContext}
Respond warmly, naturally, and concisely in plain text (no markdown).`;

        const modelsToTry = GEMINI_MODELS;
        for (const modelName of modelsToTry) {
          try {
            const model = genAI.getGenerativeModel({ model: modelName });
            const result = await model.generateContent(prompt);
            const reply = result.response.text();
            if (reply) {
              deliverBotReply(reply, { speakReply, fromLiveCall });
              setIsLoading(false);
              return;
            }
          } catch {
            // Try next model or fall back to built-in engine
          }
        }
      }

      const localReply = buildHumanAndCivicReply(userMsg, i18nLangRef.current, updatedHistory);
      deliverBotReply(localReply, { speakReply, fromLiveCall });
    } catch {
      deliverBotReply(buildHumanAndCivicReply(userMsg, i18nLangRef.current, updatedHistory), {
        speakReply,
        fromLiveCall,
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{ position: 'fixed', bottom: '20px', right: '20px', zIndex: 1000 }}>
      {/* Hidden inputs for in-chat Gallery & Direct Device Camera */}
      <input
        id="chatGalleryInput"
        type="file"
        accept="image/*"
        style={{ display: 'none' }}
        onChange={(e) => handleChatFilePick(e, false)}
      />
      <input
        id="chatDirectCamInput"
        type="file"
        accept="image/*"
        capture="environment"
        style={{ display: 'none' }}
        onChange={(e) => handleChatFilePick(e, true)}
      />

      {isOpen ? (
        <div
          style={{
            width: '370px',
            maxWidth: '94vw',
            height: '520px',
            background: '#fff',
            borderRadius: '14px',
            boxShadow: '0 10px 30px rgba(15,23,42,0.28)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            border: '1px solid #cbd5e1',
          }}
        >
          <div
            style={{
              background: 'linear-gradient(135deg, #1d4ed8, #4f46e5)',
              color: '#fff',
              padding: '12px 14px',
              fontWeight: 'bold',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '13.5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {botCopy.headerTitle}
              </div>
              <div style={{ fontSize: '10px', opacity: 0.9, fontWeight: 500, display: 'flex', alignItems: 'center', gap: '6px' }}>
                <span>
                  {voiceChatMode
                    ? botCopy.liveVoiceSub
                    : hasValidGeminiKey
                      ? botCopy.geminiSub
                      : botCopy.voicePhotoSub}
                </span>
                <select
                  aria-label="CivicBot Language"
                  value={(i18n.language || 'en').split('-')[0]}
                  onChange={(e) => {
                    const lng = e.target.value;
                    i18n.changeLanguage(lng);
                    localStorage.setItem('preferredLanguage', lng);
                    const langMeta = SUPPORTED_LANGUAGES.find((l) => l.code === lng);
                    const nextCopy = getChatbotCopy(lng);
                    if (messagesRef.current.length > 1) {
                      setMessages((prev) => [
                        ...prev,
                        { sender: 'bot', text: nextCopy.langSwitched(langMeta?.native || lng) },
                      ]);
                    }
                  }}
                  style={{
                    background: 'rgba(255,255,255,0.2)',
                    color: '#fff',
                    border: '1px solid rgba(255,255,255,0.4)',
                    borderRadius: '5px',
                    padding: '1px 4px',
                    fontSize: '10px',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {SUPPORTED_LANGUAGES.map((lang) => (
                    <option key={lang.code} value={lang.code} style={{ color: '#0f172a', background: '#fff' }}>
                      🌐 {lang.native}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
              <button
                type="button"
                onClick={() => setShowWhatsAppPanel((v) => !v)}
                title="Generate & Open WhatsApp API Link for CivicSense Chat"
                style={{
                  background: showWhatsAppPanel ? '#16a34a' : '#22c55e',
                  border: 'none',
                  color: showWhatsAppPanel ? '#fff' : '#052e16',
                  borderRadius: '6px',
                  padding: '4px 7px',
                  cursor: 'pointer',
                  fontSize: '11.5px',
                  fontWeight: 800,
                }}
              >
                💬 WA
              </button>
              <button
                type="button"
                onClick={() => setNoiseCancellation((v) => !v)}
                title={
                  noiseCancellation
                    ? 'Noise Cancellation ON — High-Pass, Echo Cut, Vocal Boost & Adaptive Noise Gate active'
                    : 'Noise Cancellation OFF — Click to enable studio voice clarity'
                }
                style={{
                  background: noiseCancellation ? '#10b981' : 'rgba(255,255,255,0.18)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '6px',
                  padding: '4px 6px',
                  cursor: 'pointer',
                  fontSize: '11px',
                  fontWeight: 800,
                }}
              >
                {noiseCancellation ? '✨ NC' : 'NC Off'}
              </button>
              <button
                type="button"
                onClick={() => setAutoSpeak((v) => !v)}
                title="Toggle Auto Voice Replies"
                style={{
                  background: autoSpeak ? '#10b981' : 'rgba(255,255,255,0.18)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '6px',
                  padding: '4px 7px',
                  cursor: 'pointer',
                  fontSize: '12px',
                }}
              >
                {autoSpeak ? '🔊' : '🔇'}
              </button>
              <button
                type="button"
                onClick={() => setShowKeyConfig((v) => !v)}
                title="Configure Google Gemini API Key"
                style={{
                  background: 'rgba(255,255,255,0.18)',
                  border: 'none',
                  color: '#fff',
                  borderRadius: '6px',
                  padding: '4px 8px',
                  cursor: 'pointer',
                  fontSize: '12px',
                  fontWeight: 700,
                }}
              >
                🔑 Key
              </button>
              <button
                type="button"
                onClick={() => {
                  stopChatCamera();
                  stopLiveVoiceCall();
                  if (isRecordingVoice) stopVoiceMessageRecording(true);
                  stopSpeaking();
                  setIsOpen(false);
                }}
                style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '16px' }}
              >
                ✖
              </button>
            </div>
          </div>

          {showWhatsAppPanel && (() => {
            const waLinks = getWhatsAppIntegrationLinks(
              waPhoneDraft,
              'Hi CivicSense AI! I am connecting from CivicBot AI to report/track a civic issue.'
            );
            return (
              <div
                style={{
                  padding: '10px 12px',
                  background: '#ecfdf5',
                  borderBottom: '1px solid #86efac',
                  fontSize: '11.5px',
                  color: '#064e3b',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontWeight: 800 }}>💬 WhatsApp API Link Generator</span>
                  <button
                    type="button"
                    onClick={() => setShowWhatsAppPanel(false)}
                    style={{ border: 'none', background: 'transparent', color: '#065f46', cursor: 'pointer', fontWeight: 800 }}
                  >
                    ✖
                  </button>
                </div>
                <div style={{ display: 'flex', gap: '5px' }}>
                  <input
                    type="tel"
                    value={waPhoneDraft}
                    onChange={(e) => setWaPhoneDraft(e.target.value)}
                    placeholder="Enter WhatsApp number (e.g. 9876543210)"
                    style={{ flex: 1, padding: '5px 8px', borderRadius: '6px', border: '1px solid #6ee7b7', fontSize: '12px' }}
                  />
                  <button
                    type="button"
                    onClick={() => {
                      saveWhatsAppConfig({ citizenPhone: waPhoneDraft });
                      setWaCopyNotice('✅ Saved!');
                      setTimeout(() => setWaCopyNotice(''), 2500);
                    }}
                    style={{ padding: '5px 9px', borderRadius: '6px', border: 'none', background: '#059669', color: '#fff', fontWeight: 700, fontSize: '11.5px', cursor: 'pointer' }}
                  >
                    Save
                  </button>
                </div>
                <input
                  type="text"
                  readOnly
                  value={waLinks.waWebLink}
                  style={{ width: '100%', padding: '5px 7px', borderRadius: '6px', border: '1px solid #a7f3d0', background: '#fff', color: '#065f46', fontSize: '10.5px', fontFamily: 'monospace' }}
                />
                <div style={{ display: 'flex', gap: '5px' }}>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(waLinks.waWebLink);
                        setWaCopyNotice('📋 WhatsApp Web Link Copied!');
                      } catch {
                        setWaCopyNotice('Select & copy the link above');
                      }
                      setTimeout(() => setWaCopyNotice(''), 2500);
                    }}
                    style={{ flex: 1, padding: '6px', borderRadius: '6px', border: '1px solid #10b981', background: '#fff', color: '#047857', fontWeight: 800, fontSize: '11px', cursor: 'pointer' }}
                  >
                    📋 Copy Web Link
                  </button>
                  <a
                    href={waLinks.waWebLink}
                    target="_blank"
                    rel="noreferrer"
                    style={{ flex: 1, padding: '6px', borderRadius: '6px', border: 'none', background: '#16a34a', color: '#fff', fontWeight: 800, fontSize: '11px', textDecoration: 'none', textAlign: 'center' }}
                  >
                    🌐 Open WA Web
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      sendWhatsAppMessage({
                        phone: waPhoneDraft,
                        message:
                          'Hi CivicSense AI! I am connecting from CivicBot AI to report/track a civic issue.',
                      })
                    }
                    style={{ padding: '6px 8px', borderRadius: '6px', border: 'none', background: '#059669', color: '#fff', fontWeight: 800, fontSize: '11px', cursor: 'pointer' }}
                  >
                    💬 App
                  </button>
                </div>
                {waCopyNotice && (
                  <div style={{ fontSize: '11px', fontWeight: 700, color: '#047857' }}>{waCopyNotice}</div>
                )}
              </div>
            );
          })()}

          {showKeyConfig && (
            <form
              onSubmit={handleSaveApiKey}
              style={{
                padding: '10px 12px',
                background: '#eff6ff',
                borderBottom: '1px solid #bfdbfe',
                fontSize: '12px',
                color: '#1e3a8a',
              }}
            >
              <div style={{ fontWeight: 700, marginBottom: '4px' }}>🔑 Connect Free Google Gemini API Key</div>
              <div style={{ marginBottom: '6px', fontSize: '11px' }}>
                Get yours free at{' '}
                <a href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer" style={{ color: '#2563eb', fontWeight: 700 }}>
                  aistudio.google.com/apikey
                </a>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="password"
                  value={keyDraft}
                  onChange={(e) => setKeyDraft(e.target.value)}
                  placeholder="Paste AIza... key (blank to reset)"
                  style={{ flex: 1, padding: '6px 8px', borderRadius: '6px', border: '1px solid #93c5fd', fontSize: '12px' }}
                />
                <button
                  type="submit"
                  style={{ padding: '6px 10px', borderRadius: '6px', border: 'none', background: '#2563eb', color: '#fff', fontWeight: 700, cursor: 'pointer', fontSize: '12px' }}
                >
                  Save
                </button>
              </div>
            </form>
          )}

          {/* In-Chat Live Camera Viewfinder */}
          {chatCamOpen && (
            <div style={{ padding: '8px', background: '#0f172a', borderBottom: '1px solid #334155' }}>
              <video
                ref={chatVideoRef}
                autoPlay
                playsInline
                muted
                style={{ width: '100%', height: '165px', objectFit: 'cover', borderRadius: '8px', background: '#000', display: 'block' }}
              />
              <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                <button
                  type="button"
                  onClick={captureChatPhoto}
                  style={{ flex: 1, padding: '7px', borderRadius: '6px', border: 'none', background: '#10b981', color: '#fff', fontWeight: 800, fontSize: '12px', cursor: 'pointer' }}
                >
                  {botCopy.captureBtn}
                </button>
                <button
                  type="button"
                  onClick={stopChatCamera}
                  style={{ padding: '7px 12px', borderRadius: '6px', border: 'none', background: '#475569', color: '#fff', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                >
                  {botCopy.cancelBtn}
                </button>
              </div>
            </div>
          )}

          {chatCamError && (
            <div style={{ padding: '6px 10px', background: '#fef2f2', color: '#991b1b', fontSize: '11.5px' }}>
              {chatCamError}
            </div>
          )}

          {voiceError && (
            <div
              style={{
                padding: '6px 10px',
                background: '#fef2f2',
                color: '#991b1b',
                fontSize: '11.5px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <span>{voiceError}</span>
              <button
                type="button"
                onClick={() => setVoiceError('')}
                style={{ border: 'none', background: 'transparent', color: '#991b1b', cursor: 'pointer', fontWeight: 800 }}
              >
                ✖
              </button>
            </div>
          )}

          {/* Continuous Live Voice Conversation Banner */}
          {voiceChatMode && (
            <div
              style={{
                padding: '8px 10px',
                background: 'linear-gradient(135deg, #064e3b, #0f766e)',
                color: '#ecfdf5',
                borderBottom: '1px solid #10b981',
                fontSize: '12px',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                <div style={{ fontWeight: 800 }}>
                  {voiceCallState === 'listening'
                    ? '🎙️ Listening — speak naturally...'
                    : voiceCallState === 'thinking'
                      ? '🤖 Understanding your voice...'
                      : voiceCallState === 'speaking'
                        ? '🔊 CivicBot is replying by voice...'
                        : '📞 Live Voice Conversation Active'}
                </div>
                <div style={{ display: 'flex', gap: '4px' }}>
                  {voiceCallState === 'speaking' && (
                    <button
                      type="button"
                      onClick={() => startLiveVoiceTurn()}
                      style={{
                        padding: '3px 7px',
                        borderRadius: '5px',
                        border: 'none',
                        background: '#34d399',
                        color: '#064e3b',
                        fontWeight: 800,
                        fontSize: '11px',
                        cursor: 'pointer',
                      }}
                    >
                      🎙️ Speak
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={stopLiveVoiceCall}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '5px',
                      border: 'none',
                      background: '#ef4444',
                      color: '#fff',
                      fontWeight: 800,
                      fontSize: '11px',
                      cursor: 'pointer',
                    }}
                  >
                    ⏹️ End
                  </button>
                </div>
              </div>
              {interimTranscript && (
                <div
                  style={{
                    marginTop: '4px',
                    fontSize: '11.5px',
                    background: 'rgba(255,255,255,0.14)',
                    padding: '4px 7px',
                    borderRadius: '6px',
                    fontStyle: 'italic',
                  }}
                >
                  “{interimTranscript}”
                </div>
              )}
            </div>
          )}

          {/* Live GPS Location Tracker Bar (mirrors /report-issue GPS + Nominatim) */}
          <div
            style={{
              padding: '6px 10px',
              background: gpsStatus === 'locked' ? '#ecfdf5' : gpsStatus === 'error' ? '#fef2f2' : '#f0f9ff',
              borderBottom: `1px solid ${gpsStatus === 'locked' ? '#a7f3d0' : gpsStatus === 'error' ? '#fecaca' : '#bae6fd'}`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '6px',
              fontSize: '11px',
            }}
          >
            <div style={{ flex: 1, minWidth: 0, color: gpsStatus === 'locked' ? '#065f46' : gpsStatus === 'error' ? '#991b1b' : '#0369a1' }}>
              <div style={{ fontWeight: 800, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {gpsStatus === 'acquiring'
                  ? botCopy.gpsAcquiring
                  : gpsStatus === 'locked' && gpsData.latitude != null
                    ? `📍 ${gpsData.location?.streetName || 'GPS'}, ${gpsData.location?.area || ''}`
                    : gpsStatus === 'error'
                      ? `${botCopy.gpsNeedPerm} (${gpsError || ''})`
                      : botCopy.gpsReady}
              </div>
              {gpsData.latitude != null && (
                <div style={{ fontSize: '10px', fontFamily: 'monospace', opacity: 0.9 }}>
                  {Number(gpsData.latitude).toFixed(5)}, {Number(gpsData.longitude).toFixed(5)}
                  {gpsData.accuracy ? ` • ±${Math.round(gpsData.accuracy)}m` : ''}
                  {liveGpsActive ? ` • ${botCopy.gpsLive}` : ''}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '4px', flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => refreshChatGps()}
                title="Capture current GPS & street address"
                style={{
                  padding: '4px 7px',
                  borderRadius: '6px',
                  border: '1px solid #10b981',
                  background: '#fff',
                  color: '#047857',
                  fontWeight: 800,
                  fontSize: '10.5px',
                  cursor: 'pointer',
                }}
              >
                {gpsStatus === 'acquiring' ? '⏳' : gpsStatus === 'locked' ? botCopy.gpsRefresh : botCopy.gpsGet}
              </button>
              <button
                type="button"
                onClick={toggleLiveGpsTracking}
                title="Toggle continuous real-time GPS tracking"
                style={{
                  padding: '4px 7px',
                  borderRadius: '6px',
                  border: `1px solid ${liveGpsActive ? '#dc2626' : '#0284c7'}`,
                  background: liveGpsActive ? '#fee2e2' : '#e0f2fe',
                  color: liveGpsActive ? '#991b1b' : '#0369a1',
                  fontWeight: 800,
                  fontSize: '10.5px',
                  cursor: 'pointer',
                }}
              >
                {liveGpsActive ? botCopy.gpsLive : botCopy.gpsTrack}
              </button>
              {gpsData.latitude != null && (
                <a
                  href={`https://www.google.com/maps?q=${gpsData.latitude},${gpsData.longitude}`}
                  target="_blank"
                  rel="noreferrer"
                  title="Open tracked coordinates in Google Maps"
                  style={{
                    padding: '4px 7px',
                    borderRadius: '6px',
                    border: '1px solid #93c5fd',
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    fontWeight: 800,
                    fontSize: '10.5px',
                    textDecoration: 'none',
                  }}
                >
                  {botCopy.gpsMap}
                </a>
              )}
            </div>
          </div>

          <div
            style={{
              flex: 1,
              padding: '10px',
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
              background: '#f8fafc',
            }}
          >
            {messages.map((msg, i) => (
              <div
                key={i}
                style={{
                  alignSelf: msg.sender === 'user' ? 'flex-end' : 'flex-start',
                  background: msg.sender === 'user' ? '#2563eb' : '#e2e8f0',
                  color: msg.sender === 'user' ? '#fff' : '#0f172a',
                  padding: '9px 12px',
                  borderRadius: '10px',
                  maxWidth: '86%',
                  fontSize: '13px',
                  lineHeight: 1.45,
                }}
              >
                {msg.image && (
                  <img
                    src={msg.image}
                    alt="Shared in chat"
                    style={{ width: '100%', maxHeight: '150px', objectFit: 'cover', borderRadius: '8px', marginBottom: '6px', display: 'block' }}
                  />
                )}
                {msg.audioUrl && (
                  <div style={{ marginBottom: '6px' }}>
                    <div
                      style={{
                        fontSize: '11px',
                        fontWeight: 700,
                        opacity: 0.92,
                        marginBottom: '4px',
                        display: 'flex',
                        justifyContent: 'space-between',
                      }}
                    >
                      <span>
                        🎙️ Voice Message{msg.noiseCancelled ? ' • ✨ Noise Cancelled' : ''}
                      </span>
                      {msg.audioDuration ? <span>{formatVoiceTime(msg.audioDuration)}</span> : null}
                    </div>
                    <audio
                      controls
                      src={msg.audioUrl}
                      style={{ width: '100%', maxWidth: '250px', height: '32px', display: 'block' }}
                    />
                  </div>
                )}
                {msg.isVoiceMessage && !msg.audioUrl && (
                  <div style={{ fontSize: '10.5px', opacity: 0.85, fontWeight: 700, marginBottom: '2px' }}>
                    🎙️ Voice
                  </div>
                )}
                <div>{msg.text}</div>
                {msg.sender === 'bot' && (
                  <div style={{ marginTop: '5px', display: 'flex', justifyContent: 'flex-end' }}>
                    <button
                      type="button"
                      onClick={() =>
                        speakingMsgIdx === i ? stopSpeaking() : speakMessage(msg.text, i)
                      }
                      title={speakingMsgIdx === i ? 'Stop voice playback' : 'Play this reply as voice'}
                      style={{
                        background: speakingMsgIdx === i ? '#ef4444' : 'rgba(15,23,42,0.08)',
                        color: speakingMsgIdx === i ? '#fff' : '#334155',
                        border: 'none',
                        borderRadius: '999px',
                        padding: '2px 8px',
                        fontSize: '10.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                      }}
                    >
                      {speakingMsgIdx === i ? botCopy.stopVoice : botCopy.playVoice}
                    </button>
                  </div>
                )}
                {msg.actionReport && !msg.raisedTokenId && (
                  <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <div style={{
                      fontSize: '11px',
                      padding: '5px 8px',
                      borderRadius: '6px',
                      background: 'rgba(255,255,255,0.75)',
                      color: '#065f46',
                      border: '1px solid #a7f3d0',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: '6px',
                    }}>
                      <span>
                        📍{' '}
                        {(msg.actionReport.latitude ?? gpsData.latitude) != null
                          ? `${(msg.actionReport.location?.streetName || gpsData.location?.streetName || 'GPS')} (${Number(msg.actionReport.latitude ?? gpsData.latitude).toFixed(4)}, ${Number(msg.actionReport.longitude ?? gpsData.longitude).toFixed(4)})`
                          : botCopy.gpsNotLocked}
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          const fix = await refreshChatGps();
                          if (fix) {
                            setMessages((prev) =>
                              prev.map((m, idx) =>
                                idx === i && m.actionReport
                                  ? {
                                      ...m,
                                      actionReport: {
                                        ...m.actionReport,
                                        latitude: fix.latitude,
                                        longitude: fix.longitude,
                                        location: fix.location,
                                      },
                                    }
                                  : m
                              )
                            );
                          }
                        }}
                        style={{
                          padding: '2px 6px',
                          borderRadius: '5px',
                          border: '1px solid #10b981',
                          background: '#ecfdf5',
                          color: '#047857',
                          fontWeight: 700,
                          fontSize: '10px',
                          cursor: 'pointer',
                          flexShrink: 0,
                        }}
                      >
                        {botCopy.gpsRefresh}
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRaiseTokenFromChat(msg.actionReport, i)}
                      style={{
                        width: '100%',
                        padding: '7px 10px',
                        borderRadius: '7px',
                        border: 'none',
                        background: '#10b981',
                        color: '#fff',
                        fontWeight: 800,
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      {botCopy.raiseTokenBtn}
                    </button>
                  </div>
                )}
                {msg.raisedTokenId && (
                  <div style={{ marginTop: '6px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <div style={{ fontSize: '11.5px', fontWeight: 800, color: '#065f46' }}>
                      {botCopy.tokenRaised}: {msg.raisedTokenId}
                    </div>
                    {msg.raisedRecord && (
                      <button
                        type="button"
                        onClick={() => sendIssueViaWhatsApp(msg.raisedRecord)}
                        style={{ padding: '5px 8px', borderRadius: '6px', border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: '11.5px', cursor: 'pointer' }}
                      >
                        {botCopy.sendWhatsApp}
                      </button>
                    )}
                  </div>
                )}
              </div>
            ))}
            {isLoading && <div style={{ alignSelf: 'flex-start', color: '#64748b', fontSize: '12px' }}>{botCopy.thinking}</div>}
            <div ref={messagesEndRef} />
          </div>

          {/* Clear Camera, Gallery & Live Voice Action Strip */}
          <div style={{ padding: '6px 8px', background: '#eef2ff', borderTop: '1px solid #c7d2fe', display: 'flex', gap: '5px' }}>
            <button
              type="button"
              onClick={startChatCamera}
              style={{ flex: 1, padding: '6px 5px', borderRadius: '7px', border: '1px solid #10b981', background: '#ecfdf5', color: '#065f46', fontSize: '11.5px', fontWeight: 800, cursor: 'pointer' }}
            >
              {botCopy.cameraBtn}
            </button>
            <button
              type="button"
              onClick={() => document.getElementById('chatGalleryInput')?.click()}
              style={{ flex: 1, padding: '6px 5px', borderRadius: '7px', border: '1px solid #3b82f6', background: '#eff6ff', color: '#1d4ed8', fontSize: '11.5px', fontWeight: 800, cursor: 'pointer' }}
            >
              {botCopy.galleryBtn}
            </button>
            <button
              type="button"
              onClick={toggleLiveVoiceCall}
              title="Start continuous hands-free voice conversation"
              style={{
                flex: 1.15,
                padding: '6px 5px',
                borderRadius: '7px',
                border: voiceChatMode ? '1px solid #dc2626' : '1px solid #7c3aed',
                background: voiceChatMode ? '#fee2e2' : '#f5f3ff',
                color: voiceChatMode ? '#991b1b' : '#5b21b6',
                fontSize: '11.5px',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              {voiceChatMode ? botCopy.endVoiceBtn : botCopy.liveVoiceBtn}
            </button>
          </div>

          <div style={{ padding: '6px 8px', background: '#f1f5f9', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '5px', overflowX: 'auto' }}>
            {botCopy.quickPrompts.map((qp) => (
              <button
                key={qp}
                type="button"
                onClick={() => handleSend(qp)}
                style={{
                  whiteSpace: 'nowrap',
                  padding: '4px 8px',
                  borderRadius: '999px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  color: '#334155',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                {qp}
              </button>
            ))}
          </div>

          {isRecordingVoice ? (
            <div
              style={{
                padding: '8px 10px',
                borderTop: '1px solid #fecaca',
                background: '#fef2f2',
                display: 'flex',
                flexDirection: 'column',
                gap: '6px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#b91c1c', fontWeight: 800, fontSize: '12px' }}>
                  <span>🔴 Recording</span>
                  <span style={{ fontFamily: 'monospace', background: '#fee2e2', padding: '2px 6px', borderRadius: '4px' }}>
                    {formatVoiceTime(recordSeconds)}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button
                    type="button"
                    onClick={() => stopVoiceMessageRecording(true)}
                    style={{
                      background: '#e2e8f0',
                      color: '#334155',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '6px 9px',
                      cursor: 'pointer',
                      fontWeight: 700,
                      fontSize: '12px',
                    }}
                  >
                    ✖ Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => stopVoiceMessageRecording(false)}
                    style={{
                      background: '#16a34a',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      padding: '6px 11px',
                      cursor: 'pointer',
                      fontWeight: 800,
                      fontSize: '12px',
                    }}
                  >
                    ➤ Send Voice
                  </button>
                </div>
              </div>
              {/* Real-Time Noise Cancellation & Voice Clarity Meter */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  background: '#fff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '6px',
                  padding: '4px 8px',
                  fontSize: '11px',
                }}
              >
                <span
                  style={{
                    fontWeight: 800,
                    color: noiseCancellation ? (noiseGateActive ? '#0369a1' : '#047857') : '#64748b',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {noiseCancellation
                    ? noiseGateActive
                      ? '🔇 Filtering Noise'
                      : '✨ Voice Clear'
                    : 'NC Off'}
                </span>
                <div
                  style={{
                    flex: 1,
                    height: '6px',
                    background: '#e2e8f0',
                    borderRadius: '999px',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      width: `${Math.max(4, voiceClarityLevel)}%`,
                      height: '100%',
                      background: noiseGateActive ? '#38bdf8' : '#10b981',
                      transition: 'width 80ms linear',
                    }}
                  />
                </div>
              </div>
              {interimTranscript && (
                <div
                  style={{
                    fontSize: '11.5px',
                    color: '#7f1d1d',
                    background: '#fff',
                    border: '1px solid #fecaca',
                    borderRadius: '6px',
                    padding: '4px 8px',
                  }}
                >
                  🎙️ {interimTranscript}
                </div>
              )}
            </div>
          ) : (
            <div style={{ padding: '8px', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '5px', background: '#fff', alignItems: 'center' }}>
              <button
                type="button"
                onClick={startChatCamera}
                title="Capture Real-Time Camera Photo in Chat"
                style={{ background: '#ecfdf5', color: '#065f46', border: '1px solid #86efac', borderRadius: '6px', padding: '7px 8px', cursor: 'pointer', fontSize: '14px' }}
              >
                📷
              </button>
              <button
                type="button"
                onClick={() => document.getElementById('chatGalleryInput')?.click()}
                title="Share Real Photo from Gallery in Chat"
                style={{ background: '#eff6ff', color: '#1d4ed8', border: '1px solid #93c5fd', borderRadius: '6px', padding: '7px 8px', cursor: 'pointer', fontSize: '14px' }}
              >
                🖼️
              </button>
              <button
                type="button"
                onClick={startVoiceMessageRecording}
                title="Record & Send Voice Message"
                style={{
                  background: '#fef2f2',
                  color: '#b91c1c',
                  border: '1px solid #fca5a5',
                  borderRadius: '6px',
                  padding: '7px 8px',
                  cursor: 'pointer',
                  fontSize: '14px',
                }}
              >
                🎙️
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                placeholder={t('cs2.bot.placeholder')}
                style={{ flex: 1, minWidth: 0, padding: '8px 9px', border: '1px solid #cbd5e1', borderRadius: '6px', outline: 'none', fontSize: '12.5px' }}
              />
              <button
                type="button"
                onClick={() => handleSend()}
                disabled={isLoading}
                style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: '6px', padding: '8px 12px', cursor: 'pointer', fontWeight: 700, fontSize: '12.5px' }}
              >
                {t('cs2.bot.send')}
              </button>
            </div>
          )}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          title="Open CivicBot AI — Daily Chat, Live Camera & Gallery Photo AI"
          style={{
            width: '60px',
            height: '60px',
            borderRadius: '30px',
            background: 'linear-gradient(135deg, #2563eb, #6366f1)',
            color: '#fff',
            border: 'none',
            boxShadow: '0 6px 18px rgba(37,99,235,0.4)',
            cursor: 'pointer',
            fontSize: '24px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          💬
        </button>
      )}
    </div>
  );
};

export default AIChatbot;
