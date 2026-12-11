/**
 * CivicSense AI 2.0 — Client-Side WhatsApp AI Option Agent Engine
 * Mirrors Backend/utils/whatsappAgentEngine.js AND integrates directly with live
 * civicStore (real Token raising + Leaderboard +25 pts) & civic20Store (live IoT sensors).
 */

import {
  mergeWithLocalIssues,
  getCityBenchmarkIssues,
  getCategoryMeta,
  saveSubmittedIssueRecord,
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
  { id: 'lang_en', code: 'en', label: 'English' },
  { id: 'lang_te', code: 'te', label: 'తెలుగు (Telugu)' },
  { id: 'lang_hi', code: 'hi', label: 'हिन्दी (Hindi)' },
  { id: 'lang_ta', code: 'ta', label: 'தமிழ் (Tamil)' },
  { id: 'lang_kn', code: 'kn', label: 'ಕನ್ನಡ (Kannada)' },
  { id: 'lang_mr', code: 'mr', label: 'मराठी (Marathi)' },
];

export function createInitialAgentState() {
  return {
    step: 'MAIN_MENU',
    lang: 'en',
    draft: {},
  };
}

export function buildWelcomeMenu(lang = 'en', prefix = '') {
  const headings = {
    en: '🏛️ CivicSense AI 2.0 — WhatsApp AI Agent',
    te: '🏛️ CivicSense AI 2.0 — వాట్సాప్ AI ఏజెంట్',
    hi: '🏛️ CivicSense AI 2.0 — व्हाट्सएप AI एजेंट',
    ta: '🏛️ CivicSense AI 2.0 — வாட்ஸ்அப் AI ஏஜென்ட்',
    kn: '🏛️ CivicSense AI 2.0 — ವಾಟ್ಸಾಪ್ AI ಏಜೆಂಟ್',
    mr: '🏛️ CivicSense AI 2.0 — व्हॉट्सॲप AI एजंट',
  };

  const text = [
    prefix || '',
    headings[lang] || headings.en,
    'Tap any WhatsApp option below or reply with 1–6:',
    '',
    '1️⃣ Report Civic Issue (Raise Token)',
    '2️⃣ Track Token Status',
    '3️⃣ Smart City IoT Alerts',
    '4️⃣ Emergency Helpline & Dispatch',
    '5️⃣ Change Language',
    '6️⃣ Ask CivicSense AI',
  ]
    .filter((l, idx) => !(idx === 0 && !l))
    .join('\n');

  return {
    text,
    interactiveType: 'list',
    listButtonLabel: '☰ Select an Option',
    options: [
      { id: 'menu_report', title: '1. 📷 Report Civic Issue', description: 'Garbage, Pothole, Water Leak, Streetlight & more' },
      { id: 'menu_track', title: '2. 🎫 Track My Token', description: 'Check live complaint status & department' },
      { id: 'menu_iot', title: '3. 📡 Smart City IoT Alerts', description: 'Live Smart Bin & Drain flood levels' },
      { id: 'menu_emergency', title: '4. 🚨 Emergency Helpline', description: 'Rapid flood, power & municipal dispatch' },
      { id: 'menu_lang', title: '5. 🌐 Change Language', description: 'English, Telugu, Hindi, Tamil, Kannada, Marathi' },
      { id: 'menu_ai', title: '6. 🤖 Ask CivicSense AI', description: 'Chat freely or check Leaderboard rank' },
    ],
  };
}

