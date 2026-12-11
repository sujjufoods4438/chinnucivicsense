import React, { useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import WhatsAppAIAgent from './WhatsAppAIAgent';
import {
  getWhatsAppConfig,
  saveWhatsAppConfig,
  getWhatsAppQRUrl,
  getWhatsAppIntegrationLinks,
  sendWhatsAppMessage,
  sendIssueViaWhatsApp,
  sendIoTAlertViaWhatsApp,
} from '../utils/whatsappConnect';
import {
  mergeWithLocalIssues,
  getCityBenchmarkIssues,
  CATEGORY_LIST,
} from '../utils/civicStore';
import { getCommunityIoT } from '../utils/civic20Store';

function WhatsAppConnectCard({ compact = false, onToast }) {
  const [activeView, setActiveView] = useState('agent');
  const [config, setConfig] = useState(getWhatsAppConfig);
  const [citizenInput, setCitizenInput] = useState(config.citizenPhone || '');
  const [helplineInput, setHelplineInput] = useState(config.helplinePhone || '919999999999');
  const [quickCat, setQuickCat] = useState('garbage');
  const [quickStreet, setQuickStreet] = useState('MG Road, Benz Circle');
  const [quickNote, setQuickNote] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const notify = (msg) => {
    setStatusMsg(msg);
    if (onToast) onToast(msg);
    setTimeout(() => setStatusMsg(''), 4000);
  };

  const handleSaveNumbers = (e) => {
    e.preventDefault();
    const updated = saveWhatsAppConfig({
      citizenPhone: citizenInput,
      helplinePhone: helplineInput,
    });
    setConfig(updated);
    notify(
      updated.citizenPhone
        ? `🟢 WhatsApp connected to +${updated.citizenPhone} & Helpline +${updated.helplinePhone || 'Default'}!`
        : '🟢 WhatsApp Helpline updated!'
    );
  };

  const handleQuickWhatsAppReport = async (e) => {
    e.preventDefault();
    const cat = CATEGORY_LIST.find((c) => c.key === quickCat) || CATEGORY_LIST[0];
    const msg = [
      '🏛️ *CivicSense AI 2.0 — Quick WhatsApp Report*',
      `🏷️ *Category:* ${cat.icon} ${cat.label}`,
      `📍 *Location:* ${quickStreet || 'Current Location'}`,
      `📝 *Details:* ${quickNote.trim() || `Reporting a ${cat.label} issue for immediate municipal action.`}`,
      `🌐 *Portal:* ${window.location.origin}/report-issue`,
    ].join('\n');

    await sendWhatsAppMessage({
      phone: config.helplinePhone || config.citizenPhone,
      message: msg,
    });
    notify('💬 Opened WhatsApp with your formatted CivicSense 2.0 report!');
  };

  const handleSendLatestToken = async () => {
    const all = mergeWithLocalIssues(getCityBenchmarkIssues());
    const latest = all[0];
    if (!latest) return;
    await sendIssueViaWhatsApp(latest, config.citizenPhone || config.helplinePhone);
    notify(`🎫 Sent Token ${latest.tokenId} to WhatsApp!`);
  };

  const handleSendIoTAlert = async () => {
    const iot = getCommunityIoT();
    const hotBin = iot.smartBins.find((b) => b.fillLevel >= 80) || iot.smartBins[0];
    await sendIoTAlertViaWhatsApp(
      hotBin,
      `Smart Bin ${hotBin.id} reached ${hotBin.fillLevel}% capacity at ${hotBin.location}!`,
      config.helplinePhone || config.citizenPhone
    );
    notify(`📡 Sent IoT Smart Bin alert (${hotBin.id}) to WhatsApp!`);
  };

  const togglePref = (key) => {
    const next = saveWhatsAppConfig({ [key]: !config[key] });
    setConfig(next);
  };

  const qrUrl = getWhatsAppQRUrl(config.helplinePhone);
  const apiLinks = getWhatsAppIntegrationLinks(
    citizenInput || config.citizenPhone || helplineInput || config.helplinePhone
  );

  const copyLink = async (label, value) => {
    try {
      await navigator.clipboard.writeText(value);
      notify(`📋 Copied ${label}!`);
    } catch {
      notify(`${label}: ${value}`);
    }
  };

  return (
    <div
      style={{
        background: 'linear-gradient(135deg, #064e3b 0%, #0f172a 60%, #111827 100%)',
        border: '1px solid rgba(34, 197, 94, 0.45)',
        borderRadius: '16px',
        padding: compact ? '16px' : '22px',
        color: '#f8fafc',
        boxShadow: '0 12px 30px rgba(0, 0, 0, 0.28)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
        <div>
          <div style={{ fontSize: '11px', fontWeight: 800, color: '#4ade80', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
            💬 Official WhatsApp Integration
          </div>
          <h3 style={{ margin: '4px 0 0', fontSize: '18px', fontWeight: 900, color: '#fff' }}>
            WhatsApp Connect — CivicSense AI 2.0
          </h3>
        </div>
        <span
          style={{
            padding: '4px 12px',
            borderRadius: '999px',
            fontSize: '11.5px',
            fontWeight: 800,
            background: config.citizenPhone ? 'rgba(34,197,94,0.22)' : 'rgba(245,158,11,0.2)',
            border: `1px solid ${config.citizenPhone ? '#22c55e' : '#f59e0b'}`,
            color: config.citizenPhone ? '#4ade80' : '#fbbf24',
          }}
        >
          {config.citizenPhone ? `🟢 Connected (+${config.citizenPhone})` : '⚡ Ready — Link Your Number'}
        </span>
      </div>

      {/* Mode Switcher: Interactive WhatsApp AI Option Agent vs Connect/QR/API Links */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setActiveView('agent')}
          style={{
            flex: 1,
            minWidth: '180px',
            padding: '9px 12px',
            borderRadius: '10px',
            border: activeView === 'agent' ? '1px solid #22c55e' : '1px solid rgba(148,163,184,0.28)',
            background: activeView === 'agent' ? 'linear-gradient(135deg, #16a34a, #22c55e)' : 'rgba(15,23,42,0.7)',
            color: activeView === 'agent' ? '#052e16' : '#cbd5e1',
            fontWeight: 900,
            fontSize: '12.5px',
            cursor: 'pointer',
          }}
        >
          🤖 WhatsApp AI Agent (Select Options)
        </button>
        <button
          type="button"
          onClick={() => setActiveView('connect')}
          style={{
            flex: 1,
            minWidth: '180px',
            padding: '9px 12px',
            borderRadius: '10px',
            border: activeView === 'connect' ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.28)',
            background: activeView === 'connect' ? 'linear-gradient(135deg, #0284c7, #38bdf8)' : 'rgba(15,23,42,0.7)',
            color: activeView === 'connect' ? '#082f49' : '#cbd5e1',
            fontWeight: 900,
            fontSize: '12.5px',
            cursor: 'pointer',
          }}
        >
          🔗 WhatsApp Web, QR & Cloud API Links
        </button>
      </div>

      {activeView === 'agent' ? (
        <WhatsAppAIAgent
          phone={citizenInput || config.citizenPhone || helplineInput || config.helplinePhone}
          onToast={notify}
        />
      ) : (
        <>
      {/* Connect Numbers Form */}
      <form
        onSubmit={handleSaveNumbers}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: '10px',
          marginBottom: '16px',
          padding: '14px',
          borderRadius: '12px',
          background: 'rgba(15,23,42,0.72)',
          border: '1px solid rgba(148,163,184,0.2)',
        }}
      >
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', marginBottom: '4px' }}>
            YOUR WHATSAPP NUMBER (FOR TOKEN ALERTS)
          </label>
          <input
            type="tel"
            value={citizenInput}
            onChange={(e) => setCitizenInput(e.target.value)}
            placeholder="e.g. 9876543210 or +919876543210"
            style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #334155', background: '#0f172a', color: '#fff', fontSize: '13px' }}
          />
        </div>
        <div>
          <label style={{ display: 'block', fontSize: '11px', fontWeight: 700, color: '#94a3b8', marginBottom: '4px' }}>
            MUNICIPAL WHATSAPP HELPLINE
          </label>
          <input
            type="tel"
            value={helplineInput}
            onChange={(e) => setHelplineInput(e.target.value)}
            placeholder="e.g. +919999999999"
            style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #334155', background: '#0f172a', color: '#fff', fontSize: '13px' }}
          />
        </div>
        <div style={{ display: 'flex', alignItems: 'flex-end' }}>
          <button
            type="submit"
            style={{
              width: '100%',
              padding: '9px 14px',
              borderRadius: '8px',
              border: 'none',
              background: '#22c55e',
              color: '#052e16',
              fontWeight: 800,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            🔗 Save & Connect WhatsApp
          </button>
        </div>
      </form>

      {/* Main 2-column Interactive Actions + QR */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(250px, 1fr))', gap: '14px' }}>
        {/* Quick Report Composer */}
        <form
          onSubmit={handleQuickWhatsAppReport}
          style={{
            padding: '14px',
            borderRadius: '12px',
            background: 'rgba(15,23,42,0.68)',
            border: '1px solid rgba(148,163,184,0.18)',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ fontWeight: 800, fontSize: '13.5px', color: '#4ade80' }}>
            📲 Send Instant Civic Report via WhatsApp
          </div>
          <select
            value={quickCat}
            onChange={(e) => setQuickCat(e.target.value)}
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #334155', background: '#0f172a', color: '#fff', fontSize: '13px' }}
          >
            {CATEGORY_LIST.map((c) => (
              <option key={c.key} value={c.key}>
                {c.icon} {c.label}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={quickStreet}
            onChange={(e) => setQuickStreet(e.target.value)}
            placeholder="Street / Ward Location"
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #334155', background: '#0f172a', color: '#fff', fontSize: '13px' }}
          />
          <input
            type="text"
            value={quickNote}
            onChange={(e) => setQuickNote(e.target.value)}
            placeholder="Short description (optional)"
            style={{ padding: '8px 10px', borderRadius: '8px', border: '1px solid #334155', background: '#0f172a', color: '#fff', fontSize: '13px' }}
          />
          <button
            type="submit"
            style={{
              padding: '10px 14px',
              borderRadius: '8px',
              border: 'none',
              background: 'linear-gradient(135deg, #16a34a, #22c55e)',
              color: '#fff',
              fontWeight: 800,
              fontSize: '13px',
              cursor: 'pointer',
            }}
          >
            💬 Open WhatsApp & Send Report
          </button>
        </form>

        {/* QR Code + 1-Tap Alerts */}
        <div
          style={{
            padding: '14px',
            borderRadius: '12px',
            background: 'rgba(15,23,42,0.68)',
            border: '1px solid rgba(148,163,184,0.18)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '10px',
          }}
        >
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
            <div style={{ background: '#fff', padding: '7px', borderRadius: '10px', flexShrink: 0 }}>
              <QRCodeCanvas value={qrUrl} size={86} />
            </div>
            <div style={{ fontSize: '12px', color: '#cbd5e1', lineHeight: 1.45 }}>
              <strong style={{ color: '#4ade80' }}>📱 Scan to Chat on WhatsApp</strong>
              <div>Point your phone camera to open CivicSense AI 2.0 WhatsApp Helpline directly!</div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleSendLatestToken}
              style={{ flex: 1, padding: '8px 10px', borderRadius: '8px', border: '1px solid #38bdf8', background: 'rgba(56,189,248,0.14)', color: '#38bdf8', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
            >
              🎫 Send Latest Token
            </button>
            <button
              type="button"
              onClick={handleSendIoTAlert}
              style={{ flex: 1, padding: '8px 10px', borderRadius: '8px', border: '1px solid #f59e0b', background: 'rgba(245,158,11,0.14)', color: '#fbbf24', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
            >
              📡 Send IoT Bin Alert
            </button>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', fontSize: '11.5px', color: '#cbd5e1' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={config.notifyOnRaise} onChange={() => togglePref('notifyOnRaise')} />
              Token Alerts
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={config.notifyOnStatus} onChange={() => togglePref('notifyOnStatus')} />
              Status Updates
            </label>
            <label style={{ display: 'flex', alignItems: 'center', gap: '4px', cursor: 'pointer' }}>
              <input type="checkbox" checked={config.notifyOnIoT} onChange={() => togglePref('notifyOnIoT')} />
              IoT Warnings
            </label>
          </div>
        </div>
      </div>

      {/* Generated WhatsApp API Links (Click-to-Chat + Meta Cloud API Webhook) */}
      <div
        style={{
          marginTop: '14px',
          padding: '14px',
          borderRadius: '12px',
          background: 'rgba(15,23,42,0.8)',
          border: '1px solid rgba(34,197,94,0.35)',
          display: 'flex',
          flexDirection: 'column',
          gap: '8px',
        }}
      >
        <div style={{ fontWeight: 800, fontSize: '13px', color: '#4ade80' }}>
          🔗 Live WhatsApp API Links (Website & Chatbot Connect)
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', minWidth: '110px' }}>
            WhatsApp API Link:
          </span>
          <input
            type="text"
            readOnly
            value={apiLinks.waApiLink}
            style={{ flex: 1, minWidth: '180px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #334155', background: '#020617', color: '#bbf7d0', fontSize: '11.5px', fontFamily: 'monospace' }}
          />
          <button
            type="button"
            onClick={() => copyLink('WhatsApp API Link', apiLinks.waApiLink)}
            style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #22c55e', background: 'rgba(34,197,94,0.18)', color: '#4ade80', fontWeight: 800, fontSize: '11.5px', cursor: 'pointer' }}
          >
            📋 Copy
          </button>
          <a
            href={apiLinks.waApiLink}
            target="_blank"
            rel="noreferrer"
            style={{ padding: '6px 10px', borderRadius: '6px', background: '#22c55e', color: '#052e16', fontWeight: 800, fontSize: '11.5px', textDecoration: 'none' }}
          >
            💬 Open App
          </a>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', minWidth: '110px' }}>
            WhatsApp Web:
          </span>
          <input
            type="text"
            readOnly
            value={apiLinks.waWebLink}
            style={{ flex: 1, minWidth: '180px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #334155', background: '#020617', color: '#a7f3d0', fontSize: '11.5px', fontFamily: 'monospace' }}
          />
          <button
            type="button"
            onClick={() => copyLink('WhatsApp Web Link', apiLinks.waWebLink)}
            style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #10b981', background: 'rgba(16,185,129,0.18)', color: '#34d399', fontWeight: 800, fontSize: '11.5px', cursor: 'pointer' }}
          >
            📋 Copy
          </button>
          <a
            href={apiLinks.waWebLink}
            target="_blank"
            rel="noreferrer"
            style={{ padding: '6px 10px', borderRadius: '6px', background: '#10b981', color: '#022c22', fontWeight: 800, fontSize: '11.5px', textDecoration: 'none' }}
          >
            🌐 Open Web
          </a>
        </div>
        <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', minWidth: '110px' }}>
            Webhook URL:
          </span>
          <input
            type="text"
            readOnly
            value={apiLinks.webhookUrl}
            style={{ flex: 1, minWidth: '180px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #334155', background: '#020617', color: '#bae6fd', fontSize: '11.5px', fontFamily: 'monospace' }}
          />
          <button
            type="button"
            onClick={() => copyLink('Webhook URL', apiLinks.webhookUrl)}
            style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #38bdf8', background: 'rgba(56,189,248,0.16)', color: '#38bdf8', fontWeight: 800, fontSize: '11.5px', cursor: 'pointer' }}
          >
            📋 Copy
          </button>
          <span style={{ fontSize: '11px', color: '#cbd5e1' }}>
            Token: <code style={{ color: '#fde68a' }}>{apiLinks.verifyToken}</code>
          </span>
        </div>
      </div>
        </>
      )}

      {statusMsg && (
        <div style={{ marginTop: '12px', padding: '8px 12px', borderRadius: '8px', background: 'rgba(34,197,94,0.2)', border: '1px solid #4ade80', color: '#bbf7d0', fontSize: '12.5px', fontWeight: 700 }}>
          {statusMsg}
        </div>
      )}
    </div>
  );
}

export default WhatsAppConnectCard;
