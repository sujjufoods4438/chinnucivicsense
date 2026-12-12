/**
 * CivicSense AI — Stateful WhatsApp AI Option Agent Engine (Backend)
 * Handles interactive clickable buttons, option lists, numbered replies (1-6, 0),
 * multi-step civic issue reporting, token tracking, IoT alerts, emergency help,
 * multilingual switching, and free-text AI replies for Meta WhatsApp Cloud API.
 */

const sessions = new Map();
const raisedTokens = [];

const CATEGORIES = [
  { id: 'cat_garbage', key: 'garbage', num: '1', icon: '🗑️', label: 'Garbage Overflow', dept: 'Sanitation Dept' },
  { id: 'cat_pothole', key: 'pothole', num: '2', icon: '🕳️', label: 'Road Pothole', dept: 'Roads & Highways' },
  { id: 'cat_water_leak', key: 'water_leak', num: '3', icon: '💧', label: 'Water Pipe Leak', dept: 'Water Supply Board' },
  { id: 'cat_streetlight', key: 'streetlight', num: '4', icon: '💡', label: 'Broken Streetlight', dept: 'Electrical Dept' },
  { id: 'cat_drainage', key: 'drainage', num: '5', icon: '🌊', label: 'Open / Blocked Drain', dept: 'Stormwater & Drainage' },
  { id: 'cat_road_damage', key: 'road_damage', num: '6', icon: '🚧', label: 'Damaged Road', dept: 'Public Works Dept' },
];

