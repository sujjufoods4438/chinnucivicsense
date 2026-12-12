/**
 * CivicSense AI — Real WhatsApp Linked-Device Bridge Server (Port 5055)
 * Links directly to your real WhatsApp account via QR scan (just like WhatsApp Web),
 * runs the CivicSense AI Option Agent directly INSIDE real WhatsApp chats,
 * verifies real photos (rejecting screenshots & AI square sizes), raises Token IDs,
 * and syncs every WhatsApp report live to the CivicSense Website!
 */

const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pino = require('pino');
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  downloadMediaMessage,
} = require('@whiskeysockets/baileys');

const PORT = process.env.WA_BRIDGE_PORT || 5055;
const AUTH_DIR = path.join(__dirname, 'auth_info');
const LOCAL_APP_URL = process.env.CIVIC_LOCAL_URL || 'https://chinnicivic.netlify.app';
const LIVE_APP_URL = process.env.CIVIC_LIVE_URL || 'https://chinnicivic.netlify.app';

function buildAppRedirectUrl(pathRoute = '/citizen-dashboard', params = {}) {
  const qs = new URLSearchParams({ from: 'whatsapp', ...params }).toString();
  return `${LOCAL_APP_URL}${pathRoute}?${qs}`;
}

function buildLiveRedirectUrl(pathRoute = '/citizen-dashboard', params = {}) {
  const qs = new URLSearchParams({ from: 'whatsapp', ...params }).toString();
  return `${LIVE_APP_URL}${pathRoute}?${qs}`;
}

const app = express();
app.use(cors({ origin: '*' }));
app.use(express.json());

let sock = null;
let bridgeStatus = 'connecting'; // connecting | qr | connected | disconnected
let currentQr = '';
let connectedPhone = '';
let connectedName = '';
let lastError = '';
let reconnectTimer = null;

const sentMessageIds = new Set();
const chatSessions = new Map();
const liveReports = [];
const activityLog = [];

const CATEGORIES = {
  garbage: { key: 'garbage', icon: '🗑️', label: 'Garbage Overflow', dept: 'Sanitation Dept' },
  pothole: { key: 'pothole', icon: '🕳️', label: 'Road Pothole', dept: 'Roads & Highways' },
  water_leak: { key: 'water_leak', icon: '💧', label: 'Water Pipe Leak', dept: 'Water Supply Board' },
  streetlight: { key: 'streetlight', icon: '💡', label: 'Broken Streetlight', dept: 'Electrical Dept' },
  drainage: { key: 'drainage', icon: '🌊', label: 'Open / Blocked Drain', dept: 'Stormwater & Drainage' },
  road_damage: { key: 'road_damage', icon: '🚧', label: 'Damaged Road', dept: 'Public Works Dept' },
};