export function runClientWhatsAppAgent(state, { text = '', optionId = '' }) {
  const nextState = {
    step: state.step || 'MAIN_MENU',
    lang: state.lang || 'en',
    draft: { ...(state.draft || {}) },
  };

  const raw = String(text || '').trim();
  const lower = raw.toLowerCase();
  const picked = String(optionId || '').trim().toLowerCase();

  // Global home / menu reset
  if (picked === 'menu_home' || /^(hi|hello|hey|start|menu|0|home|restart|cancel)$/i.test(lower)) {
    nextState.step = 'MAIN_MENU';
    nextState.draft = {};
    return { state: nextState, reply: buildWelcomeMenu(nextState.lang) };
  }

  // Option 1: Report Civic Issue -> Real Photo Upload (Replaces manual category selection)
  if (picked === 'menu_report' || (nextState.step === 'MAIN_MENU' && (lower === '1' || lower.includes('report')))) {
    nextState.step = 'REPORT_PHOTO';
    nextState.draft = {};
    return {
      state: nextState,
      reply: {
        text: [
          '📸 Step 1 of 3 — Upload a Real Civic Photo (AI Auto-Detects Issue):',
          '',
          '• Tap 📷 Live Camera or 🖼️ Gallery Photo below.',
          '• Our AI automatically identifies Garbage, Pothole, Water Leak, Streetlight, Open Drain, or Damaged Road.',
          '• 🚫 Screenshots, AI-generated images, and non-civic photos are automatically rejected!',
        ].join('\n'),
        interactiveType: 'photo_upload',
        options: [
          { id: 'action_camera', title: '📷 Open Live Camera' },
          { id: 'action_gallery', title: '🖼️ Real Gallery Photo' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  // Option 2: Track My Token
  if (picked === 'menu_track' || (nextState.step === 'MAIN_MENU' && (lower === '2' || lower.includes('track') || lower.includes('token')))) {
    nextState.step = 'TRACK_TOKEN';
    const issues = mergeWithLocalIssues(getCityBenchmarkIssues());
    const top3 = issues.slice(0, 3);

    return {
      state: nextState,
      reply: {
        text: [
          '🔍 Track Your CivicSense Token',
          '',
          ...top3.map((it) => {
            const meta = getCategoryMeta(it.issueType);
            return `• ${it.tokenId} — ${meta.icon} ${meta.label} (${String(it.status || 'reported').toUpperCase()})`;
          }),
          '',
          'Tap a token below or type any Token ID:',
        ].join('\n'),
        interactiveType: 'button',
        options: [
          ...top3.slice(0, 2).map((it) => ({
            id: `track_${it.tokenId}`,
            title: `🎫 ${it.tokenId}`,
          })),
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  // Option 3: Smart City IoT Alerts
  if (picked === 'menu_iot' || (nextState.step === 'MAIN_MENU' && (lower === '3' || lower.includes('iot') || lower.includes('sensor')))) {
    nextState.step = 'MAIN_MENU';
    const iot = getCommunityIoT();
    const bins = iot.smartBins.slice(0, 3);
    const drains = iot.drainSensors.slice(0, 2);

    return {
      state: nextState,
      reply: {
        text: [
          '📡 Live Smart City IoT Sensor Feed',
          '',
          '🗑️ Smart Bins:',
          ...bins.map(
            (b) => `• ${b.id} (${b.location}): ${b.fillLevel}% ${b.fillLevel >= 80 ? '🔴 OVERFLOW ALERT' : '🟢 Normal'}`
          ),
          '',
          '🌊 Drain Water Sensors:',
          ...drains.map(
            (d) => `• ${d.id} (${d.location}): ${d.waterLevelCm}cm ${d.waterLevelCm >= d.thresholdCm ? '🔴 FLOOD WARNING' : '🟢 Safe'}`
          ),
        ].join('\n'),
        interactiveType: 'button',
        options: [
          { id: 'menu_report', title: '📷 Report Nearby Issue' },
          { id: 'menu_emergency', title: '🚨 Emergency Dispatch' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  // Option 4: Emergency Helpline
  if (picked === 'menu_emergency' || (nextState.step === 'MAIN_MENU' && (lower === '4' || lower.includes('emergency') || lower.includes('help')))) {
    nextState.step = 'MAIN_MENU';
    return {
      state: nextState,
      reply: {
        text: [
          '🚨 CivicSense 2.0 Emergency & Rapid Dispatch',
          '',
          '• Municipal Control Room: 1913',
          '• Flood & Disaster Rescue: 1077',
          '• Electricity / Streetlight Fault: 1912',
          '• Water Supply Emergency: 1916',
          '',
          'Tap an urgent escalation option below:',
        ].join('\n'),
        interactiveType: 'button',
        options: [
          { id: 'escalate_flood', title: '🌊 Flood / Drain Alert' },
          { id: 'escalate_power', title: '⚡ Live Wire / Light' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  if (picked === 'escalate_flood' || picked === 'escalate_power') {
    const isFlood = picked === 'escalate_flood';
    const user = (() => {
      try {
        return JSON.parse(localStorage.getItem('user') || '{}');
      } catch {
        return {};
      }
    })();
    const rec = saveSubmittedIssueRecord({
      issueType: isFlood ? 'drainage' : 'streetlight',
      title: isFlood ? 'Emergency Flood / Open Drain Escalation (WhatsApp AI)' : 'Emergency Live Wire / Streetlight Fault (WhatsApp AI)',
      description: 'Urgent priority dispatch triggered through CivicSense 2.0 WhatsApp AI Agent.',
      location: { streetName: 'Emergency WhatsApp Zone', area: 'City Center', city: 'Vijayawada' },
      priority: 'high',
      user,
    });

    return {
      state: nextState,
      reply: {
        text: [
          '🚨 PRIORITY EMERGENCY DISPATCHED!',
          `🎫 Token ID: ${rec.tokenId}`,
          `📌 Issue: ${rec.title}`,
          '⏱️ Target Crew ETA: 18 mins',
          '✅ Synced to Dashboard, Community Feed & Leaderboard (+25 pts)!',
        ].join('\n'),
        raisedRecord: rec,
        interactiveType: 'button',
        options: [
          { id: `track_${rec.tokenId}`, title: '🔍 Track Emergency Token' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  // Option 5: Change Language
  if (picked === 'menu_lang' || (nextState.step === 'MAIN_MENU' && (lower === '5' || lower.includes('lang')))) {
    nextState.step = 'CHOOSE_LANG';
    return {
      state: nextState,
      reply: {
        text: '🌐 Choose your preferred language for CivicSense WhatsApp AI:',
        interactiveType: 'list',
        listButtonLabel: '🌐 Select Language',
        options: WA_AGENT_LANGUAGES.map((l) => ({
          id: l.id,
          title: l.label,
          description: `Switch WhatsApp Agent to ${l.label}`,
        })),
      },
    };
  }

  if (picked.startsWith('lang_') || nextState.step === 'CHOOSE_LANG') {
    const found = WA_AGENT_LANGUAGES.find(
      (l) => l.id === picked || lower.includes(l.code) || l.label.toLowerCase().includes(lower)
    );
    if (found) {
      nextState.lang = found.code;
      nextState.step = 'MAIN_MENU';
      return {
        state: nextState,
        reply: buildWelcomeMenu(found.code, `✅ Language switched to ${found.label}!`),
      };
    }
  }

  // Option 6: Ask CivicSense AI
  if (picked === 'menu_ai' || (nextState.step === 'MAIN_MENU' && (lower === '6' || lower.includes('ai') || lower.includes('chat')))) {
    nextState.step = 'AI_CHAT';
    return {
      state: nextState,
      reply: {
        text: '🤖 CivicSense AI Chat Mode Active!\nChoose a quick question below or type anything you want to ask (reply 0 for Main Menu):',
        interactiveType: 'button',
        options: [
          { id: 'ai_rank', title: '🏆 My Leaderboard Rank' },
          { id: 'ai_tip_clean', title: '♻️ Clean City Tips' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  // Step 1 -> Waiting for Verified Real Photo (block manual text guessing)
  if (nextState.step === 'REPORT_PHOTO') {
    return {
      state: nextState,
      reply: {
        text: '📸 Please capture a real photo with 📷 Live Camera or upload a real photo from 🖼️ Gallery so our AI can verify authenticity (rejecting screenshots & AI-generated images) and auto-detect the exact civic issue!',
        interactiveType: 'photo_upload',
        options: [
          { id: 'action_camera', title: '📷 Open Live Camera' },
          { id: 'action_gallery', title: '🖼️ Real Gallery Photo' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  // Step 2 -> Location Picked -> Ask Priority
  if (picked.startsWith('loc_') || nextState.step === 'REPORT_LOCATION') {
    const locMap = {
      loc_mg_road: 'MG Road, Benz Circle',
      loc_patamata: 'Patamata Main Road, Auto Nagar',
      loc_gandhi_nagar: 'Gandhi Nagar, City Center',
    };
    const chosenLoc = locMap[picked] || raw;
    if (chosenLoc) {
      nextState.draft.location = chosenLoc;
      nextState.step = 'REPORT_PRIORITY';
      return {
        state: nextState,
        reply: {
          text: [
            `📍 Location Saved: ${chosenLoc}`,
            '',
            '⚡ Step 3 of 3 — Select Priority Level to Raise Your Token:',
          ].join('\n'),
          interactiveType: 'button',
          options: [
            { id: 'prio_high', title: '🔴 High Priority (Urgent)' },
            { id: 'prio_medium', title: '🟠 Medium Priority' },
            { id: 'prio_low', title: '🟢 Low Priority' },
          ],
        },
      };
    }
  }

  // Step 3 -> Priority Picked -> Raise Real Token in civicStore!
  if (picked.startsWith('prio_') || nextState.step === 'REPORT_PRIORITY') {
    const prio =
      picked === 'prio_high' || lower.includes('high') || lower === '1'
        ? 'high'
        : picked === 'prio_low' || lower.includes('low') || lower === '3'
          ? 'low'
          : 'medium';

    const cat = nextState.draft.category || WA_AGENT_CATEGORIES[0];
    const street = nextState.draft.location || 'MG Road, Benz Circle';
    const user = (() => {
      try {
        return JSON.parse(localStorage.getItem('user') || '{}');
      } catch {
        return {};
      }
    })();

    const rec = saveSubmittedIssueRecord({
      issueType: cat.key,
      title: nextState.draft.generatedTitle || `${cat.label} at ${street} (WhatsApp AI)`,
      description:
        nextState.draft.generatedDescription ||
        `Verified real photo report via CivicSense AI 2.0 WhatsApp Agent (${cat.dept}). Priority: ${prio.toUpperCase()}.`,
      location: { streetName: street, area: 'WhatsApp AI Zone', city: 'Vijayawada' },
      priority: prio,
      imagePreview: nextState.draft.imagePreview || null,
      evidenceHash: nextState.draft.evidenceHash || undefined,
      user,
    });

    nextState.step = 'MAIN_MENU';
    nextState.draft = {};

    return {
      state: nextState,
      reply: {
        text: [
          '🎉 Civic Token Raised via Verified Real Photo!',
          '',
          `🎫 Token ID: ${rec.tokenId}`,
          `🏷️ AI-Detected Issue: ${cat.icon} ${cat.label} (${cat.dept})`,
          `📍 Location: ${street}, Vijayawada`,
          `⚡ Priority: ${prio.toUpperCase()}`,
          rec.evidenceHash ? `🔐 SHA-256 Proof: ${String(rec.evidenceHash).slice(0, 14)}…` : '',
          '🏆 Reward: +25 Leaderboard Points (Synced to Dashboard & Community Feed!)',
        ]
          .filter(Boolean)
          .join('\n'),
        raisedRecord: rec,
        interactiveType: 'button',
        options: [
          { id: `track_${rec.tokenId}`, title: '🔍 Track This Token' },
          { id: 'menu_report', title: '➕ Report Another' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  // Track Specific Token
  if (picked.startsWith('track_') || nextState.step === 'TRACK_TOKEN' || /^cs-[a-z0-9-]+$/i.test(raw)) {
    const tokenQuery = picked.startsWith('track_')
      ? picked.replace(/^track_/i, '').toUpperCase()
      : raw.toUpperCase();
    const issues = mergeWithLocalIssues(getCityBenchmarkIssues());
    const found = issues.find((it) => String(it.tokenId || '').toUpperCase() === tokenQuery) || issues[0];
    const meta = getCategoryMeta(found?.issueType);
    nextState.step = 'MAIN_MENU';

    return {
      state: nextState,
      reply: {
        text: [
          `🎫 Live Token Status: ${found?.tokenId || tokenQuery}`,
          `🏷️ Category: ${meta.icon} ${meta.label} (${meta.department})`,
          `📌 Title: ${found?.title || meta.label}`,
          `📍 Location: ${found?.location?.streetName || 'City Center'}`,
          `📊 Status: ${String(found?.status || 'reported').toUpperCase()} | Priority: ${String(found?.priority || 'medium').toUpperCase()}`,
        ].join('\n'),
        raisedRecord: found || null,
        interactiveType: 'button',
        options: [
          { id: 'menu_report', title: '📷 Report New Issue' },
          { id: 'menu_iot', title: '📡 Check IoT Alerts' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  // AI quick options
  if (picked === 'ai_rank') {
    const user = (() => {
      try {
        return JSON.parse(localStorage.getItem('user') || '{}');
      } catch {
        return {};
      }
    })();
    const board = getMergedLeaderboard([], user);
    const idx = board.findIndex(
      (u) =>
        (user.id && (u._id === user.id || u.citizenId === user.id)) ||
        (user.email && u.email?.toLowerCase() === user.email.toLowerCase())
    );
    const me = idx >= 0 ? board[idx] : board[0];
    return {
      state: nextState,
      reply: {
        text:
          idx >= 0
            ? `🏆 You are currently Rank #${idx + 1} on the CivicSense Leaderboard with ${me.points || 0} points (${me.reportsCount || 0} tokens raised)!`
            : `🏆 Top Citizen right now is ${me?.name || 'Civic Champion'} with ${me?.points || 0} points! Raise a token via Option 1 to earn +25 points immediately.`,
        interactiveType: 'button',
        options: [
          { id: 'menu_report', title: '📷 Raise Token (+25)' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  if (picked === 'ai_tip_clean') {
    return {
      state: nextState,
      reply: {
        text: '♻️ Clean City Tip: Use Option 1 right here whenever you spot overflowing garbage or potholes — CivicSense routes it straight to the right municipal department with a tracked SLA!',
        interactiveType: 'button',
        options: [
          { id: 'menu_report', title: '📷 Report Issue' },
          { id: 'menu_home', title: '🏠 Main Menu' },
        ],
      },
    };
  }

  // Default smart fallback
  return {
    state: nextState,
    reply: {
      text: `🤖 CivicSense WhatsApp AI: Received "${raw || 'your message'}"! Tap any interactive option below to report an issue, track a token, or check live IoT sensors:`,
      interactiveType: 'button',
      options: [
        { id: 'menu_report', title: '📷 Report Issue' },
        { id: 'menu_track', title: '🔍 Track Token' },
        { id: 'menu_home', title: '🏠 Main Menu' },
      ],
    },
  };
}
