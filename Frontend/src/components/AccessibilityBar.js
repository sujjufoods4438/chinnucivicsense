import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES, getSpeechLocale } from '../i18n/cs2Translations';
import {
  getAccessibilityPrefs,
  saveAccessibilityPrefs,
  applyAccessibilityPrefs,
  speakAloud,
} from '../utils/civic20Store';

function AccessibilityBar() {
  const { i18n, t } = useTranslation();
  const [prefs, setPrefs] = useState(getAccessibilityPrefs);
  const [open, setOpen] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    applyAccessibilityPrefs(prefs);
  }, [prefs]);

  const togglePref = (key) => {
    const next = { ...prefs, [key]: !prefs[key] };
    setPrefs(next);
    saveAccessibilityPrefs(next);
  };

  const handleReadPage = () => {
    if (speaking && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setSpeaking(false);
      return;
    }
    const heading = document.querySelector('h1, h2')?.innerText || t('cs2.brand');
    const summary = `${heading}. ${t('cs2.heroSub')}`;
    const ok = speakAloud(summary, getSpeechLocale(i18n.language));
    setSpeaking(ok);
    if (ok) {
      setTimeout(() => setSpeaking(false), 9000);
    }
  };

  const handleLangChange = (code) => {
    i18n.changeLanguage(code);
    localStorage.setItem('preferredLanguage', code);
  };

  return (
    <div
      role="region"
      aria-label="CivicSense 2.0 Accessibility and Quick Navigation"
      style={{
        position: 'fixed',
        bottom: '18px',
        left: '18px',
        zIndex: 9999,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: '8px',
      }}
    >
      {open && (
        <div
          style={{
            background: '#0f172a',
            color: '#f8fafc',
            border: '1px solid rgba(56,189,248,0.45)',
            borderRadius: '14px',
            padding: '12px',
            boxShadow: '0 12px 32px rgba(0,0,0,0.45)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
            minWidth: '220px',
          }}
        >
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#38bdf8', textTransform: 'uppercase', letterSpacing: '0.8px' }}>
            🌐 Language & ♿ Accessibility Dock
          </div>
          <select
            aria-label="Global Language Selector"
            value={i18n.language || 'en'}
            onChange={(e) => handleLangChange(e.target.value)}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid rgba(56,189,248,0.5)',
              background: '#1e293b',
              color: '#f8fafc',
              fontWeight: 700,
              fontSize: '12.5px',
              cursor: 'pointer',
            }}
          >
            {SUPPORTED_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                🌐 {l.native} ({l.name})
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => togglePref('largeText')}
            aria-pressed={prefs.largeText}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.16)',
              background: prefs.largeText ? '#10b981' : '#1e293b',
              color: '#fff',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            🔠 Large Text Mode: {prefs.largeText ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => togglePref('highContrast')}
            aria-pressed={prefs.highContrast}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.16)',
              background: prefs.highContrast ? '#f59e0b' : '#1e293b',
              color: prefs.highContrast ? '#0f172a' : '#fff',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            ◐ High Contrast Mode: {prefs.highContrast ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={handleReadPage}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid rgba(255,255,255,0.16)',
              background: speaking ? '#ef4444' : '#1e293b',
              color: '#fff',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            {speaking ? '⏹️ Stop Read-Aloud' : '🔊 Read Page Aloud'}
          </button>
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.12)', margin: '2px 0' }} />
          <button
            type="button"
            onClick={() => { navigate('/civicsense-2'); setOpen(false); }}
            style={{
              padding: '8px 10px',
              borderRadius: '8px',
              border: 'none',
              background: 'linear-gradient(135deg, #3b82f6, #8b5cf6)',
              color: '#fff',
              fontWeight: 800,
              fontSize: '12px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            🚀 CivicSense AI 2.0 Hub
          </button>
          <button
            type="button"
            onClick={() => { navigate('/track'); setOpen(false); }}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid rgba(56,189,248,0.4)',
              background: '#1e293b',
              color: '#38bdf8',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            🔍 Guest Token Tracker
          </button>
          <button
            type="button"
            onClick={() => { navigate('/transparency'); setOpen(false); }}
            style={{
              padding: '7px 10px',
              borderRadius: '8px',
              border: '1px solid rgba(52,211,153,0.4)',
              background: '#1e293b',
              color: '#34d399',
              fontWeight: 700,
              fontSize: '12px',
              cursor: 'pointer',
              textAlign: 'left',
            }}
          >
            🏛️ Public Transparency
          </button>
        </div>
      )}

      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          title="Language, Accessibility & CivicSense 2.0 Quick Menu"
          style={{
            padding: '10px 14px',
            borderRadius: '999px',
            border: '2px solid #38bdf8',
            background: '#0f172a',
            color: '#fff',
            fontWeight: 800,
            fontSize: '12.5px',
            cursor: 'pointer',
            boxShadow: '0 6px 20px rgba(15,23,42,0.45)',
          }}
        >
          🌐 {(SUPPORTED_LANGUAGES.find((l) => l.code === i18n.language)?.native) || 'English'} • ♿ {open ? '▼' : '▲'}
        </button>
        {location.pathname !== '/civicsense-2' && (
          <button
            type="button"
            onClick={() => navigate('/civicsense-2')}
            style={{
              padding: '10px 14px',
              borderRadius: '999px',
              border: 'none',
              background: 'linear-gradient(135deg, #f59e0b 0%, #ef4444 100%)',
              color: '#fff',
              fontWeight: 800,
              fontSize: '12.5px',
              cursor: 'pointer',
              boxShadow: '0 6px 20px rgba(245,158,11,0.4)',
            }}
          >
            🚀 CivicSense 2.0
          </button>
        )}
      </div>
    </div>
  );
}

export default AccessibilityBar;