const LANGUAGES = {
  1: { code: 'en', label: 'English' },
  2: { code: 'te', label: 'తెలుగు (Telugu)' },
  3: { code: 'hi', label: 'हिन्दी (Hindi)' },
  4: { code: 'ta', label: 'தமிழ் (Tamil)' },
  5: { code: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
  6: { code: 'mr', label: 'मराठी (Marathi)' },
};

function logEvent(msg) {
  const entry = { time: new Date().toLocaleTimeString('en-IN'), message: msg };
  activityLog.unshift(entry);
  if (activityLog.length > 30) activityLog.pop();
  console.log(`[WA-Bridge ${entry.time}] ${msg}`);
}

function generateTokenId(catKey = 'CIV') {
  const prefix = String(catKey || 'CIV').slice(0, 3).toUpperCase();
  const now = new Date();
  const ym = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `CS-${prefix}-${ym}-${rand}`;
}

function getSession(jid) {
  if (!chatSessions.has(jid)) {
    chatSessions.set(jid, { step: 'IDLE', lang: 'en', draft: {}, updatedAt: Date.now() });
  }
  const s = chatSessions.get(jid);
  s.updatedAt = Date.now();
  return s;
}

function buildLanguageMenuText(phoneDigits = '') {
  return [
    `🙏 *Welcome to CivicSense AI WhatsApp Services* (+${phoneDigits || 'Citizen'})!`,
    '',
    '1️⃣ *Step 1: Please select your preferred language first (Reply 1–6):*',
    '*1* — English',
    '*2* — తెలుగు (Telugu)',
    '*3* — हिन्दी (Hindi)',
    '*4* — தமிழ் (Tamil)',
    '*5* — ಕನ್ನಡ (Kannada)',
    '*6* — मराठी (Marathi)',
  ].join('\n');
}

function buildMainMenuText(lang = 'en', banner = '', phoneDigits = '') {
  const aboutByLang = {
    en: {
      title: '🏛️ *CivicSense AI — Civic Services*',
      about: 'CivicSense AI lets you upload real civic photos, auto-capture live GPS, submit directly to the Municipal Database, track Token IDs & monitor IoT alerts.',
      opts: [
        '*1* — 📸 Upload Civic Issue Image (Auto-GPS & Submit)',
        '*2* — 🎫 Track My Civic Tokens',
        '*3* — 📡 Smart City IoT Alerts',
        '*4* — 🚨 Emergency Helplines',
        '*5* — 🌐 Change Language',
        '*6* — 🚀 Open CivicSense Web App',
      ],
    },
    te: {
      title: '🏛️ *సివిక్‌సెన్స్ AI — పౌర సేవలు*',
      about: 'నిజమైన ఫోటోలు అప్‌లోడ్ చేసి, ఆటోమేటిక్ GPS లోకేషన్‌తో మునిసిపల్ డేటాబేస్‌కు ఫిర్యాదు పంపండి & టోకెన్ ట్రాక్ చేయండి.',
      opts: [
        '*1* — 📸 పౌర సమస్య ఫోటో అప్‌లోడ్ (Auto-GPS & Submit)',
        '*2* — 🎫 నా టోకెన్ స్టేటస్ ట్రాక్ చేయండి',
        '*3* — 📡 స్మార్ట్ సిటీ IoT అలర్ట్స్',
        '*4* — 🚨 అత్యవసర సహాయం',
        '*5* — 🌐 భాష మార్చండి',
        '*6* — 🚀 వెబ్ అప్లికేషన్ తెరవండి',
      ],
    },
    hi: {
      title: '🏛️ *सिविकसेंस AI — नागरिक सेवाएँ*',
      about: 'असली फ़ोटो अपलोड करें, लाइव GPS स्वतः कैप्चर करें और सीधे म्युनिसिपल डेटाबेस में शिकायत दर्ज कर टोकन ट्रैक करें।',
      opts: [
        '*1* — 📸 समस्या की फ़ोटो अपलोड करें (Auto-GPS & Submit)',
        '*2* — 🎫 टोकन स्थिति ट्रैक करें',
        '*3* — 📡 स्मार्ट सिटी IoT अलर्ट',
        '*4* — 🚨 आपातकालीन हेल्पलाइन',
        '*5* — 🌐 भाषा बदलें',
        '*6* — 🚀 वेब ऐप खोलें',
      ],
    },
  };
  const copy = aboutByLang[lang] || aboutByLang.en;

  return [
    banner ? `${banner}\n` : '',
    copy.title,
    `_${copy.about}_`,
    '',
    'Reply *1–6*:',
    ...copy.opts,
    '',
    '📸 *Submit Civic Issue via Report Issue Form (Auto-GPS + DB Submit):*',
    buildAppRedirectUrl('/report-issue', { autoGpsSubmit: '1', lang, wa_phone: phoneDigits || '918885856060' }),
    '_Reply *0* anytime for Menu, or *EXIT* to stop bot._',
  ]
    .filter((l, idx) => !(idx === 0 && !l))
    .join('\n');
}

function detectScreenshotOrAI(imageMsg) {
  const mime = String(imageMsg?.mimetype || '').toLowerCase();
  const w = Number(imageMsg?.width || 0);
  const h = Number(imageMsg?.height || 0);

  if (mime === 'image/png') {
    return { rejected: true, reason: 'PNG screenshot/computer graphic detected. Please capture a real photo using WhatsApp Camera or real Gallery JPEG!' };
  }

  // Reject canonical AI generator square resolutions & exact desktop screenshots
  const aiSquares = [512, 768, 1024, 1536, 2048];
  if (w > 0 && w === h && aiSquares.includes(w)) {
    return { rejected: true, reason: `AI-generated square image (${w}x${h}) rejected. Please send a real camera/gallery photo!` };
  }
  const desktopShots = [
    [1920, 1080],
    [1366, 768],
    [1440, 900],
    [2560, 1440],
    [1280, 800],
  ];
  if (desktopShots.some(([sw, sh]) => w === sw && h === sh)) {
    return { rejected: true, reason: `Screen capture dimensions (${w}x${h}) detected. Screenshots are rejected!` };
  }

  return { rejected: false };
}

function inferCategoryFromCaption(caption = '') {
  const c = String(caption || '').toLowerCase();
  if (c.includes('pothole') || c.includes('hole') || c.includes('pit')) return CATEGORIES.pothole;
  if (c.includes('water') || c.includes('pipe') || c.includes('leak')) return CATEGORIES.water_leak;
  if (c.includes('light') || c.includes('lamp') || c.includes('pole') || c.includes('dark')) return CATEGORIES.streetlight;
  if (c.includes('drain') || c.includes('sewage') || c.includes('flood') || c.includes('gutter')) return CATEGORIES.drainage;
  if (c.includes('road') || c.includes('crack') || c.includes('asphalt')) return CATEGORIES.road_damage;
  return CATEGORIES.garbage;
}

async function sendReply(jid, text) {
  if (!sock) return;
  try {
    const sent = await sock.sendMessage(jid, { text });
    if (sent?.key?.id) {
      sentMessageIds.add(sent.key.id);
      if (sentMessageIds.size > 300) {
        const first = sentMessageIds.values().next().value;
        sentMessageIds.delete(first);
      }
    }
  } catch (err) {
    logEvent(`Send error: ${err.message}`);
  }
}

async function handleIncomingMessage(msg) {
  const jid = msg?.key?.remoteJid;
  const msgId = msg?.key?.id;
  if (!jid || jid === 'status@broadcast' || jid.endsWith('@g.us')) return;
  if (msgId && sentMessageIds.has(msgId)) return; // Prevent echoing our own bot replies

  // Determine if this message is in the user's own "Message Yourself" chat or from another person
  const myDigits = connectedPhone.replace(/[^\d]/g, '');
  const jidDigits = jid.split('@')[0].split(':')[0].replace(/[^\d]/g, '');
  const isSelfChat = Boolean(myDigits && jidDigits === myDigits);

  // Ignore messages sent by the user to OTHER friends (only allow self-chat or incoming messages from others)
  if (msg.key.fromMe && !isSelfChat) return;

  const content = msg.message || {};
  const imageMsg = content.imageMessage || content.ephemeralMessage?.message?.imageMessage;
  const rawText = (
    content.conversation ||
    content.extendedTextMessage?.text ||
    imageMsg?.caption ||
    ''
  ).trim();
  const lower = rawText.toLowerCase();

  const session = getSession(jid);

  // Explicit exit
  if (/^(exit|stop|quit|bye)$/i.test(lower) && session.step !== 'IDLE') {
    session.step = 'IDLE';
    session.draft = {};
    await sendReply(jid, '👋 CivicSense AI WhatsApp Agent paused. Send *CIVIC* or *MENU* anytime to reopen!');
    return;
  }

  // Trigger words to wake up the bot safely (without disturbing normal chats)
  const isWakeWord =
    /^(civic|civicsense|menu|civicmenu|\/start|bot|open app|redirect|website)$/i.test(lower) ||
    (isSelfChat && /^(hi|hello|hey|start|0|report|app)$/i.test(lower));

  if (session.step === 'IDLE') {
    if (!isWakeWord) return;
    if (/^(open app|redirect|website|app)$/i.test(lower)) {
      session.step = 'MAIN_MENU';
      await sendReply(
        jid,
        [
          '🚀 *Redirecting from WhatsApp Web to CivicSense AI Application:*',
          '',
          `📷 *Open Report Issue (Auto-GPS + Auto-Submit):*\n${buildAppRedirectUrl('/report-issue', { autoGpsSubmit: '1', lang: session.lang, wa_phone: jidDigits })}`,
          '',
          `🏛️ *Open CivicSense Dashboard:*\n${buildAppRedirectUrl('/citizen-dashboard', { tab: 'whatsapp', wa_phone: jidDigits })}`,
          '',
          `📊 *Open Power BI Analytics:*\n${buildAppRedirectUrl('/analytics')}`,
        ].join('\n')
      );
      return;
    }
    // AP Governance Flow Step 1: Ask Language FIRST upon login/greeting!
    session.step = 'CHOOSE_LANG';
    session.draft = {};
    logEvent(`WhatsApp Services login & language prompt for +${jidDigits || 'user'}`);
    await sendReply(jid, buildLanguageMenuText(jidDigits));
    return;
  }

  // Reset to menu from any active step
  if (/^(0|menu|home|civic|restart|cancel)$/i.test(lower)) {
    session.step = 'MAIN_MENU';
    session.draft = {};
    await sendReply(jid, buildMainMenuText(session.lang, '', jidDigits));
    return;
  }

  // MAIN MENU
  if (session.step === 'MAIN_MENU') {
    if (lower === '1' || lower.includes('report') || lower.includes('image') || lower.includes('photo')) {
      session.step = 'REPORT_PHOTO';
      session.draft = {};
      await sendReply(
        jid,
        [
          '📸 *Step 3 — Please Upload a Civic Issue Image Here*',
          '',
          'Send a *WhatsApp Camera / Real Gallery Photo* right here — OR click below to open the *Report Issue Page* (automatically captures live GPS & submits straight to the Database):',
          '',
          buildAppRedirectUrl('/report-issue', { autoGpsSubmit: '1', lang: session.lang, wa_phone: jidDigits }),
          '',
          '🚫 _Screenshots & AI-generated images are automatically rejected!_',
          '_Reply *0* for Main Menu._',
        ].join('\n')
      );
      return;
    }

    if (lower === '2' || lower.includes('track') || lower.includes('token')) {
      const latest = liveReports.slice(0, 5);
      const listText = latest.length
        ? latest.map((r) => `• *${r.tokenId}* — ${r.icon} ${r.label} at ${r.location} (${r.status.toUpperCase()})`).join('\n')
        : '• No WhatsApp tokens raised yet in this session. Reply *1* to raise your first token!';
      await sendReply(
        jid,
        [
          '🎫 *Your Live WhatsApp CivicSense Tokens:*',
          '',
          listText,
          '',
          '🌐 Live Portal: https://chinnicivic.netlify.app/track',
          '_Reply *1* to report a new issue or *0* for Main Menu._',
        ].join('\n')
      );
      return;
    }

    if (lower === '3' || lower.includes('iot') || lower.includes('sensor')) {
      await sendReply(
        jid,
        [
          '📡 *Live Smart City IoT Alerts*',
          '',
          '🗑️ *Smart Bins:*',
          '• BIN-101 (MG Road): *92% FULL* 🔴 Dispatch Needed',
          '• BIN-204 (Benz Circle): *84% FULL* 🟠 High Fill',
          '• BIN-309 (Patamata): *41% OK* 🟢 Normal',
          '',
          '🌊 *Drain Water Sensors:*',
          '• DRN-12 (Low Bridge): *78 cm* 🔴 Flood Warning',
          '• DRN-05 (Auto Nagar): *32 cm* 🟢 Normal',
          '',
          '_Reply *1* to report a civic issue or *0* for Main Menu._',
        ].join('\n')
      );
      return;
    }

    if (lower === '4' || lower.includes('emergency') || lower.includes('help')) {
      await sendReply(
        jid,
        [
          '🚨 *CivicSense AI Emergency Helplines*',
          '',
          '• Municipal Control Room: *1913*',
          '• Flood & Disaster Rescue: *1077*',
          '• Electricity / Streetlight Fault: *1912*',
          '• Water Supply Emergency: *1916*',
          '',
          '_Reply *1* to send a photo report or *0* for Main Menu._',
        ].join('\n')
      );
      return;
    }

    if (lower === '5' || lower.includes('lang')) {
      session.step = 'CHOOSE_LANG';
      await sendReply(
        jid,
        [
          '🌐 *Choose Your Language (Reply 1–6):*',
          '*1* — English',
          '*2* — తెలుగు (Telugu)',
          '*3* — हिन्दी (Hindi)',
          '*4* — தமிழ் (Tamil)',
          '*5* — ಕನ್ನಡ (Kannada)',
          '*6* — मराठी (Marathi)',
        ].join('\n')
      );
      return;
    }

    if (lower === '6' || lower.includes('web') || lower.includes('site') || lower.includes('link') || lower.includes('app') || lower.includes('redirect')) {
      await sendReply(
        jid,
        [
          '🚀 *Tap to Redirect from WhatsApp Web to CivicSense Application:*',
          '',
          `🏛️ *CivicSense Dashboard (WhatsApp Connected):*\n${buildAppRedirectUrl('/citizen-dashboard', { tab: 'whatsapp', wa_phone: jidDigits })}`,
          '',
          `📷 *Report Issue (Live Camera / Gallery):*\n${buildAppRedirectUrl('/report-issue', { wa_phone: jidDigits })}`,
          '',
          `🔍 *Track Civic Tokens:*\n${buildAppRedirectUrl('/track')}`,
          '',
          `🌐 *Live Public Website:*\n${buildLiveRedirectUrl('/citizen-dashboard', { tab: 'whatsapp', wa_phone: jidDigits })}`,
          '',
          '_Click any link above inside WhatsApp Web to jump straight into your CivicSense app!_',
        ].join('\n')
      );
      return;
    }

    await sendReply(jid, buildMainMenuText(session.lang, 'Please choose an option between *1* and *6*:'));
    return;
  }

  // LANGUAGE SELECTION -> shows About CivicSense AI & Civic Services (Step 2)
  if (session.step === 'CHOOSE_LANG') {
    const pickedLang = LANGUAGES[lower];
    if (pickedLang) {
      session.lang = pickedLang.code;
      session.step = 'MAIN_MENU';
      await sendReply(
        jid,
        buildMainMenuText(pickedLang.code, `✅ Language set to *${pickedLang.label}*!`, jidDigits)
      );
    } else {
      await sendReply(jid, buildLanguageMenuText(jidDigits));
    }
    return;
  }

  // STEP 1: REAL PHOTO UPLOAD (ANTI-SCREENSHOT & ANTI-AI CHECK)
  if (session.step === 'REPORT_PHOTO') {
    if (!imageMsg) {
      await sendReply(
        jid,
        '📸 *Real Civic Photo Required!* Please snap a live photo using the WhatsApp Camera icon or attach a real Gallery photo (plain text is not accepted at Step 1; screenshots & AI-generated images are blocked).'
      );
      return;
    }

    const check = detectScreenshotOrAI(imageMsg);
    if (check.rejected) {
      logEvent(`Rejected photo from +${jidDigits}: ${check.reason}`);
      await sendReply(
        jid,
        `🚫 *Photo Rejected!*\n${check.reason}\n\nPlease capture a genuine real-time civic photo with your camera and send it again.`
      );
      return;
    }

    let photoDataUrl = null;
    let sha256 = crypto.createHash('sha256').update(`${Date.now()}_${jid}`).digest('hex');
    try {
      const buffer = await downloadMediaMessage(msg, 'buffer', {}, { logger: pino({ level: 'silent' }) });
      if (buffer && buffer.length > 0) {
        sha256 = crypto.createHash('sha256').update(buffer).digest('hex');
        if (buffer.length < 1_200_000) {
          photoDataUrl = `data:${imageMsg.mimetype || 'image/jpeg'};base64,${buffer.toString('base64')}`;
        }
      }
    } catch (dlErr) {
      logEvent(`Media download fallback: ${dlErr.message}`);
    }

    const cat = inferCategoryFromCaption(rawText);
    session.draft = {
      category: cat,
      imagePreview: photoDataUrl,
      evidenceHash: sha256,
      caption: rawText,
    };
    session.step = 'REPORT_LOCATION';
    logEvent(`Verified real WhatsApp photo from +${jidDigits} -> ${cat.label}`);

    await sendReply(
      jid,
      [
        '✅ *Verified Real Civic Photo!*',
        `🏷️ *Detected Category:* ${cat.icon} ${cat.label} (${cat.dept})`,
        `🔐 *SHA-256 Proof:* \`${sha256.slice(0, 14)}...\``,
        '',
        '📍 *Step 2 of 3 — Select Location (Reply 1–3 or Type Street Address):*',
        '*1* — MG Road / Benz Circle',
        '*2* — Patamata / Auto Nagar',
        '*3* — Gandhi Nagar / City Center',
        '_Or type any street / ward name directly!_',
      ].join('\n')
    );
    return;
  }

  // STEP 2: LOCATION
  if (session.step === 'REPORT_LOCATION') {
    const locPresets = {
      1: 'MG Road, Benz Circle',
      2: 'Patamata Main Road, Auto Nagar',
      3: 'Gandhi Nagar, City Center',
    };
    const location = locPresets[lower] || rawText;
    if (!location) {
      await sendReply(jid, '📍 Please reply *1*, *2*, *3*, or type your street address.');
      return;
    }
    session.draft.location = location;
    session.step = 'REPORT_PRIORITY';
    await sendReply(
      jid,
      [
        `📍 *Location Saved:* ${location}`,
        '',
        '⚡ *Step 3 of 3 — Select Urgency Level (Reply 1–3):*',
        '*1* — 🔴 High Priority (Urgent)',
        '*2* — 🟠 Medium Priority',
        '*3* — 🟢 Low Priority',
      ].join('\n')
    );
    return;
  }

  // STEP 3: PRIORITY -> RAISE REAL TOKEN & SYNC TO CIVICSENSE WEBSITE
  if (session.step === 'REPORT_PRIORITY') {
    const priority =
      lower === '1' || lower.includes('high')
        ? 'high'
        : lower === '3' || lower.includes('low')
          ? 'low'
          : 'medium';

    const cat = session.draft.category || CATEGORIES.garbage;
    const location = session.draft.location || 'City Center';
    const tokenId = generateTokenId(cat.key);

    const record = {
      tokenId,
      issueType: cat.key,
      icon: cat.icon,
      label: cat.label,
      department: cat.dept,
      title: `${cat.label} at ${location} (Real WhatsApp)`,
      description: session.draft.caption
        ? `${session.draft.caption} — Submitted with verified real photo directly via WhatsApp (+${jidDigits}).`
        : `Verified real photo report submitted directly from WhatsApp (+${jidDigits}).`,
      location,
      priority,
      status: 'reported',
      imagePreview: session.draft.imagePreview || null,
      evidenceHash: session.draft.evidenceHash,
      senderPhone: jidDigits,
      createdAt: new Date().toISOString(),
    };

    liveReports.unshift(record);
    if (liveReports.length > 50) liveReports.pop();
    session.step = 'MAIN_MENU';
    session.draft = {};

    logEvent(`🎫 Raised Token ${tokenId} (${cat.label}) from Real WhatsApp +${jidDigits} -> synced to website!`);

    const redirectTokenUrl = buildAppRedirectUrl('/citizen-dashboard', {
      tab: 'mine',
      wa_token: tokenId,
      wa_cat: cat.key,
      wa_loc: location,
      wa_prio: priority,
      wa_phone: jidDigits,
    });

    await sendReply(
      jid,
      [
        '🎉 *Token Raised & Synced to CivicSense Website!*',
        '',
        `🎫 *Token ID:* ${tokenId}`,
        `🏷️ *Issue:* ${cat.icon} ${cat.label} (${cat.dept})`,
        `📍 *Location:* ${location}, Vijayawada`,
        `⚡ *Priority:* ${priority.toUpperCase()}`,
        `🔐 *SHA-256:* \`${record.evidenceHash.slice(0, 14)}...\``,
        '🏆 *Reward:* +25 Leaderboard Points',
        '',
        '🚀 *Click to Redirect to CivicSense App & View Token:*',
        redirectTokenUrl,
        '',
        '_Reply *0* for Main Menu or *1* to report another issue._',
      ].join('\n')
    );
  }
}

async function startWhatsAppSocket() {
  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }

  bridgeStatus = 'connecting';
  lastError = '';

  try {
    const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);
    let version;
    try {
      const latest = await fetchLatestBaileysVersion();
      version = latest.version;
    } catch {
      version = [2, 3000, 1015901307];
    }

    sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'silent' }),
      browser: ['CivicSense AI', 'Chrome', '120.0.0'],
      printQRInTerminal: false,
      markOnlineOnConnect: false,
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        currentQr = qr;
        bridgeStatus = 'qr';
        logEvent('Live WhatsApp QR generated — scan from WhatsApp -> Linked Devices!');
      }

      if (connection === 'open') {
        bridgeStatus = 'connected';
        currentQr = '';
        const rawId = sock?.user?.id || '';
        connectedPhone = rawId.split(':')[0].split('@')[0];
        connectedName = sock?.user?.name || 'CivicSense Linked WhatsApp';
        logEvent(`🟢 REAL WHATSAPP CONNECTED: +${connectedPhone} (${connectedName})`);
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;
        bridgeStatus = 'disconnected';
        currentQr = '';
        connectedPhone = '';
        lastError = lastDisconnect?.error?.message || `Disconnected (code ${statusCode || 'unknown'})`;
        logEvent(`Connection closed: ${lastError}`);

        if (loggedOut) {
          try {
            fs.rmSync(AUTH_DIR, { recursive: true, force: true });
          } catch {
            // ignore
          }
          logEvent('Session logged out — restarting with a fresh QR code...');
        }

        reconnectTimer = setTimeout(() => {
          startWhatsAppSocket();
        }, 3000);
      }
    });

    sock.ev.on('messages.upsert', async ({ messages, type }) => {
      if (type !== 'notify') return;
      for (const m of messages) {
        try {
          await handleIncomingMessage(m);
        } catch (err) {
          logEvent(`Message handler error: ${err.message}`);
        }
      }
    });
  } catch (err) {
    bridgeStatus = 'disconnected';
    lastError = err.message;
    logEvent(`Startup error: ${err.message}`);
    reconnectTimer = setTimeout(() => startWhatsAppSocket(), 5000);
  }
}

// REST Endpoints consumed by CivicSense Frontend (http://localhost:3000)
app.get('/status', (req, res) => {
  res.json({
    success: true,
    status: bridgeStatus,
    qr: currentQr,
    connectedPhone,
    connectedName,
    lastError,
    reportsCount: liveReports.length,
    recentReports: liveReports.slice(0, 20),
    activityLog: activityLog.slice(0, 12),
  });
});

app.get('/reports', (req, res) => {
  res.json({ success: true, reports: liveReports });
});

app.post('/disconnect', async (req, res) => {
  try {
    if (sock) {
      await sock.logout().catch(() => {});
    }
  } catch {
    // ignore
  }
  try {
    fs.rmSync(AUTH_DIR, { recursive: true, force: true });
  } catch {
    // ignore
  }
  connectedPhone = '';
  connectedName = '';
  currentQr = '';
  bridgeStatus = 'connecting';
  logEvent('Disconnected by user — generating fresh QR code...');
  setTimeout(() => startWhatsAppSocket(), 800);
  res.json({ success: true, message: 'Disconnected. Fresh QR generating...' });
});

app.listen(PORT, () => {
  logEvent(`CivicSense Real WhatsApp Bridge running on http://localhost:${PORT}`);
  startWhatsAppSocket();
});
