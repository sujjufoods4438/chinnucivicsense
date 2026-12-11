import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { QRCodeCanvas } from 'qrcode.react';
import WhatsAppAIAgent from './WhatsAppAIAgent';
import {
  WA_BRIDGE_URL,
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
  saveSubmittedIssueRecord,
  CATEGORY_LIST,
} from '../utils/civicStore';
import { getCommunityIoT } from '../utils/civic20Store';

function WhatsAppConnectCard({ compact = false, onToast, onReportsSynced }) {
  const [activeView, setActiveView] = useState('bridge');
  const [config, setConfig] = useState(getWhatsAppConfig);
  const [citizenInput, setCitizenInput] = useState(config.citizenPhone || '');
  const [helplineInput, setHelplineInput] = useState(config.helplinePhone || '919999999999');
  const [quickCat, setQuickCat] = useState('garbage');
  const [quickStreet, setQuickStreet] = useState('MG Road, Benz Circle');
  const [quickNote, setQuickNote] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  // Real WhatsApp / WhatsApp Web Linked-Device Bridge status (port 5055)
  const [bridge, setBridge] = useState({
    reachable: false,
    status: 'checking',
    qr: '',
    connectedPhone: '',
    connectedName: '',
    reportsCount: 0,
    recentReports: [],
    activityLog: [],
  });

  useEffect(() => {
    let mounted = true;
    const pollBridge = async () => {
      try {
        const res = await axios.get(`${WA_BRIDGE_URL}/status`, { timeout: 2500 });
        if (!mounted || !res.data?.success) return;
        const data = res.data;
        setBridge({
          reachable: true,
          status: data.status || 'connecting',
          qr: data.qr || '',
          connectedPhone: data.connectedPhone || '',
          connectedName: data.connectedName || '',
          reportsCount: data.reportsCount || 0,
          recentReports: data.recentReports || [],
          activityLog: data.activityLog || [],
        });

        // Auto-save linked WhatsApp number & sync any real WhatsApp photo reports into civicStore
        if (data.status === 'connected' && data.connectedPhone) {
          const cur = getWhatsAppConfig();
          if (cur.citizenPhone !== data.connectedPhone) {
            const nextCfg = saveWhatsAppConfig({ citizenPhone: data.connectedPhone });
            setConfig(nextCfg);
            setCitizenInput(nextCfg.citizenPhone);
          }
        }

        if (Array.isArray(data.recentReports) && data.recentReports.length > 0) {
          const existing = mergeWithLocalIssues([]);
          const existingTokens = new Set(existing.map((i) => String(i.tokenId || '').toUpperCase()));
          const user = (() => {
            try {
              return JSON.parse(localStorage.getItem('user') || '{}');
            } catch {
              return {};
            }
          })();
          let addedCount = 0;
          data.recentReports.forEach((rep) => {
            if (rep.tokenId && !existingTokens.has(String(rep.tokenId).toUpperCase())) {
              saveSubmittedIssueRecord({
                tokenId: rep.tokenId,
                issueType: rep.issueType,
                title: rep.title,
                description: rep.description,
                location: { streetName: rep.location, area: 'WhatsApp Linked Device', city: 'Vijayawada' },
                priority: rep.priority,
                imagePreview: rep.imagePreview || null,
                evidenceHash: rep.evidenceHash,
                user,
              });
              addedCount += 1;
            }
          });
          if (addedCount > 0 && onReportsSynced) {
            onReportsSynced(addedCount);
          }
        }
      } catch {
        if (mounted) {
          setBridge((prev) => ({ ...prev, reachable: false, status: 'offline' }));
        }
      }
    };

    pollBridge();
    const timer = setInterval(pollBridge, 2500);
    return () => {
      mounted = false;
      clearInterval(timer);
    };
  }, [onReportsSynced]);

  const handleDisconnectBridge = async () => {
    try {
      await axios.post(`${WA_BRIDGE_URL}/disconnect`, {}, { timeout: 4000 });
      notify('🔄 Disconnected Linked Device — generating a fresh WhatsApp QR code...');
    } catch {
      notify('⚠️ WhatsApp Bridge is not reachable on localhost:5055');
    }
  };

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
          {bridge.status === 'connected'
            ? `🟢 Real WhatsApp Linked (+${bridge.connectedPhone})`
            : config.citizenPhone
              ? `🟢 Number Linked (+${config.citizenPhone})`
              : '⚡ Ready — Link WhatsApp'}
        </span>
      </div>

      {/* Mode Switcher: Real WhatsApp / WA Web Bridge vs Simulator vs Quick Links */}
      <div style={{ display: 'flex', gap: '8px', marginBottom: '14px', flexWrap: 'wrap' }}>
        <button
          type="button"
          onClick={() => setActiveView('bridge')}
          style={{
            flex: 1,
            minWidth: '175px',
            padding: '9px 12px',
            borderRadius: '10px',
            border: activeView === 'bridge' ? '1px solid #22c55e' : '1px solid rgba(148,163,184,0.28)',
            background: activeView === 'bridge' ? 'linear-gradient(135deg, #16a34a, #22c55e)' : 'rgba(15,23,42,0.7)',
            color: activeView === 'bridge' ? '#052e16' : '#cbd5e1',
            fontWeight: 900,
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          📱 Real WhatsApp / WA Web Link
        </button>
        <button
          type="button"
          onClick={() => setActiveView('agent')}
          style={{
            flex: 1,
            minWidth: '175px',
            padding: '9px 12px',
            borderRadius: '10px',
            border: activeView === 'agent' ? '1px solid #10b981' : '1px solid rgba(148,163,184,0.28)',
            background: activeView === 'agent' ? 'linear-gradient(135deg, #059669, #34d399)' : 'rgba(15,23,42,0.7)',
            color: activeView === 'agent' ? '#022c22' : '#cbd5e1',
            fontWeight: 900,
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          🤖 CivicSense AI Option Agent
        </button>
        <button
          type="button"
          onClick={() => setActiveView('connect')}
          style={{
            flex: 1,
            minWidth: '175px',
            padding: '9px 12px',
            borderRadius: '10px',
            border: activeView === 'connect' ? '1px solid #38bdf8' : '1px solid rgba(148,163,184,0.28)',
            background: activeView === 'connect' ? 'linear-gradient(135deg, #0284c7, #38bdf8)' : 'rgba(15,23,42,0.7)',
            color: activeView === 'connect' ? '#082f49' : '#cbd5e1',
            fontWeight: 900,
            fontSize: '12px',
            cursor: 'pointer',
          }}
        >
          🔗 Redirect URLs & Cloud API
        </button>
      </div>

      {activeView === 'bridge' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Real WhatsApp / WhatsApp Web -> Website Redirect Banner */}
          <div
            style={{
              padding: '16px',
              borderRadius: '12px',
              background: 'rgba(15,23,42,0.82)',
              border: '1px solid rgba(34,197,94,0.4)',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
              gap: '16px',
              alignItems: 'center',
            }}
          >
            {/* Left: Real WhatsApp Linked-Device QR (or Connected Badge) */}
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px', textAlign: 'center' }}>
              {bridge.status === 'connected' ? (
                <div
                  style={{
                    padding: '18px',
                    borderRadius: '12px',
                    background: 'rgba(16,185,129,0.16)',
                    border: '1px solid #10b981',
                    width: '100%',
                  }}
                >
                  <div style={{ fontSize: '30px' }}>🟢</div>
                  <div style={{ fontWeight: 900, fontSize: '15px', color: '#4ade80', marginTop: '4px' }}>
                    WhatsApp Linked to CivicSense!
                  </div>
                  <div style={{ fontSize: '12.5px', color: '#e2e8f0', marginTop: '4px' }}>
                    +{bridge.connectedPhone} ({bridge.connectedName})
                  </div>
                  <button
                    type="button"
                    onClick={handleDisconnectBridge}
                    style={{
                      marginTop: '10px',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: '1px solid #ef4444',
                      background: 'rgba(239,68,68,0.16)',
                      color: '#fca5a5',
                      fontWeight: 800,
                      fontSize: '11.5px',
                      cursor: 'pointer',
                    }}
                  >
                    🔌 Unlink / New QR
                  </button>
                </div>
              ) : bridge.reachable && bridge.qr ? (
                <>
                  <div style={{ background: '#fff', padding: '10px', borderRadius: '12px', boxShadow: '0 6px 20px rgba(0,0,0,0.4)' }}>
                    <QRCodeCanvas value={bridge.qr} size={172} />
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#86efac', fontWeight: 800 }}>
                    📱 Scan with WhatsApp → Linked Devices → Link a Device
                  </div>
                </>
              ) : (
                <div
                  style={{
                    padding: '16px',
                    borderRadius: '12px',
                    background: 'rgba(245,158,11,0.14)',
                    border: '1px solid #f59e0b',
                    width: '100%',
                    fontSize: '12px',
                    color: '#fde68a',
                  }}
                >
                  <div style={{ fontWeight: 800, marginBottom: '4px' }}>
                    {bridge.reachable ? '⏳ Generating Real WhatsApp QR Code...' : '⚠️ Local WhatsApp Bridge Offline'}
                  </div>
                  <div>
                    {bridge.reachable
                      ? 'Please wait 2 seconds for your scannable QR code.'
                      : 'Start Backend/whatsapp-bridge (node bridge.js) to scan & run directly inside real WhatsApp Web.'}
                  </div>
                </div>
              )}
            </div>

            {/* Right: How WhatsApp Web Connects & Redirects Straight to This Website */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '12.5px', color: '#cbd5e1', lineHeight: 1.5 }}>
              <div style={{ fontWeight: 900, fontSize: '14px', color: '#4ade80' }}>
                🔄 Connect & Redirect Through WhatsApp Web Only
              </div>
              <div>
                <strong>1.</strong> Scan the QR code using <strong>WhatsApp → Linked Devices</strong> (works simultaneously with <strong>WhatsApp Web</strong>!).
              </div>
              <div>
                <strong>2.</strong> Open <strong>WhatsApp Web</strong> (<code>web.whatsapp.com</code>) → open your chat & type <strong><code>CIVIC</code></strong>, <strong><code>MENU</code></strong>, or <strong><code>OPEN APP</code></strong>.
              </div>
              <div>
                <strong>3.</strong> Reply <strong>1</strong> & send a real photo inside WhatsApp Web, or click the <strong>CivicSense Redirect Link</strong> WhatsApp replies with to jump straight back into your web app!
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '4px' }}>
                <a
                  href="https://web.whatsapp.com"
                  target="_blank"
                  rel="noreferrer"
                  style={{
                    padding: '8px 12px',
                    borderRadius: '8px',
                    background: '#22c55e',
                    color: '#052e16',
                    fontWeight: 900,
                    fontSize: '12px',
                    textDecoration: 'none',
                  }}
                >
                  🌐 Open WhatsApp Web
                </a>
                <button
                  type="button"
                  onClick={() => copyLink('WhatsApp → CivicSense Redirect URL', apiLinks.appRedirectDashboard)}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid #38bdf8',
                    background: 'rgba(56,189,248,0.16)',
                    color: '#7dd3fc',
                    fontWeight: 800,
                    fontSize: '12px',
                    cursor: 'pointer',
                  }}
                >
                  📋 Copy App Redirect Link
                </button>
              </div>
            </div>
          </div>

          {/* Direct Redirect Links Box (For Pasting / Triggering from WhatsApp Web) */}
          <div
            style={{
              padding: '12px 14px',
              borderRadius: '12px',
              background: 'rgba(15,23,42,0.72)',
              border: '1px solid rgba(56,189,248,0.32)',
              display: 'flex',
              flexDirection: 'column',
              gap: '7px',
            }}
          >
            <div style={{ fontWeight: 800, fontSize: '12.5px', color: '#7dd3fc' }}>
              🚀 WhatsApp Web → CivicSense App Deep Redirect Links
            </div>
            {[
              { label: 'Dashboard Redirect', url: apiLinks.appRedirectDashboard },
              { label: 'Report Issue Redirect', url: apiLinks.appRedirectReport },
              { label: 'Send in WA Web', url: apiLinks.waWebWithReturnLink },
            ].map((row) => (
              <div key={row.label} style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontSize: '11px', fontWeight: 700, color: '#94a3b8', minWidth: '130px' }}>
                  {row.label}:
                </span>
                <input
                  type="text"
                  readOnly
                  value={row.url}
                  style={{ flex: 1, minWidth: '180px', padding: '5px 8px', borderRadius: '6px', border: '1px solid #334155', background: '#020617', color: '#e2e8f0', fontSize: '11px', fontFamily: 'monospace' }}
                />
                <button
                  type="button"
                  onClick={() => copyLink(row.label, row.url)}
                  style={{ padding: '5px 9px', borderRadius: '6px', border: '1px solid #38bdf8', background: 'rgba(56,189,248,0.16)', color: '#7dd3fc', fontWeight: 800, fontSize: '11px', cursor: 'pointer' }}
                >
                  📋 Copy
                </button>
              </div>
            ))}
          </div>

          {/* Live WhatsApp-to-Website Sync Log */}
          {bridge.reachable && (bridge.activityLog.length > 0 || bridge.recentReports.length > 0) && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: '12px',
                background: 'rgba(2,6,23,0.7)',
                border: '1px solid rgba(148,163,184,0.22)',
                fontSize: '11.5px',
                color: '#cbd5e1',
              }}
            >
              <div style={{ fontWeight: 800, color: '#4ade80', marginBottom: '6px' }}>
                📡 Live WhatsApp → Website Activity ({bridge.reportsCount} synced token{bridge.reportsCount === 1 ? '' : 's'})
              </div>
              {bridge.activityLog.slice(0, 5).map((item, idx) => (
                <div key={idx} style={{ padding: '2px 0', borderBottom: '1px solid rgba(148,163,184,0.1)' }}>
                  <span style={{ color: '#64748b', fontFamily: 'monospace' }}>[{item.time}]</span> {item.message}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : activeView === 'agent' ? (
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
