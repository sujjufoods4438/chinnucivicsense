import React, { useState, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { SUPPORTED_LANGUAGES } from '../i18n/cs2Translations';
import {
  mergeWithLocalIssues,
  getCityBenchmarkIssues,
  getCategoryMeta,
  getMergedLeaderboard,
} from '../utils/civicStore';
import { getCommunityIoT } from '../utils/civic20Store';

const LOCAL_KEY_STORAGE = 'civicsense_gemini_api_key';

const QUICK_PROMPTS = [
  'How do I report garbage?',
  'Check my tokens & status',
  'Show IoT bin & drain alerts',
  'How to earn leaderboard points?',
  'Show all 50 CivicSense 2.0 features',
];

function buildSmartLocalReply(query) {
  const q = query.toLowerCase();
  const issues = mergeWithLocalIssues(getCityBenchmarkIssues());
  const iot = getCommunityIoT();
  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  })();

  if (/\b(hi|hello|hey|namaste|namaskaram)\b/.test(q)) {
    return `Hello${currentUser.name ? ` ${currentUser.name}` : ''}! I'm CivicBot 2.0. I can help you report civic issues, check your raised tokens, inspect IoT bin/drain alerts, or guide you through all 50 CivicSense AI 2.0 features. What would you like to do?`;
  }

  if (q.includes('garbage') || q.includes('trash') || q.includes('waste') || q.includes('pothole') || q.includes('water') || q.includes('streetlight') || q.includes('report')) {
    return `To report an issue: open Report Issue (/report-issue), click "Start Live Camera" or upload an original camera photo (AI-generated images are automatically blocked). CivicSense 2.0 will auto-detect the exact category (Garbage, Pothole, Water Leak, Streetlight, etc.), estimate size/fill level, generate a SHA-256 hash, raise a unique Token ID, and award +25 Leaderboard points!`;
  }

  if (q.includes('token') || q.includes('track') || q.includes('status') || q.includes('my issue') || q.includes('complaint')) {
    const resolved = issues.filter((i) => i.status === 'resolved').length;
    const open = issues.length - resolved;
    const latest = issues[0];
    const cat = latest ? getCategoryMeta(latest.issueType) : null;
    return `Live Token Summary: ${issues.length} total tokens (${resolved} resolved, ${open} active). Latest token: ${latest?.tokenId || 'N/A'} (${cat ? `${cat.icon} ${cat.label}` : 'Civic Issue'} — ${latest?.status || 'reported'}). You can track any token publicly at /track or download its PDF receipt from your Dashboard!`;
  }

  if (q.includes('iot') || q.includes('bin') || q.includes('drain') || q.includes('sensor') || q.includes('flood') || q.includes('esp32')) {
    const binAlerts = iot.smartBins.filter((b) => b.fillLevel >= 80);
    const drainAlerts = iot.drainSensors.filter((d) => d.waterLevelCm >= d.thresholdCm);
    return `Live Smart City IoT Telemetry: ${iot.smartBins.length} Smart Bins online (${binAlerts.length} overflow alert: ${binAlerts.map((b) => `${b.id} at ${b.fillLevel}%`).join(', ') || 'None'}), ${iot.drainSensors.length} Drain Sensors (${drainAlerts.length} flood warning: ${drainAlerts.map((d) => `${d.id} at ${d.waterLevelCm}cm`).join(', ') || 'None'}), and ${iot.cameraNodes.length} ESP32-S3 Edge Camera Nodes active. Open the Digital Twin & IoT tab to auto-raise tokens!`;
  }

  if (q.includes('leaderboard') || q.includes('point') || q.includes('rank') || q.includes('badge')) {
    const board = getMergedLeaderboard([], currentUser);
    const myIdx = board.findIndex(
      (u) =>
        (currentUser.id && (u._id === currentUser.id || u.citizenId === currentUser.id)) ||
        (currentUser.email && u.email?.toLowerCase() === currentUser.email.toLowerCase())
    );
    const me = myIdx >= 0 ? board[myIdx] : null;
    return me
      ? `You are currently Rank #${myIdx + 1} on the Civic Leaderboard with ${me.points || 0} points (${me.reportsCount || 0} raised tokens). Every verified report earns +25 points and unlocks badges like First Reporter, Civic Hero, and Eco Warrior!`
      : `Every verified civic report raises a Token ID and awards +25 Leaderboard points! Visit /leaderboard to enter your Citizen ID, check your rank, and see badges.`;
  }

  if (q.includes('analytic') || q.includes('power bi') || q.includes('chart') || q.includes('plot')) {
    return `Open Power BI Data Analytics (/analytics) for interactive slicers (Date, Category, Status, Priority), 6 KPI scorecards, Stacked/Grouped Bar Plots, Multi-Series Line Plots, Statistical Box & Whisker Plots, Donut breakdown, GIS Hotspot Map, and CSV/PDF export!`;
  }

  if (q.includes('50') || q.includes('2.0') || q.includes('feature') || q.includes('digital twin')) {
    return `All 50 CivicSense AI 2.0 features + 6 Core Innovations (Digital Twin, Predictive Failure, Duplicate Intelligence, Flood Risk, Resolution Verification AI, & AI Budget Optimizer) are live inside your Dashboard's "All 50 Features (2.0)" tab and at /civicsense-2 — click "Run All 50 Features Now" to test every feature live!`;
  }

  if (q.includes('api') || q.includes('key') || q.includes('gemini')) {
    return `To enable live Google Gemini responses: 1) Get a free key at aistudio.google.com/apikey, 2) Click the 🔑 icon at the top of this chat window, and paste your key (or add REACT_APP_GEMINI_API_KEY in Frontend/.env & Netlify Environment Variables). Until then, CivicBot 2.0 Smart Local AI answers all your CivicSense questions automatically!`;
  }

  if (q.includes('emergency') || q.includes('urgent') || q.includes('help')) {
    return `For urgent municipal hazards (live fallen wires, deep open drains, major pipe bursts), check "Mark as Emergency" (Critical priority) on /report-issue for immediate SLA escalation, or contact emergency municipal services.`;
  }

  return `I'm CivicBot 2.0 (Smart Assistant Mode). Ask me about reporting issues, tracking tokens, Power BI analytics, leaderboard points, smart city IoT alerts, or all 50 CivicSense 2.0 features — or click the 🔑 icon above to connect your free Google Gemini API key for open-ended AI chat!`;
}

