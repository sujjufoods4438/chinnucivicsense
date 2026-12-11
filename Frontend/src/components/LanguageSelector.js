import React from 'react';
import { useTranslation } from 'react-i18next';
import { SUPPORTED_LANGUAGES } from '../i18n/cs2Translations';

const LanguageSelector = ({ dark = false, compact = false }) => {
  const { i18n } = useTranslation();

  const changeLanguage = (lng) => {
    i18n.changeLanguage(lng);
    localStorage.setItem('preferredLanguage', lng);
  };

  return (
    <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
      {!compact && (
        <label
          htmlFor="cs2-lang-select"
          style={{ fontSize: '12px', fontWeight: 700, color: dark ? '#94a3b8' : '#475569' }}
        >
          🌐
        </label>
      )}
      <select
        id="cs2-lang-select"
        aria-label="Select Language"
        value={i18n.language || 'en'}
        onChange={(e) => changeLanguage(e.target.value)}
        style={{
          padding: compact ? '5px 8px' : '6px 10px',
          borderRadius: '8px',
          border: dark ? '1px solid rgba(56,189,248,0.45)' : '1px solid #cbd5e1',
          fontSize: '13px',
          fontWeight: 700,
          cursor: 'pointer',
          background: dark ? '#0f172a' : '#ffffff',
          color: dark ? '#f8fafc' : '#0f172a',
        }}
      >
        {SUPPORTED_LANGUAGES.map((lang) => (
          <option key={lang.code} value={lang.code}>
            {lang.native} ({lang.name})
          </option>
        ))}
      </select>
    </div>
  );
};

export default LanguageSelector;