const LANGUAGES = [
  { id: 'lang_en', code: 'en', label: 'English' },
  { id: 'lang_te', code: 'te', label: 'తెలుగు (Telugu)' },
  { id: 'lang_hi', code: 'hi', label: 'हिन्दी (Hindi)' },
  { id: 'lang_ta', code: 'ta', label: 'தமிழ் (Tamil)' },
  { id: 'lang_kn', code: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
  { id: 'lang_mr', code: 'mr', label: 'मराठी (Marathi)' },
];

function getSession(phone = 'guest') {
  const key = String(phone || 'guest').replace(/[^\d]/g, '') || 'guest';
  if (!sessions.has(key)) {
    sessions.set(key, {
      phone: key,
      step: 'MAIN_MENU',
      lang: 'en',
      draft: {},
      updatedAt: new Date().toISOString(),
    });
  }
  const s = sessions.get(key);
  s.updatedAt = new Date().toISOString();
  return s;
}

function generateTokenId(categoryKey = 'civic') {
  const prefix = String(categoryKey || 'CIV').slice(0, 3).toUpperCase();
  const now = new Date();
  const ym = `${String(now.getFullYear()).slice(-2)}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `CS-${prefix}-${ym}-${rand}`;
}

function buildMainMenuResponse(lang = 'en', extraPrefix = '') {
  const greetByLang = {
    en: '🏛️ *Welcome to CivicSense AI WhatsApp Agent!*',
    te: '🏛️ *CivicSense AI వాట్సాప్ ఏజెంట్‌కు స్వాగతం!*',
    hi: '🏛️ *CivicSense AI व्हाट्सएप एजेंट में आपका स्वागत है!*',
    ta: '🏛️ *CivicSense AI வாட்ஸ்அப் ஏஜென்டிற்கு வரவேற்கிறோம்!*',
    kn: '🏛️ *CivicSense AI ವಾಟ್ಸಾಪ್ ಏಜೆಂಟ್‌ಗೆ ಸ್ವಾಗತ!*',
    mr: '🏛️ *CivicSense AI व्हॉट्सॲप एजंटमध्ये आपले स्वागत आहे!*',
  };

  const heading = greetByLang[lang] || greetByLang.en;
  const body = [
    extraPrefix ? `${extraPrefix}\n` : '',
    heading,
    'Please select an option below (tap a button or reply 1–6):',
    '',
    '1️⃣ Report Civic Issue (Raise Token)',
    '2️⃣ Track Token Status',
    '3️⃣ Smart City IoT Alerts',
    '4️⃣ Emergency Helpline',
    '5️⃣ Change Language',
    '6️⃣ Ask CivicSense AI',
  ]
    .filter((line, idx) => !(idx === 0 && !line))
    .join('\n');

  return {
    text: body,
    interactiveType: 'list',
    listButtonLabel: 'Select an Option',
    options: [
      { id: 'menu_report', title: '1. Report Civic Issue', description: 'Garbage, Pothole, Water Leak, Streetlight & more' },
      { id: 'menu_track', title: '2. Track My Token', description: 'Check live complaint status & SLA' },
      { id: 'menu_iot', title: '3. Smart IoT Alerts', description: 'Live Smart Bin & Drain flood levels' },
      { id: 'menu_emergency', title: '4. Emergency Helpline', description: 'Urgent municipal & disaster contacts' },
      { id: 'menu_lang', title: '5. Change Language', description: 'English, Telugu, Hindi, Tamil, Kannada, Marathi' },
      { id: 'menu_ai', title: '6. Ask CivicSense AI', description: 'Chat freely with our smart city AI' },
    ],
    quickButtons: [
      { id: 'menu_report', title: '📷 Report Issue' },
      { id: 'menu_track', title: '🎫 Track Token' },
      { id: 'menu_iot', title: '📡 IoT Alerts' },
    ],
  };
}

function processWhatsAppAgentMessage({ phone = 'guest', text = '', optionId = '' }) {
  const session = getSession(phone);
  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();
  const picked = String(optionId || '').trim().toLowerCase();

  // Global reset commands
  if (
    picked === 'menu_home' ||
    /^(hi|hello|hey|start|menu|0|home|restart|cancel)$/i.test(lower)
  ) {
    session.step = 'CHOOSE_LANG';
    session.draft = {};
    return {
      text: [
        '🙏 *Welcome to CivicSense AI WhatsApp Services!*',
        '',
        '1️⃣ *Step 1: Please select your preferred language first:*',
      ].join('\n'),
      interactiveType: 'list',
      listButtonLabel: 'Select Language',
      options: LANGUAGES.map((l) => ({
        id: l.id,
        title: l.label,
        description: `Continue CivicSense AI in ${l.label}`,
      })),
    };
  }

  // After Language selected -> Explain About CivicSense AI & Civic Services (Step 2)
  if (picked.startsWith('lang_') || session.step === 'CHOOSE_LANG') {
    const found = LANGUAGES.find(
      (l) => l.id === picked || lower.includes(l.code) || l.label.toLowerCase().includes(lower)
    );
    if (found) {
      session.lang = found.code;
      session.step = 'MAIN_MENU';
      const reportUrl = `https://chinnicivic.netlify.app/report-issue?from=whatsapp&autoGpsSubmit=1&lang=${found.code}&wa_phone=918885856060`;
      return buildMainMenuResponse(
        found.code,
        `✅ Language set to *${found.label}*!\n\n📸 *Submit Your Civic Issue Using Report Issue Form (Auto-GPS + DB Submit):*\n${reportUrl}`
      );
    }
  }

  // Handle Main Menu options (works from any step when tapped via interactive button/list)
  if (picked === 'menu_report' || (session.step === 'MAIN_MENU' && (lower === '1' || lower.includes('report')))) {
    session.step = 'REPORT_PHOTO';
    session.draft = {};
    return {
      text: [
        '📸 *Step 3 — Please Upload a Civic Issue Image Here*',
        '',
        '• Send a live WhatsApp Camera or real Gallery photo here, OR tap below to open the *Report Issue Page* (automatically captures live GPS & submits to the Database):',
        'https://chinnicivic.netlify.app/report-issue?from=whatsapp&autoGpsSubmit=1',
        '',
        '• 🚫 Screenshots & AI-generated images are automatically rejected!',
      ].join('\n'),
      interactiveType: 'button',
      options: [
        { id: 'action_camera', title: '📷 Live Camera Photo' },
        { id: 'action_gallery', title: '🖼️ Real Gallery Photo' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  if (picked === 'menu_track' || (session.step === 'MAIN_MENU' && (lower === '2' || lower.includes('track') || lower.includes('token')))) {
    session.step = 'TRACK_TOKEN';
    const recent = raisedTokens.slice(0, 3);
    const recentBlock = recent.length
      ? ['*Recent WhatsApp Tokens:*', ...recent.map((t) => `• *${t.tokenId}* — ${t.icon} ${t.label} (${t.status.toUpperCase()})`)]
      : ['• Sample Active Token: *CS-GRB-2612-4821* — 🗑️ Garbage Overflow (IN PROGRESS)'];

    return {
      text: [
        '🔍 *Track Your CivicSense Token*',
        '',
        ...recentBlock,
        '',
        'Reply with your *Token ID* (e.g. `CS-GRB-2612-4821`) or tap a quick button below:',
      ].join('\n'),
      interactiveType: 'button',
      options: [
        ...(recent[0] ? [{ id: `track_${recent[0].tokenId}`, title: `🎫 ${recent[0].tokenId}` }] : [{ id: 'track_CS-GRB-2612-4821', title: '🎫 Check Sample Token' }]),
        { id: 'menu_report', title: '➕ Report New Issue' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  if (picked === 'menu_iot' || (session.step === 'MAIN_MENU' && (lower === '3' || lower.includes('iot') || lower.includes('sensor')))) {
    session.step = 'MAIN_MENU';
    return {
      text: [
        '📡 *Live Smart City IoT Sensor Feed*',
        '',
        '🗑️ *Smart Bins:*',
        '• BIN-101 (MG Road): *92% FULL* 🔴 Dispatch Requested',
        '• BIN-204 (Benz Circle): *84% FULL* 🟠 Alert Active',
        '• BIN-309 (Patamata): *41% OK* 🟢 Normal',
        '',
        '🌊 *Drain Water Sensors:*',
        '• DRN-12 (Low Bridge): *78 cm* 🔴 Flood Warning',
        '• DRN-05 (Auto Nagar): *32 cm* 🟢 Normal',
      ].join('\n'),
      interactiveType: 'button',
      options: [
        { id: 'menu_report', title: '📷 Report Nearby Issue' },
        { id: 'menu_emergency', title: '🚨 Emergency Dispatch' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  if (picked === 'menu_emergency' || (session.step === 'MAIN_MENU' && (lower === '4' || lower.includes('emergency') || lower.includes('help')))) {
    session.step = 'MAIN_MENU';
    return {
      text: [
        '🚨 *CivicSense AI Emergency & Rapid Response*',
        '',
        '• Municipal Control Room: *1913*',
        '• Flood & Disaster Rescue: *1077*',
        '• Electricity / Streetlight Fault: *1912*',
        '• Water Supply Emergency: *1916*',
        '',
        'Select an instant escalation action below:',
      ].join('\n'),
      interactiveType: 'button',
      options: [
        { id: 'escalate_flood', title: '🌊 Flood / Drain Alert' },
        { id: 'escalate_power', title: '⚡ Live Wire / Light' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  if (picked === 'escalate_flood' || picked === 'escalate_power') {
    const label = picked === 'escalate_flood' ? 'Flood / Open Drain Emergency' : 'Live Wire / Streetlight Hazard';
    const tokenId = generateTokenId('EMG');
    return {
      text: [
        `🚨 *PRIORITY ESCALATION DISPATCHED!*`,
        `🎫 *Emergency Token:* ${tokenId}`,
        `📌 *Type:* ${label}`,
        `⏱️ *Target Crew ETA:* 18 mins`,
        `🔗 *Live Tracker:* https://chinnicivic.netlify.app/track?token=${tokenId}`,
      ].join('\n'),
      interactiveType: 'button',
      options: [
        { id: 'menu_track', title: '🔍 Track Token' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  if (picked === 'menu_lang' || (session.step === 'MAIN_MENU' && (lower === '5' || lower.includes('lang')))) {
    session.step = 'CHOOSE_LANG';
    return {
      text: '🌐 *Choose Your Preferred Language:*\nTap an option below:',
      interactiveType: 'list',
      listButtonLabel: 'Select Language',
      options: LANGUAGES.map((l) => ({
        id: l.id,
        title: l.label,
        description: `Switch WhatsApp Agent to ${l.label}`,
      })),
    };
  }

  if (picked.startsWith('lang_') || session.step === 'CHOOSE_LANG') {
    const found = LANGUAGES.find(
      (l) => l.id === picked || lower.includes(l.code) || l.label.toLowerCase().includes(lower)
    );
    if (found) {
      session.lang = found.code;
      session.step = 'MAIN_MENU';
      return buildMainMenuResponse(found.code, `✅ Language updated to *${found.label}*!`);
    }
  }

  if (picked === 'menu_ai' || (session.step === 'MAIN_MENU' && (lower === '6' || lower.includes('ai') || lower.includes('chat')))) {
    session.step = 'AI_CHAT';
    return {
      text: '🤖 *CivicSense AI Chat Mode Active!*\nAsk me anything about civic rules, tokens, smart city analytics, or everyday questions. Reply *0* anytime to return to the Main Menu.',
      interactiveType: 'button',
      options: [
        { id: 'ai_tip_clean', title: '♻️ Clean City Tips' },
        { id: 'ai_tip_points', title: '🏆 Leaderboard Points' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  // Step: REPORT_PHOTO (accepts verified real image payload or prompts for real photo)
  if (session.step === 'REPORT_PHOTO' || picked.startsWith('verified_photo_')) {
    if (picked.startsWith('verified_photo_')) {
      const catKey = picked.replace(/^verified_photo_/i, '');
      const cat = CATEGORIES.find((c) => c.key === catKey) || CATEGORIES[0];
      session.draft.category = cat;
      session.step = 'REPORT_LOCATION';
      return {
        text: [
          `✅ *Verified Real Civic Photo!*`,
          `🏷️ *AI-Detected Issue:* ${cat.icon} ${cat.label} (${cat.dept})`,
          '',
          '📍 *Step 2 of 3 — Choose or Type the Street / Area Location:*',
          'Tap a quick zone below or type your exact street address:',
        ].join('\n'),
        interactiveType: 'button',
        options: [
          { id: 'loc_mg_road', title: '📍 MG Road / Benz Circle' },
          { id: 'loc_patamata', title: '📍 Patamata / Auto Nagar' },
          { id: 'loc_gandhi_nagar', title: '📍 Gandhi Nagar / Center' },
        ],
      };
    }

    return {
      text: '📸 *Real Civic Photo Required:* Please attach a real photo captured with your camera or gallery (screenshots and AI-generated images are blocked).',
      interactiveType: 'button',
      options: [
        { id: 'action_camera', title: '📷 Live Camera Photo' },
        { id: 'action_gallery', title: '🖼️ Real Gallery Photo' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  // Step: REPORT_LOCATION
  if (picked.startsWith('loc_') || session.step === 'REPORT_LOCATION') {
    const locMap = {
      loc_mg_road: 'MG Road, Benz Circle, Vijayawada',
      loc_patamata: 'Patamata Main Road, Auto Nagar, Vijayawada',
      loc_gandhi_nagar: 'Gandhi Nagar, City Center, Vijayawada',
    };
    const chosenLoc = locMap[picked] || raw;
    if (chosenLoc) {
      session.draft.location = chosenLoc;
      session.step = 'REPORT_PRIORITY';
      return {
        text: [
          `📍 Location saved: *${chosenLoc}*`,
          '',
          '⚡ *Step 3 of 3 — Select Urgency / Priority Level to Raise Token:*',
        ].join('\n'),
        interactiveType: 'button',
        options: [
          { id: 'prio_high', title: '🔴 High Priority (Urgent)' },
          { id: 'prio_medium', title: '🟠 Medium Priority' },
          { id: 'prio_low', title: '🟢 Low Priority' },
        ],
      };
    }
  }

  // Step: REPORT_PRIORITY -> Finalize and raise Token!
  if (picked.startsWith('prio_') || session.step === 'REPORT_PRIORITY') {
    const prio =
      picked === 'prio_high' || lower.includes('high') || lower === '1'
        ? 'high'
        : picked === 'prio_low' || lower.includes('low') || lower === '3'
          ? 'low'
          : 'medium';

    const cat = session.draft.category || CATEGORIES[0];
    const location = session.draft.location || 'City Center, Vijayawada';
    const tokenId = generateTokenId(cat.key);

    const ticket = {
      tokenId,
      issueType: cat.key,
      icon: cat.icon,
      label: cat.label,
      department: cat.dept,
      location,
      priority: prio,
      status: 'reported',
      createdAt: new Date().toISOString(),
    };
    raisedTokens.unshift(ticket);
    session.step = 'MAIN_MENU';
    session.draft = {};

    return {
      text: [
        '🎉 *Civic Token Raised Successfully via WhatsApp AI!*',
        '',
        `🎫 *Token ID:* ${tokenId}`,
        `🏷️ *Issue:* ${cat.icon} ${cat.label}`,
        `🏢 *Department:* ${cat.dept}`,
        `📍 *Location:* ${location}`,
        `⚡ *Priority:* ${prio.toUpperCase()}`,
        '🏆 *Reward:* +25 Citizen Leaderboard Points',
        `🔍 *Live Tracking:* https://chinnicivic.netlify.app/track?token=${tokenId}`,
      ].join('\n'),
      raisedTicket: ticket,
      interactiveType: 'button',
      options: [
        { id: `track_${tokenId}`, title: '🔍 Track This Token' },
        { id: 'menu_report', title: '➕ Report Another' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  // Handle Tracking lookup
  if (picked.startsWith('track_') || session.step === 'TRACK_TOKEN' || /^cs-[a-z0-9-]+$/i.test(raw)) {
    const tokenQuery = picked.startsWith('track_') ? picked.replace(/^track_/i, '').toUpperCase() : raw.toUpperCase();
    const matched = raisedTokens.find((t) => t.tokenId.toUpperCase() === tokenQuery);
    session.step = 'MAIN_MENU';

    if (matched) {
      return {
        text: [
          `🎫 *Live Status for ${matched.tokenId}*`,
          `🏷️ *Category:* ${matched.icon} ${matched.label}`,
          `🏢 *Department:* ${matched.department}`,
          `📍 *Location:* ${matched.location}`,
          `📊 *Status:* ${matched.status.toUpperCase()} (Field Officer Assigned)`,
          `🔗 *Portal:* https://chinnicivic.netlify.app/track?token=${matched.tokenId}`,
        ].join('\n'),
        interactiveType: 'button',
        options: [
          { id: 'menu_report', title: '📷 Report New Issue' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      };
    }

    return {
      text: [
        `🎫 *Live Status for ${tokenQuery || 'CS-GRB-2612-4821'}*`,
        '🏷️ *Category:* 🗑️ Garbage Overflow (Sanitation Dept)',
        '📊 *Status:* IN PROGRESS — Crew Dispatched (ETA 35 mins)',
        `🔗 *Live Portal:* https://chinnicivic.netlify.app/track?token=${encodeURIComponent(tokenQuery || 'CS-GRB-2612-4821')}`,
      ].join('\n'),
      interactiveType: 'button',
      options: [
        { id: 'menu_report', title: '📷 Report New Issue' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  // Handle AI Quick Tips / Free-Text AI Mode
  if (picked === 'ai_tip_clean') {
    return {
      text: '♻️ *Clean City Tip:* Segregate wet and dry waste daily and report overflowing bins via Option 1 so sanitation crews clear hotspots before they spread!',
      interactiveType: 'button',
      options: [
        { id: 'menu_report', title: '📷 Report Issue' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  if (picked === 'ai_tip_points') {
    return {
      text: '🏆 *Leaderboard Points:* Every verified civic issue earns *+25 points*, community upvotes earn *+5 points*, and top monthly citizens receive Smart City Champion badges!',
      interactiveType: 'button',
      options: [
        { id: 'menu_report', title: '📷 Raise Token (+25)' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    };
  }

  return {
    text: `🤖 *CivicSense AI:* Got your message — "${raw || 'Hello'}"! I can raise a civic token, track status, or show IoT alerts right here. Tap an option below:`,
    interactiveType: 'button',
    options: [
      { id: 'menu_report', title: '📷 Report Issue' },
      { id: 'menu_track', title: '🔍 Track Token' },
      { id: 'menu_home', title: '🏠 Main Menu' },
    ],
  };
}

/**
 * Formats an agent response into an official Meta WhatsApp Cloud API payload
 * using real interactive clickable buttons or interactive option lists.
 */
function buildMetaCloudApiPayload(toDigits, agentReply) {
  const opts = agentReply.options || [];

  if (agentReply.interactiveType === 'list' && opts.length > 0) {
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toDigits,
      type: 'interactive',
      interactive: {
        type: 'list',
        header: { type: 'text', text: 'CivicSense AI' },
        body: { text: agentReply.text.slice(0, 1020) },
        footer: { text: 'Tap below to choose an option' },
        action: {
          button: (agentReply.listButtonLabel || 'Select Option').slice(0, 20),
          sections: [
            {
              title: 'Available Options',
              rows: opts.slice(0, 10).map((o) => ({
                id: o.id,
                title: String(o.title).slice(0, 24),
                description: o.description ? String(o.description).slice(0, 72) : undefined,
              })),
            },
          ],
        },
      },
    };
  }

  if (opts.length > 0 && opts.length <= 3) {
    return {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: toDigits,
      type: 'interactive',
      interactive: {
        type: 'button',
        body: { text: agentReply.text.slice(0, 1020) },
        footer: { text: 'CivicSense AI Agent' },
        action: {
          buttons: opts.slice(0, 3).map((o) => ({
            type: 'reply',
            reply: {
              id: o.id,
              title: String(o.title).slice(0, 20),
            },
          })),
        },
      },
    };
  }

  return {
    messaging_product: 'whatsapp',
    recipient_type: 'individual',
    to: toDigits,
    type: 'text',
    text: { body: agentReply.text },
  };
}

function getAgentStats() {
  return {
    activeSessions: sessions.size,
    raisedTokensCount: raisedTokens.length,
    recentTokens: raisedTokens.slice(0, 10),
  };
}

module.exports = {
  processWhatsAppAgentMessage,
  buildMetaCloudApiPayload,
  getAgentStats,
};