const AIChatbot = () => {
  const { t, i18n } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [showKeyConfig, setShowKeyConfig] = useState(false);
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
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const hasValidGeminiKey = Boolean(savedKey && savedKey.trim() && savedKey !== 'YOUR_API_KEY');

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSaveApiKey = (e) => {
    e.preventDefault();
    const cleaned = keyDraft.trim();
    if (!cleaned) {
      localStorage.removeItem(LOCAL_KEY_STORAGE);
      setSavedKey(process.env.REACT_APP_GEMINI_API_KEY || '');
      setShowKeyConfig(false);
      setMessages((prev) => [
        ...prev,
        { text: 'Switched to CivicBot 2.0 Built-in Smart Engine (no API key needed).', sender: 'bot' },
      ]);
      return;
    }
    localStorage.setItem(LOCAL_KEY_STORAGE, cleaned);
    setSavedKey(cleaned);
    setKeyDraft('');
    setShowKeyConfig(false);
    setMessages((prev) => [
      ...prev,
      { text: '✅ Gemini API key saved locally! Live Google Gemini AI mode is now active.', sender: 'bot' },
    ]);
  };

  const handleSend = async (overrideText = null) => {
    const userMsg = (overrideText !== null ? overrideText : input).trim();
    if (!userMsg) return;

    setMessages((prev) => [...prev, { text: userMsg, sender: 'user' }]);
    if (overrideText === null) setInput('');
    setIsLoading(true);

    try {
      if (hasValidGeminiKey) {
        const genAI = new GoogleGenerativeAI(savedKey.trim());
        const activeLangName =
          SUPPORTED_LANGUAGES.find((l) => l.code === i18n.language)?.name || 'English';
        const prompt = `You are CivicBot 2.0, an enthusiastic and helpful multilingual AI assistant for CivicSense AI 2.0 (by Sujju Software Solutions).
CivicSense AI 2.0 supports 7 languages (English, Telugu, Hindi, Tamil, Kannada, Marathi, Spanish) and lets citizens report civic issues (garbage, potholes, water leaks, streetlights, open drains) using real-time camera or verified EXIF gallery photos, raises unique Token IDs, syncs with Community Feed & Leaderboard (+25 pts), includes Power BI Analytics (Bar, Line, Box plots), and 50 smart-city features (Digital Twin, IoT Smart Bins, Drain Sensors, SHA-256 Evidence Hashing, Offline Reporting).
The user's active UI language is ${activeLangName}. Always respond in ${activeLangName} unless the user explicitly writes in another language.
The user says: "${userMsg}".
Respond concisely, accurately, and helpfully in plain text (no markdown).`;

        const modelsToTry = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash'];
        for (const modelName of modelsToTry) {
          try {
            const model = genAI.getGenerativeModel({ model: modelName });
            const result = await model.generateContent(prompt);
            const reply = result.response.text();
            if (reply) {
              setMessages((prev) => [...prev, { text: reply, sender: 'bot' }]);
              setIsLoading(false);
              return;
            }
          } catch {
            // Try next model or fall back cleanly to built-in CivicBot 2.0 engine
          }
        }
      }

      // Smart Built-in CivicSense 2.0 Engine (always responds reliably with live app data!)
      const localReply = buildSmartLocalReply(userMsg);
      setMessages((prev) => [...prev, { text: localReply, sender: 'bot' }]);
    } catch {
      setMessages((prev) => [...prev, { text: buildSmartLocalReply(userMsg), sender: 'bot' }]);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div style={{ position: 'fixed', bottom: '20px', right: '20px', zIndex: 1000 }}>
      {isOpen ? (
        <div
          style={{
            width: '340px',
            height: '470px',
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
            <div>
              <div style={{ fontSize: '14px' }}>🤖 CivicBot 2.0</div>
              <div style={{ fontSize: '10.5px', opacity: 0.9, fontWeight: 500 }}>
                {hasValidGeminiKey ? '🟢 Gemini Live AI Connected' : '⚡ Smart CivicSense AI Active'}
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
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
                onClick={() => setIsOpen(false)}
                style={{ background: 'transparent', border: 'none', color: '#fff', cursor: 'pointer', fontSize: '16px' }}
              >
                ✖
              </button>
            </div>
          </div>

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
                  maxWidth: '85%',
                  fontSize: '13px',
                  lineHeight: 1.45,
                }}
              >
                {msg.text}
              </div>
            ))}
            {isLoading && <div style={{ alignSelf: 'flex-start', color: '#64748b', fontSize: '12px' }}>CivicBot is thinking...</div>}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Action Suggestion Chips */}
          <div style={{ padding: '6px 8px', background: '#f1f5f9', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '5px', overflowX: 'auto' }}>
            {QUICK_PROMPTS.map((qp) => (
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

          <div style={{ padding: '10px', borderTop: '1px solid #e2e8f0', display: 'flex', gap: '8px', background: '#fff' }}>
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSend()}
              placeholder={t('cs2.bot.placeholder')}
              style={{ flex: 1, padding: '8px 10px', border: '1px solid #cbd5e1', borderRadius: '6px', outline: 'none', fontSize: '13px' }}
            />
            <button
              type="button"
              onClick={() => handleSend()}
              disabled={isLoading}
              style={{ background: '#2563eb', color: '#fff', border: 'none', borderRadius: '6px', padding: '0 14px', cursor: 'pointer', fontWeight: 700 }}
            >
              {t('cs2.bot.send')}
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setIsOpen(true)}
          title="Open CivicBot 2.0 AI Assistant"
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
