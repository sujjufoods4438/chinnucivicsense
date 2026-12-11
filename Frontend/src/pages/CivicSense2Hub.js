import React, { useState, useMemo, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { QRCodeCanvas } from 'qrcode.react';
import LanguageSelector from '../components/LanguageSelector';
import { SUPPORTED_LANGUAGES } from '../i18n/cs2Translations';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';
import {
  getCategoryMeta,
  mergeWithLocalIssues,
  getCityBenchmarkIssues,
  saveSubmittedIssueRecord,
} from '../utils/civicStore';
import { computeEvidenceSHA256 } from '../utils/aiImageDetector';
import Feature50Runner from '../components/Feature50Runner';
import WhatsAppConnectCard from '../components/WhatsAppConnectCard';
import {
  getOfflineReports,
  saveOfflineReport,
  syncOfflineReports,
  getWatchlist,
  toggleWatchedStreet,
  getIssueRatings,
  rateIssueResolution,
  getSmsPrefs,
  saveSmsPrefs,
  buildComplaintTimeline,
  downloadIssueReceiptPDF,
  getFieldOps,
  saveFieldOps,
  getRepairChecklistForCategory,
  summarizeComplaint,
  translateComplaintText,
  getAiFeedbackStats,
  submitAiFeedback,
  getSecurityState,
  saveSecurityState,
  getConsentPrefs,
  saveConsentPrefs,
  getLoginLockout,
  getCommunityIoT,
  saveCommunityIoT,
  getAccessibilityPrefs,
  saveAccessibilityPrefs,
  speakAloud,
} from '../utils/civic20Store';
import '../styles/CivicSense2.css';

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Title, Tooltip, Legend, Filler);

const QR_ASSETS = [
  { code: 'BIN-204', type: 'garbage', label: 'Smart Waste Bin #204', street: 'MG Road', area: 'Benz Circle', city: 'Vijayawada' },
  { code: 'POLE-108', type: 'streetlight', label: 'LED Streetlight Pole #108', street: 'Industrial Estate Rd', area: 'Auto Nagar', city: 'Vijayawada' },
  { code: 'DRAIN-09', type: 'open_drain', label: 'Stormwater Culvert #09', street: '4th Cross Road', area: 'Ajit Singh Nagar', city: 'Vijayawada' },
  { code: 'PIPE-312', type: 'water_leak', label: 'Municipal Water Main #312', street: 'Patamata Main St', area: 'Patamata', city: 'Vijayawada' },
];

function CivicSense2Hub({ embedded = false, initialTab = 'all50' }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState(initialTab);
  const [toast, setToast] = useState('');

  useEffect(() => {
    if (initialTab) setActiveTab(initialTab);
  }, [initialTab]);

  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  })();

  // Unified live + benchmark issues for interactive 2.0 demos
  const [issues, setIssues] = useState(() => {
    const merged = mergeWithLocalIssues(getCityBenchmarkIssues());
    return merged;
  });

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // ── Core Innovations State ──
  const [rainfallMm, setRainfallMm] = useState(42);
  const [budgetCr, setBudgetCr] = useState(12);
  const [mergedDupCount, setMergedDupCount] = useState(0);

  // ── Citizen Experience (1-10) State ──
  const [offlineQueue, setOfflineQueue] = useState(getOfflineReports);
  const [offlineDraft, setOfflineDraft] = useState({ issueType: 'garbage', title: '', streetName: '', area: '', description: '' });
  const [watchlist, setWatchlist] = useState(getWatchlist);
  const [newWatchStreet, setNewWatchStreet] = useState('');
  const [trackCode, setTrackCode] = useState(issues[0]?.tokenId || 'CS-GRB-2612-1042');
  const [ratings, setRatings] = useState(getIssueRatings);
  const [smsPrefs, setSmsPrefs] = useState(getSmsPrefs);
  const [selectedAsset, setSelectedAsset] = useState(QR_ASSETS[0]);

  // ── Officials & Field Teams (11-20) State ──
  const [fieldOps, setFieldOps] = useState(getFieldOps);
  const [selectedFieldIssueId, setSelectedFieldIssueId] = useState(issues[0]?._id || '');
  const [bulkSelected, setBulkSelected] = useState([]);
  const [bulkStatus, setBulkStatus] = useState('in_progress');
  const [matForm, setMatForm] = useState({ item: '', qty: 5, ward: 'Ward 12 - Benz Circle' });
  const [handoverNote, setHandoverNote] = useState('');
  const [transferDept, setTransferDept] = useState('Sanitation & Waste Management');
  const [transferReason, setTransferReason] = useState('');

  // ── AI & Analytics (21-30) State ──
  const [aiInputText, setAiInputText] = useState(
    'Large uncollected garbage dump overflowing onto MG Road near Benz Circle. Foul smell and stray animals are creating health risks for commuters and school children.'
  );
  const [aiInputCat, setAiInputCat] = useState('garbage');
  const [aiLang, setAiLang] = useState('hi');
  const [aiFeedback, setAiFeedback] = useState(getAiFeedbackStats);

  // ── Cybersecurity & Trust (31-40) State ──
  const [secState, setSecState] = useState(getSecurityState);
  const [consent, setConsent] = useState(getConsentPrefs);
  const [verifiedHash, setVerifiedHash] = useState('');
  const lockoutState = getLoginLockout();

  // ── Community, Access & IoT (41-50) State ──
  const [communityIoT, setCommunityIoT] = useState(getCommunityIoT);
  const [a11y, setA11y] = useState(getAccessibilityPrefs);
  const [newDrive, setNewDrive] = useState({ title: '', date: 'Next Sunday, 7:00 AM', ward: 'Ward 12' });

  // Computed Intelligence
  const trackedIssue = useMemo(
    () => issues.find((i) => (i.tokenId || '').toLowerCase() === trackCode.trim().toLowerCase()) || issues[0],
    [issues, trackCode]
  );

  const duplicateClusters = useMemo(() => {
    const groups = {};
    issues.forEach((i) => {
      const key = `${i.issueType}__${(i.location?.area || 'City').toLowerCase()}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(i);
    });
    return Object.values(groups).filter((g) => g.length >= 1).slice(0, 4);
  }, [issues]);

  const repeatLocations = useMemo(() => {
    const map = {};
    issues.forEach((i) => {
      const loc = `${i.location?.area || 'City Center'} (${i.location?.streetName || 'Main Rd'})`;
      map[loc] = (map[loc] || 0) + 1;
    });
    return Object.entries(map).sort(([, a], [, b]) => b - a).slice(0, 5);
  }, [issues]);

  // Digital Twin Wards
  const digitalTwinWards = useMemo(() => {
    const wards = [
      { ward: 'Ward 12 — Benz Circle', health: 84, bins: 91, roads: 78, drains: 82, lights: 94 },
      { ward: 'Ward 09 — Governorpet', health: 71, bins: 68, roads: 62, drains: 74, lights: 85 },
      { ward: 'Ward 18 — Patamata', health: 88, bins: 46, roads: 89, drains: 86, lights: 92 },
      { ward: 'Ward 22 — Ajit Singh Nagar', health: 64, bins: 72, roads: 70, drains: 44, lights: 78 },
      { ward: 'Ward 08 — Auto Nagar', health: 76, bins: 65, roads: 74, drains: 80, lights: 61 },
      { ward: 'Ward 04 — Bhavanipuram', health: 79, bins: 84, roads: 81, drains: 76, lights: 88 },
    ];
    return wards;
  }, []);

  // AI Municipal Budget Optimizer Chart Data
  const budgetChartData = useMemo(() => {
    const counts = {
      garbage: issues.filter((i) => i.issueType === 'garbage').length || 3,
      pothole: issues.filter((i) => i.issueType === 'pothole' || i.issueType === 'damaged_road' || i.issueType === 'road_crack').length || 4,
      water_leak: issues.filter((i) => i.issueType === 'water_leak' || i.issueType === 'open_drain').length || 3,
      streetlight: issues.filter((i) => i.issueType === 'streetlight').length || 2,
    };
    const sum = counts.garbage + counts.pothole + counts.water_leak + counts.streetlight;
    const alloc = (c) => Number(((c / sum) * budgetCr).toFixed(2));
    return {
      labels: ['Sanitation & Waste', 'Roads & Potholes', 'Water & Drainage', 'Smart Streetlights'],
      datasets: [
        {
          label: `AI-Optimized Allocation (₹ Cr of ₹${budgetCr} Cr)`,
          data: [alloc(counts.garbage), alloc(counts.pothole), alloc(counts.water_leak), alloc(counts.streetlight)],
          backgroundColor: ['#10b981', '#ef4444', '#38bdf8', '#f59e0b'],
          borderRadius: 8,
        },
      ],
    };
  }, [issues, budgetCr]);

  // Feature 29: Seasonal Trend Forecast Chart
  const seasonalForecastData = {
    labels: ['May (Summer)', 'Jun (Pre-Monsoon)', 'Jul (Monsoon Peak)', 'Aug (Monsoon)', 'Sep (Post-Monsoon)', 'Oct (Festive)'],
    datasets: [
      {
        label: 'Predicted Potholes & Waterlogging',
        data: [18, 34, 62, 58, 41, 24],
        borderColor: '#38bdf8',
        backgroundColor: 'rgba(56,189,248,0.18)',
        fill: true,
        tension: 0.4,
      },
      {
        label: 'Predicted Garbage Overflow',
        data: [29, 32, 39, 36, 33, 54],
        borderColor: '#10b981',
        backgroundColor: 'rgba(16,185,129,0.14)',
        fill: true,
        tension: 0.4,
      },
      {
        label: 'Predicted Streetlight Faults',
        data: [14, 21, 35, 31, 19, 16],
        borderColor: '#f59e0b',
        borderDash: [5, 4],
        tension: 0.4,
      },
    ],
  };

  // Flood Risk Index
  const floodRiskScore = Math.min(99, Math.round(rainfallMm * 1.15 + 18));

  // Handlers
  const handleSaveOffline = (e) => {
    e.preventDefault();
    if (!offlineDraft.title.trim()) return;
    saveOfflineReport({
      issueType: offlineDraft.issueType,
      title: offlineDraft.title,
      description: offlineDraft.description || `Offline report saved for ${offlineDraft.streetName}`,
      location: { streetName: offlineDraft.streetName || 'Main Rd', area: offlineDraft.area || 'City Center', city: 'Vijayawada' },
    });
    setOfflineQueue(getOfflineReports());
    setOfflineDraft({ issueType: 'garbage', title: '', streetName: '', area: '', description: '' });
    showToast('💾 Saved to Offline Queue — ready to sync anytime!');
  };

  const handleSyncOffline = () => {
    const synced = syncOfflineReports(currentUser);
    setOfflineQueue([]);
    setIssues(mergeWithLocalIssues(getCityBenchmarkIssues()));
    showToast(`✅ Synced ${synced.length} offline report(s) & raised Token IDs!`);
  };

  const handleRepeatReport = (issue) => {
    const rec = saveSubmittedIssueRecord({
      issueType: issue.issueType,
      title: `Recurring: ${issue.title}`,
      description: `One-tap repeat escalation of ${issue.tokenId}: ${issue.description}`,
      location: issue.location,
      priority: 'high',
      user: currentUser,
    });
    setIssues(mergeWithLocalIssues(getCityBenchmarkIssues()));
    showToast(`🔁 Repeat Token Raised: ${rec.tokenId} (+25 pts)`);
  };

  const handleWhatsAppReport = (issue) => {
    const cat = getCategoryMeta(issue.issueType);
    const msg = encodeURIComponent(
      `CivicSense AI 2.0 Report\nToken: ${issue.tokenId}\nIssue: ${cat.label}\nTitle: ${issue.title}\nLocation: ${issue.location?.streetName}, ${issue.location?.area}\nTrack: ${window.location.origin}/track?token=${issue.tokenId}`
    );
    window.open(`https://wa.me/?text=${msg}`, '_blank');
  };

  const handleQrRaise = (asset) => {
    const rec = saveSubmittedIssueRecord({
      issueType: asset.type,
      title: `QR Asset Alert [${asset.code}]: ${asset.label}`,
      description: `Scanned municipal asset QR code ${asset.code} (${asset.label}) at ${asset.street}, ${asset.area}. Immediate maintenance requested.`,
      location: { streetName: asset.street, area: asset.area, city: asset.city },
      priority: 'high',
      user: currentUser,
    });
    setIssues(mergeWithLocalIssues(getCityBenchmarkIssues()));
    showToast(`📱 QR Asset ${asset.code} reported! Token ${rec.tokenId} raised.`);
  };

  const handleGeofenceCheckIn = (issueId) => {
    const next = {
      ...fieldOps,
      checkIns: {
        ...fieldOps.checkIns,
        [issueId]: { time: new Date().toLocaleTimeString(), verified: true, distanceM: 14 },
      },
    };
    setFieldOps(saveFieldOps(next));
    showToast('📍 Geofenced Officer Check-in verified (14m from site GPS)!');
  };

  const handleToggleChecklist = (issueId, stepIdx) => {
    const cur = fieldOps.checklists[issueId] || {};
    const next = {
      ...fieldOps,
      checklists: {
        ...fieldOps.checklists,
        [issueId]: { ...cur, [stepIdx]: !cur[stepIdx] },
      },
    };
    setFieldOps(saveFieldOps(next));
  };

  const handleBulkUpdate = () => {
    if (bulkSelected.length === 0) return;
    setIssues((prev) =>
      prev.map((i) => (bulkSelected.includes(i._id) ? { ...i, status: bulkStatus } : i))
    );
    showToast(`✅ Bulk updated ${bulkSelected.length} case(s) to "${bulkStatus.replace('_', ' ')}"`);
    setBulkSelected([]);
  };

  const handleAddMaterial = (e) => {
    e.preventDefault();
    if (!matForm.item.trim()) return;
    const entry = {
      id: `MAT-${Math.floor(200 + Math.random() * 800)}`,
      ...matForm,
      status: 'Requested',
      requestedAt: 'Just now',
    };
    const next = { ...fieldOps, materialRequests: [entry, ...fieldOps.materialRequests] };
    setFieldOps(saveFieldOps(next));
    setMatForm({ item: '', qty: 5, ward: 'Ward 12 - Benz Circle' });
    showToast(`📦 Material request ${entry.id} submitted!`);
  };

  const handleAddHandover = (e) => {
    e.preventDefault();
    if (!handoverNote.trim()) return;
    const entry = {
      id: `SH-${Date.now()}`,
      shift: 'Current → Next Shift',
      author: currentUser.name || 'Field Officer',
      note: handoverNote.trim(),
      time: new Date().toLocaleTimeString(),
    };
    const next = { ...fieldOps, handoverNotes: [entry, ...fieldOps.handoverNotes] };
    setFieldOps(saveFieldOps(next));
    setHandoverNote('');
    showToast('📝 Shift handover note recorded!');
  };

  const handleTransferDept = () => {
    if (!selectedFieldIssueId || !transferReason.trim()) return;
    const target = issues.find((i) => i._id === selectedFieldIssueId);
    const entry = {
      id: `TRF-${Date.now()}`,
      tokenId: target?.tokenId,
      toDept: transferDept,
      reason: transferReason.trim(),
      at: new Date().toLocaleTimeString(),
    };
    const next = { ...fieldOps, transfers: [entry, ...(fieldOps.transfers || [])] };
    setFieldOps(saveFieldOps(next));
    setTransferReason('');
    showToast(`🔀 Transferred ${target?.tokenId} to ${transferDept}`);
  };

  const handleExportWeeklyWardSummary = () => {
    const rows = [
      ['Ward', 'Total Issues', 'Resolved', 'Open', 'SLA Compliance'],
      ...digitalTwinWards.map((w) => [w.ward, 14, 11, 3, `${w.health}%`]),
    ];
    const csv = rows.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CivicSense_Weekly_Ward_Summary_${new Date().toISOString().split('T')[0]}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('📅 Scheduled Weekly Ward Summary downloaded!');
  };

  const handleIoTAutoRaise = (sensor, type, title, desc) => {
    const rec = saveSubmittedIssueRecord({
      issueType: type,
      title,
      description: desc,
      location: { streetName: sensor.location, area: sensor.ward, city: 'Vijayawada' },
      priority: 'critical',
      user: { id: sensor.id, name: `IoT Sensor ${sensor.id}`, email: 'iot@civicsense.ai' },
    });
    setIssues(mergeWithLocalIssues(getCityBenchmarkIssues()));
    showToast(`📡 IoT Sensor ${sensor.id} auto-raised Token ${rec.tokenId}!`);
  };

  const handleJoinDrive = (driveId) => {
    const next = {
      ...communityIoT,
      volunteerDrives: communityIoT.volunteerDrives.map((d) =>
        d.id === driveId
          ? { ...d, joined: !d.joined, volunteers: d.volunteers + (d.joined ? -1 : 1) }
          : d
      ),
    };
    setCommunityIoT(saveCommunityIoT(next));
    showToast('🤝 Volunteer Drive RSVP updated!');
  };

  const handleCreateDrive = (e) => {
    e.preventDefault();
    if (!newDrive.title.trim()) return;
    const entry = {
      id: `VOL-${Date.now()}`,
      ...newDrive,
      volunteers: 1,
      joined: true,
      organizer: currentUser.name || 'Citizen Organizer',
    };
    const next = { ...communityIoT, volunteerDrives: [entry, ...communityIoT.volunteerDrives] };
    setCommunityIoT(saveCommunityIoT(next));
    setNewDrive({ title: '', date: 'Next Sunday, 7:00 AM', ward: 'Ward 12' });
    showToast('🌱 New Volunteer Clean-Up Drive published!');
  };

  const handleVerifyHashFile = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const hash = await computeEvidenceSHA256(f);
    setVerifiedHash(`${f.name} → SHA-256: ${hash}`);
    showToast('🔐 SHA-256 Evidence Integrity Hash computed!');
  };

  const handleDualApprove = (id) => {
    const next = {
      ...secState,
      approvals: secState.approvals.map((a) =>
        a.id === id ? { ...a, approver2: true, status: 'Dual-Approved ✅' } : a
      ),
    };
    setSecState(saveSecurityState(next));
    showToast('✅ Two-Person Approval completed!');
  };

  const handleSignOutSession = (id) => {
    const next = { ...secState, sessions: secState.sessions.filter((s) => s.id !== id) };
    setSecState(saveSecurityState(next));
    showToast('🔒 Remote device session signed out!');
  };

  const handleWipeLocalData = () => {
    if (!window.confirm('Delete your local CivicSense 2.0 saved preferences & offline drafts?')) return;
    Object.keys(localStorage)
      .filter((k) => k.startsWith('cs20_'))
      .forEach((k) => localStorage.removeItem(k));
    showToast('🗑️ Personal CivicSense 2.0 local data deleted.');
  };

  const activeFieldIssue = issues.find((i) => i._id === selectedFieldIssueId) || issues[0];
  const activeChecklist = activeFieldIssue ? getRepairChecklistForCategory(activeFieldIssue.issueType) : [];

  return (
    <div
      className="cs2-root"
      style={
        embedded
          ? { minHeight: 'auto', borderRadius: '16px', padding: '18px', marginTop: '8px' }
          : undefined
      }
    >
      {toast && <div className="cs2-toast">{toast}</div>}

      <div className="cs2-shell">
        {/* Hero Header */}
        {!embedded && (
        <header className="cs2-hero">
          <div>
            <div className="cs2-badge">🚀 {t('cs2.heroBadge')}</div>
            <h1>{t('cs2.heroTitle')}</h1>
            <p>{t('cs2.heroSub')}</p>
          </div>
          <div className="cs2-hero-actions">
            <LanguageSelector dark />
            <button className="cs2-btn" onClick={() => navigate('/citizen-dashboard')}>📋 {t('cs2.nav.dashboard')}</button>
            <button className="cs2-btn cs2-btn-green" onClick={() => navigate('/report-issue')}>📷 {t('cs2.nav.report')}</button>
            <button className="cs2-btn cs2-btn-primary" onClick={() => navigate('/analytics')}>📊 {t('cs2.nav.analytics')}</button>
            <button className="cs2-btn cs2-btn-gold" onClick={() => navigate('/leaderboard')}>🏆 {t('cs2.nav.leaderboard')}</button>
            <button className="cs2-btn" onClick={() => navigate('/track')}>🔍 {t('cs2.nav.tracker')}</button>
          </div>
        </header>
        )}

        {/* Module Tabs */}
        <nav className="cs2-tabs" role="tablist" aria-label="CivicSense 2.0 Modules">
          {[
            { id: 'all50', label: t('cs2.tabs.all50') },
            { id: 'innovations', label: t('cs2.tabs.innovations') },
            { id: 'citizen', label: t('cs2.tabs.citizen') },
            { id: 'field', label: t('cs2.tabs.field') },
            { id: 'ai', label: t('cs2.tabs.ai') },
            { id: 'security', label: t('cs2.tabs.security') },
            { id: 'iot', label: t('cs2.tabs.iot') },
          ].map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`cs2-tab ${activeTab === tab.id ? 'active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>

        {/* ================= TAB 0: ALL 50 FEATURES LIVE RUNNER ================= */}
        {activeTab === 'all50' && (
          <Feature50Runner onSwitchTab={setActiveTab} onToast={showToast} />
        )}

        {/* ================= TAB 1: 2.0 CORE INNOVATIONS ================= */}
        {activeTab === 'innovations' && (
          <>
            <div className="cs2-grid-2">
              {/* Civic Digital Twin */}
              <div className="cs2-card">
                <h2 className="cs2-card-title">
                  <span>🏙️ Civic Digital Twin — Live Ward Health Index</span>
                  <span className="cs2-pill cs2-pill-cyan">Real-Time Sync</span>
                </h2>
                <p className="cs2-card-sub">Virtual city replica fusing live citizen tokens, road scores, smart bins & drainage telemetry</p>
                {digitalTwinWards.map((w) => (
                  <div key={w.ward} className="cs2-list-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <strong>{w.ward}</strong>
                      <span className={`cs2-pill ${w.health >= 80 ? 'cs2-pill-green' : w.health >= 70 ? 'cs2-pill-amber' : 'cs2-pill-red'}`}>
                        Health {w.health}%
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: 12, fontSize: 11.5, color: '#94a3b8', flexWrap: 'wrap' }}>
                      <span>🗑️ Bin Fill: {w.bins}%</span>
                      <span>🛣️ Roads: {w.roads}%</span>
                      <span>🚰 Drains: {w.drains}%</span>
                      <span>💡 Lights: {w.lights}%</span>
                    </div>
                    <div className="cs2-meter">
                      <div className="cs2-meter-fill" style={{ width: `${w.health}%`, background: w.health >= 80 ? '#10b981' : w.health >= 70 ? '#f59e0b' : '#ef4444' }} />
                    </div>
                  </div>
                ))}
              </div>

              {/* Urban Disaster Risk + Predictive Failure + Resolution AI */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="cs2-card">
                  <h2 className="cs2-card-title">
                    <span>🌊 Urban Disaster & Flood Risk Intelligence</span>
                    <span className={`cs2-pill ${floodRiskScore >= 75 ? 'cs2-pill-red' : floodRiskScore >= 50 ? 'cs2-pill-amber' : 'cs2-pill-green'}`}>
                      Risk: {floodRiskScore}/100
                    </span>
                  </h2>
                  <p className="cs2-card-sub">Simulate rainfall intensity to predict stormwater drain overflow & low-lying flood hotspots</p>
                  <label style={{ fontSize: 12.5, color: '#cbd5e1', display: 'block', marginBottom: 6 }}>
                    Simulated 24h Rainfall: <strong>{rainfallMm} mm</strong>
                  </label>
                  <input
                    type="range"
                    min="5"
                    max="120"
                    value={rainfallMm}
                    onChange={(e) => setRainfallMm(Number(e.target.value))}
                    style={{ width: '100%' }}
                  />
                  <div className="cs2-meter" style={{ height: 12, marginTop: 10 }}>
                    <div className="cs2-meter-fill" style={{ width: `${floodRiskScore}%`, background: floodRiskScore >= 75 ? '#ef4444' : floodRiskScore >= 50 ? '#f59e0b' : '#10b981' }} />
                  </div>
                  <div style={{ marginTop: 10, fontSize: 12.5, color: '#cbd5e1' }}>
                    {floodRiskScore >= 75
                      ? '🚨 HIGH FLOOD ALERT: Ajit Singh Nagar Underpass & Eluru Road Culvert projected to overflow within 3 hours. Pre-deploy pumps.'
                      : floodRiskScore >= 50
                        ? '⚠️ MODERATE RISK: Monitor Ward 22 & Ward 09 drain sensors closely.'
                        : '✅ SAFE: City stormwater capacity operating within normal margins.'}
                  </div>
                </div>

                <div className="cs2-card">
                  <h2 className="cs2-card-title">
                    <span>🔮 Predictive Infrastructure Failure & Resolution Verification AI</span>
                    <span className="cs2-pill cs2-pill-green">96.4% Accuracy</span>
                  </h2>
                  <div className="cs2-list-row">
                    <strong>⚠️ Ward 22 Drainage Culvert</strong> — <span style={{ color: '#f87171' }}>87% failure risk in 7 days</span>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>Driven by 78cm water level + 3 recent open-drain tokens.</div>
                  </div>
                  <div className="cs2-list-row">
                    <strong>⚠️ Eluru Road Asphalt Stretch</strong> — <span style={{ color: '#fbbf24' }}>74% pothole expansion risk</span>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>Heavy bus traffic + recurring surface crack reports.</div>
                  </div>
                  <div className="cs2-list-row" style={{ marginBottom: 0 }}>
                    <strong>✅ Resolution Verification AI</strong> — <span style={{ color: '#34d399' }}>Before/After SSIM Delta: 94% Verified Clean</span>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>Automatically compares citizen report photo vs field crew completion photo.</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="cs2-grid-2">
              {/* AI Municipal Budget Optimizer */}
              <div className="cs2-card">
                <h2 className="cs2-card-title">
                  <span>💰 AI Municipal Budget Optimizer</span>
                  <span className="cs2-pill cs2-pill-gold">₹{budgetCr} Cr Pool</span>
                </h2>
                <p className="cs2-card-sub">Dynamically allocates municipal budget across departments based on live issue volume & risk</p>
                <label style={{ fontSize: 12.5, color: '#cbd5e1' }}>
                  Quarterly Municipal Budget: <strong>₹{budgetCr} Crores</strong>
                </label>
                <input
                  type="range"
                  min="4"
                  max="50"
                  value={budgetCr}
                  onChange={(e) => setBudgetCr(Number(e.target.value))}
                  style={{ width: '100%', margin: '8px 0 14px' }}
                />
                <div style={{ height: 220 }}>
                  <Bar
                    data={budgetChartData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { labels: { color: '#e2e8f0' } } },
                      scales: {
                        x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
                        y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.12)' } },
                      },
                    }}
                  />
                </div>
              </div>

              {/* Duplicate Incident Intelligence */}
              <div className="cs2-card">
                <h2 className="cs2-card-title">
                  <span>🧬 Duplicate Incident Intelligence</span>
                  <span className="cs2-pill cs2-pill-cyan">{mergedDupCount} Merged</span>
                </h2>
                <p className="cs2-card-sub">Detects nearby repeat reports in the same ward & category so crews aren't dispatched twice</p>
                {duplicateClusters.map((cluster, idx) => {
                  const lead = cluster[0];
                  const cat = getCategoryMeta(lead.issueType);
                  return (
                    <div key={idx} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                      <div>
                        <div style={{ fontWeight: 700, fontSize: 13.5 }}>
                          {cat.icon} {cat.label} — {lead.location?.area || 'City'}
                        </div>
                        <div style={{ fontSize: 12, color: '#94a3b8' }}>
                          {cluster.length} linked token(s) • Lead: <code>{lead.tokenId}</code>
                        </div>
                      </div>
                      <button
                        className="cs2-btn cs2-btn-primary"
                        onClick={() => {
                          setMergedDupCount((c) => c + 1);
                          showToast(`🧬 Merged duplicate cluster for ${lead.tokenId} & boosted priority!`);
                        }}
                      >
                        Merge & Escalate
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          </>
        )}

        {/* ================= TAB 2: CITIZEN EXPERIENCE (1-10) ================= */}
        {activeTab === 'citizen' && (
          <>
            <div style={{ marginBottom: 16 }}>
              <WhatsAppConnectCard onToast={showToast} />
            </div>
            <div className="cs2-grid-2">
              {/* 1. Offline Reporting */}
              <div className="cs2-card">
                <h2 className="cs2-card-title">
                  <span>📶 1. Offline Reporting — Save & Sync Later</span>
                  <span className="cs2-pill cs2-pill-amber">{offlineQueue.length} Queued</span>
                </h2>
                <p className="cs2-card-sub">Capture civic issues even with zero internet; sync them into live tokens once online</p>
                <form onSubmit={handleSaveOffline} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <select className="cs2-select" value={offlineDraft.issueType} onChange={(e) => setOfflineDraft({ ...offlineDraft, issueType: e.target.value })}>
                      <option value="garbage">🗑️ Garbage</option>
                      <option value="pothole">🕳️ Pothole</option>
                      <option value="water_leak">💧 Water Leak</option>
                      <option value="streetlight">💡 Streetlight</option>
                      <option value="open_drain">🚰 Open Drain</option>
                    </select>
                    <input className="cs2-input" placeholder="Street / Area" value={offlineDraft.streetName} onChange={(e) => setOfflineDraft({ ...offlineDraft, streetName: e.target.value })} />
                  </div>
                  <input className="cs2-input" placeholder="Issue Title (e.g. Garbage dump near school)" value={offlineDraft.title} onChange={(e) => setOfflineDraft({ ...offlineDraft, title: e.target.value })} required />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button type="submit" className="cs2-btn cs2-btn-primary">💾 Save Offline Draft</button>
                    <button type="button" className="cs2-btn cs2-btn-green" disabled={offlineQueue.length === 0} onClick={handleSyncOffline}>
                      🔄 Sync All Now ({offlineQueue.length})
                    </button>
                  </div>
                </form>
                {offlineQueue.length > 0 && (
                  <div style={{ marginTop: 10 }}>
                    {offlineQueue.map((q) => (
                      <div key={q.offlineId} className="cs2-list-row" style={{ fontSize: 12 }}>
                        <strong>{q.title}</strong> • {q.location?.streetName} (Saved offline)
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 6. QR Asset Reporting */}
              <div className="cs2-card">
                <h2 className="cs2-card-title">
                  <span>📱 6. QR Asset Reporting (Poles, Bins, Drains)</span>
                  <span className="cs2-pill cs2-pill-cyan">{selectedAsset.code}</span>
                </h2>
                <p className="cs2-card-sub">Scan or pick any city infrastructure QR tag to report issues in 1 tap</p>
                <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ background: '#fff', padding: 10, borderRadius: 10 }}>
                    <QRCodeCanvas value={`${window.location.origin}/report-issue?asset=${selectedAsset.code}`} size={106} />
                  </div>
                  <div style={{ flex: 1, minWidth: 200 }}>
                    <select
                      className="cs2-select"
                      value={selectedAsset.code}
                      onChange={(e) => setSelectedAsset(QR_ASSETS.find((a) => a.code === e.target.value) || QR_ASSETS[0])}
                      style={{ marginBottom: 8 }}
                    >
                      {QR_ASSETS.map((a) => (
                        <option key={a.code} value={a.code}>{a.code} — {a.label}</option>
                      ))}
                    </select>
                    <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 10 }}>
                      📍 {selectedAsset.street}, {selectedAsset.area}, {selectedAsset.city}
                    </div>
                    <button className="cs2-btn cs2-btn-green" onClick={() => handleQrRaise(selectedAsset)}>
                      🎫 Report Asset {selectedAsset.code} Now
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="cs2-grid-2">
              {/* 3, 8, 9, 10: Guest Tracking + Complaint Timeline + Resolution Rating + PDF Receipt */}
              <div className="cs2-card">
                <h2 className="cs2-card-title">
                  <span>🔍 3, 8, 9 & 10. Guest Token Tracker, Timeline, Rating & PDF Proof</span>
                </h2>
                <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input className="cs2-input" value={trackCode} onChange={(e) => setTrackCode(e.target.value)} placeholder="Enter Token ID (e.g. CS-GRB-2612-1042)" />
                  <button className="cs2-btn cs2-btn-gold" onClick={() => downloadIssueReceiptPDF(trackedIssue)}>📄 PDF Receipt</button>
                  <button className="cs2-btn cs2-btn-green" onClick={() => handleWhatsAppReport(trackedIssue)}>💬 WhatsApp</button>
                </div>

                {trackedIssue && (
                  <>
                    <div className="cs2-list-row">
                      <div style={{ fontWeight: 800, color: '#38bdf8' }}>🎫 {trackedIssue.tokenId} — {getCategoryMeta(trackedIssue.issueType).icon} {getCategoryMeta(trackedIssue.issueType).label}</div>
                      <div style={{ fontSize: 13, marginTop: 4 }}>{trackedIssue.title}</div>
                    </div>

                    {/* 8. Complaint Timeline */}
                    <div style={{ margin: '12px 0' }}>
                      {buildComplaintTimeline(trackedIssue).map((st, idx) => (
                        <div key={idx} style={{ display: 'flex', gap: 10, marginBottom: 8, fontSize: 12.5 }}>
                          <span>{st.done ? '✅' : '⏳'}</span>
                          <div>
                            <strong style={{ color: st.done ? '#34d399' : '#fbbf24' }}>{st.step}</strong>
                            <div style={{ color: '#94a3b8', fontSize: 11.5 }}>{st.detail} • {st.time}</div>
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* 9. Resolution Rating */}
                    <div className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <span style={{ fontSize: 12.5, fontWeight: 700 }}>⭐ Rate Service Quality:</span>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <button
                            key={star}
                            type="button"
                            className="cs2-btn"
                            style={{ padding: '4px 9px', background: (ratings[trackedIssue.tokenId]?.stars || 0) >= star ? '#f59e0b' : '#1e293b', color: (ratings[trackedIssue.tokenId]?.stars || 0) >= star ? '#0f172a' : '#fff' }}
                            onClick={() => {
                              setRatings(rateIssueResolution(trackedIssue.tokenId, star));
                              showToast(`⭐ Rated ${trackedIssue.tokenId}: ${star}/5 stars!`);
                            }}
                          >
                            ★
                          </button>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* 2, 4, 5, 7: Street Watchlist + SMS/WhatsApp + One-Tap Repeat */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="cs2-card">
                  <h2 className="cs2-card-title"><span>👁️ 7. My Street Watchlist</span></h2>
                  <p className="cs2-card-sub">Follow chosen streets to receive alerts whenever civic issues occur there</p>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                    <input className="cs2-input" placeholder="Add street (e.g. Labbipet, Patamata)" value={newWatchStreet} onChange={(e) => setNewWatchStreet(e.target.value)} />
                    <button
                      className="cs2-btn cs2-btn-primary"
                      onClick={() => {
                        if (!newWatchStreet.trim()) return;
                        setWatchlist(toggleWatchedStreet(newWatchStreet));
                        setNewWatchStreet('');
                        showToast('👁️ Street added to your Watchlist!');
                      }}
                    >
                      + Watch
                    </button>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {watchlist.map((st) => (
                      <button
                        key={st}
                        className="cs2-btn"
                        onClick={() => setWatchlist(toggleWatchedStreet(st))}
                        title="Click to remove"
                      >
                        📍 {st} ✕
                      </button>
                    ))}
                  </div>
                </div>

                <div className="cs2-card">
                  <h2 className="cs2-card-title"><span>📲 4 & 5. WhatsApp & SMS Status Updates</span></h2>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                    <input
                      className="cs2-input"
                      placeholder="Mobile number for SMS alerts (+91...)"
                      value={smsPrefs.phone}
                      onChange={(e) => setSmsPrefs(saveSmsPrefs({ ...smsPrefs, phone: e.target.value }))}
                    />
                    <button className="cs2-btn cs2-btn-green" onClick={() => showToast(`📩 SMS alert preferences saved for ${smsPrefs.phone || 'your phone'}!`)}>
                      Save SMS
                    </button>
                  </div>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 10 }}>
                    2. One-Tap Repeat Report for recurring issues:
                  </div>
                  {issues.slice(0, 2).map((iss) => (
                    <div key={iss._id} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 12 }}>{getCategoryMeta(iss.issueType).icon} {iss.title}</span>
                      <button className="cs2-btn cs2-btn-gold" onClick={() => handleRepeatReport(iss)}>🔁 Repeat</button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </>
        )}

        {/* ================= TAB 3: OFFICIALS & FIELD TEAMS (11-20) ================= */}
        {activeTab === 'field' && (
          <>
            <div className="cs2-grid-2">
              {/* 11, 12, 13, 17: Field Officer View + Geofenced Check-in + Repair Checklists + Dept Transfer */}
              <div className="cs2-card">
                <h2 className="cs2-card-title">
                  <span>👷 11–13 & 17. Field Officer Task, Geofence & Checklist</span>
                </h2>
                <select
                  className="cs2-select"
                  value={selectedFieldIssueId}
                  onChange={(e) => setSelectedFieldIssueId(e.target.value)}
                  style={{ marginBottom: 12 }}
                >
                  {issues.slice(0, 12).map((i) => (
                    <option key={i._id} value={i._id}>
                      {i.tokenId} — {getCategoryMeta(i.issueType).label} ({i.location?.area})
                    </option>
                  ))}
                </select>

                {activeFieldIssue && (
                  <>
                    <div className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                      <div>
                        <strong>{activeFieldIssue.title}</strong>
                        <div style={{ fontSize: 12, color: '#94a3b8' }}>📍 {activeFieldIssue.location?.streetName}, {activeFieldIssue.location?.area}</div>
                      </div>
                      <button className="cs2-btn cs2-btn-green" onClick={() => handleGeofenceCheckIn(activeFieldIssue._id)}>
                        {fieldOps.checkIns[activeFieldIssue._id] ? `✅ Checked In (${fieldOps.checkIns[activeFieldIssue._id].time})` : '📍 Geofenced Check-In'}
                      </button>
                    </div>

                    <div style={{ fontWeight: 700, fontSize: 13, margin: '10px 0 6px' }}>🔧 Step-by-Step Repair Checklist:</div>
                    {activeChecklist.map((step, idx) => {
                      const checked = Boolean(fieldOps.checklists[activeFieldIssue._id]?.[idx]);
                      return (
                        <label key={idx} className="cs2-list-row" style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', fontSize: 13 }}>
                          <input type="checkbox" checked={checked} onChange={() => handleToggleChecklist(activeFieldIssue._id, idx)} />
                          <span style={{ textDecoration: checked ? 'line-through' : 'none', color: checked ? '#34d399' : '#f8fafc' }}>{step}</span>
                        </label>
                      );
                    })}

                    <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid rgba(148,163,184,0.18)' }}>
                      <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>🔀 17. Department Transfer:</div>
                      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                        <select className="cs2-select" style={{ flex: 1 }} value={transferDept} onChange={(e) => setTransferDept(e.target.value)}>
                          <option>Sanitation & Waste Management</option>
                          <option>Roads & Highways</option>
                          <option>Water Supply Board</option>
                          <option>Electrical & Street Lighting</option>
                          <option>Drainage & Sewerage</option>
                        </select>
                        <input className="cs2-input" style={{ flex: 1 }} placeholder="Transfer reason" value={transferReason} onChange={(e) => setTransferReason(e.target.value)} />
                        <button className="cs2-btn cs2-btn-primary" onClick={handleTransferDept}>Transfer</button>
                      </div>
                    </div>
                  </>
                )}
              </div>

              {/* 14, 18, 19, 20: Material Request + Bulk Update + Shift Handover + Scheduled Reports */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div className="cs2-card">
                  <h2 className="cs2-card-title">
                    <span>📦 14. Repair Material Request & 20. Scheduled Reports</span>
                    <button className="cs2-btn cs2-btn-gold" onClick={handleExportWeeklyWardSummary}>📅 Weekly Ward Summary</button>
                  </h2>
                  <form onSubmit={handleAddMaterial} style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                    <input className="cs2-input" style={{ flex: 2 }} placeholder="Material (e.g. Asphalt Bags, LED Lamps)" value={matForm.item} onChange={(e) => setMatForm({ ...matForm, item: e.target.value })} required />
                    <input className="cs2-input" style={{ width: 70 }} type="number" min="1" value={matForm.qty} onChange={(e) => setMatForm({ ...matForm, qty: Number(e.target.value) })} />
                    <button type="submit" className="cs2-btn cs2-btn-primary">Request</button>
                  </form>
                  {fieldOps.materialRequests.slice(0, 3).map((m) => (
                    <div key={m.id} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <span><strong>{m.item}</strong> × {m.qty} ({m.ward})</span>
                      <span className="cs2-pill cs2-pill-cyan">{m.status}</span>
                    </div>
                  ))}
                </div>

                <div className="cs2-card">
                  <h2 className="cs2-card-title"><span>📋 18. Bulk Case Update</span></h2>
                  <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                    <select className="cs2-select" value={bulkStatus} onChange={(e) => setBulkStatus(e.target.value)}>
                      <option value="in_progress">Mark In Progress</option>
                      <option value="resolved">Mark Resolved</option>
                      <option value="reported">Reopen Reported</option>
                    </select>
                    <button className="cs2-btn cs2-btn-green" onClick={handleBulkUpdate}>Apply ({bulkSelected.length})</button>
                  </div>
                  {issues.slice(0, 4).map((i) => (
                    <label key={i._id} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, cursor: 'pointer' }}>
                      <span>
                        <input
                          type="checkbox"
                          checked={bulkSelected.includes(i._id)}
                          onChange={() =>
                            setBulkSelected((prev) => (prev.includes(i._id) ? prev.filter((x) => x !== i._id) : [...prev, i._id]))
                          }
                          style={{ marginRight: 8 }}
                        />
                        <code>{i.tokenId}</code> — {i.title}
                      </span>
                      <span className="cs2-pill cs2-pill-amber">{i.status}</span>
                    </label>
                  ))}
                </div>
              </div>
            </div>

            {/* 15, 16, 19: Contractor Tracking, Warranty Tracker & Shift Handover */}
            <div className="cs2-grid-2">
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>🏗️ 15 & 16. Contractor Tracking & Warranty Tracker</span></h2>
                {fieldOps.contractors.map((c) => (
                  <div key={c.id} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <div>
                      <strong>{c.name}</strong> <span style={{ fontSize: 12, color: '#94a3b8' }}>({c.domain})</span>
                      <div style={{ fontSize: 11.5, color: '#cbd5e1' }}>Active Jobs: {c.activeJobs} • Warranty Until: <strong>{c.warrantyExpiry}</strong></div>
                    </div>
                    <span className={`cs2-pill ${c.slaScore >= 90 ? 'cs2-pill-green' : 'cs2-pill-amber'}`}>SLA {c.slaScore}% • {c.status}</span>
                  </div>
                ))}
              </div>

              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>🔄 19. Shift Handover Notes</span></h2>
                <form onSubmit={handleAddHandover} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input className="cs2-input" placeholder="Pass pending task notes to next shift..." value={handoverNote} onChange={(e) => setHandoverNote(e.target.value)} />
                  <button type="submit" className="cs2-btn cs2-btn-primary">Post</button>
                </form>
                {fieldOps.handoverNotes.map((n) => (
                  <div key={n.id} className="cs2-list-row" style={{ fontSize: 12.5 }}>
                    <div style={{ fontWeight: 700, color: '#38bdf8' }}>{n.shift} • {n.author} <span style={{ color: '#64748b', fontWeight: 400 }}>({n.time})</span></div>
                    <div style={{ marginTop: 4, color: '#e2e8f0' }}>{n.note}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ================= TAB 4: AI & ANALYTICS (21-30) ================= */}
        {activeTab === 'ai' && (
          <>
            <div className="cs2-grid-2">
              {/* 26 & 27: Auto Translation + Complaint Summarizer */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>🌐 26 & 27. Auto-Translator & Complaint Summarizer</span></h2>
                <div style={{ display: 'flex', gap: 8, marginBottom: 8 }}>
                  <select className="cs2-select" value={aiInputCat} onChange={(e) => setAiInputCat(e.target.value)}>
                    <option value="garbage">🗑️ Garbage</option>
                    <option value="pothole">🕳️ Pothole</option>
                    <option value="water_leak">💧 Water Leak</option>
                    <option value="streetlight">💡 Streetlight</option>
                    <option value="open_drain">🚰 Open Drain</option>
                  </select>
                  <select className="cs2-select" value={aiLang} onChange={(e) => setAiLang(e.target.value)}>
                    {SUPPORTED_LANGUAGES.map((l) => (
                      <option key={l.code} value={l.code}>{l.native} ({l.name})</option>
                    ))}
                  </select>
                </div>
                <textarea className="cs2-textarea" rows={3} value={aiInputText} onChange={(e) => setAiInputText(e.target.value)} />
                <div className="cs2-list-row" style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#38bdf8', marginBottom: 4 }}>✨ AI BULLET SUMMARY</div>
                  <ul style={{ margin: '0 0 0 18px', padding: 0, fontSize: 12.5, lineHeight: 1.55 }}>
                    {summarizeComplaint(aiInputText, aiInputCat).map((pt, i) => <li key={i}>{pt}</li>)}
                  </ul>
                </div>
                <div className="cs2-list-row" style={{ marginBottom: 0 }}>
                  <div style={{ fontSize: 11, fontWeight: 800, color: '#34d399', marginBottom: 4 }}>🗣️ AUTO TRANSLATION ({aiLang.toUpperCase()})</div>
                  <div style={{ fontSize: 12.5 }}>{translateComplaintText(aiInputText, aiLang, aiInputCat)}</div>
                </div>
              </div>

              {/* 29. Seasonal Trend Forecast */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>📈 29. Seasonal Trend Forecast (Next 6 Months)</span></h2>
                <p className="cs2-card-sub">Predicts monsoon pothole/drainage surges & festive waste spikes for proactive staffing</p>
                <div style={{ height: 270 }}>
                  <Line
                    data={seasonalForecastData}
                    options={{
                      responsive: true,
                      maintainAspectRatio: false,
                      plugins: { legend: { labels: { color: '#e2e8f0', boxWidth: 10 } } },
                      scales: {
                        x: { ticks: { color: '#94a3b8' }, grid: { display: false } },
                        y: { ticks: { color: '#94a3b8' }, grid: { color: 'rgba(148,163,184,0.12)' } },
                      },
                    }}
                  />
                </div>
              </div>
            </div>

            <div className="cs2-grid-3">
              {/* 21-25 Active Computer Vision Suite */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>🔬 21–25. Active Vision Engines</span></h2>
                <p className="cs2-card-sub">All 5 CV checks run automatically inside Report Issue:</p>
                {[
                  ['21. Blurry Photo Detector', 'Laplacian variance sharpness filter'],
                  ['22. Multiple Issue Detection', 'Detects secondary issues in same photo'],
                  ['23. Pothole Size Estimate', 'Computes cm × cm & m² damage area'],
                  ['24. Garbage Fill Level', 'Estimates waste pile/bin fill %'],
                  ['25. Reused Image Check', '64-bit perceptual hash blocks duplicate photos'],
                ].map(([t, d]) => (
                  <div key={t} className="cs2-list-row" style={{ fontSize: 12 }}>
                    <strong style={{ color: '#34d399' }}>✅ {t}</strong>
                    <div style={{ color: '#94a3b8' }}>{d}</div>
                  </div>
                ))}
              </div>

              {/* 28. Repeat Location Finder */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>📍 28. Repeat Location Finder</span></h2>
                <p className="cs2-card-sub">Identifies chronic streets with recurring civic failures</p>
                {repeatLocations.map(([loc, cnt], i) => (
                  <div key={loc} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12.5 }}>
                    <span><strong>#{i + 1}</strong> {loc}</span>
                    <span className="cs2-pill cs2-pill-red">{cnt} reports</span>
                  </div>
                ))}
              </div>

              {/* 30. AI Correction Feedback */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>🎯 30. AI Correction Feedback Loop</span></h2>
                <p className="cs2-card-sub">Continuously improves classification accuracy from citizen & officer feedback</p>
                <div style={{ fontSize: 30, fontWeight: 900, color: '#34d399', marginBottom: 6 }}>
                  {Math.round((aiFeedback.helpful / Math.max(1, aiFeedback.helpful + aiFeedback.corrected)) * 100)}% Accuracy
                </div>
                <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 14 }}>
                  {aiFeedback.helpful} Confirmed Accurate • {aiFeedback.corrected} User Corrections Logged
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="cs2-btn cs2-btn-green"
                    onClick={() => {
                      setAiFeedback(submitAiFeedback({ tokenId: 'MODEL-CHECK', predicted: 'garbage', actual: 'garbage', isAccurate: true }));
                      showToast('👍 Logged positive AI classification confirmation!');
                    }}
                  >
                    👍 Accurate Match
                  </button>
                  <button
                    className="cs2-btn cs2-btn-gold"
                    onClick={() => {
                      setAiFeedback(submitAiFeedback({ tokenId: 'MODEL-CHECK', predicted: 'other', actual: 'garbage', isAccurate: false }));
                      showToast('📝 Logged AI correction to improve future predictions!');
                    }}
                  >
                    ✏️ Log Correction
                  </button>
                </div>
              </div>
            </div>
          </>
        )}

        {/* ================= TAB 5: CYBERSECURITY & TRUST (31-40) ================= */}
        {activeTab === 'security' && (
          <>
            <div className="cs2-grid-2">
              {/* 31, 32, 33: New Device Alert + Session Manager + Login Lockout */}
              <div className="cs2-card">
                <h2 className="cs2-card-title">
                  <span>🔐 31–33. Sessions, New Device Alerts & Login Lockout</span>
                  <span className="cs2-pill cs2-pill-green">Protected</span>
                </h2>
                <div className="cs2-list-row" style={{ fontSize: 12.5 }}>
                  <strong>33. Brute-Force Login Lockout:</strong>{' '}
                  {lockoutState.lockedUntil > Date.now()
                    ? <span style={{ color: '#f87171' }}>LOCKED</span>
                    : <span style={{ color: '#34d399' }}>Active (0/5 failed attempts • Auto-locks after 5 tries)</span>}
                </div>
                <div style={{ fontWeight: 700, fontSize: 13, margin: '10px 0 6px' }}>32. Active Device Sessions:</div>
                {secState.sessions.map((s) => (
                  <div key={s.id} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ fontSize: 12.5 }}>
                      <strong>{s.device}</strong>
                      <div style={{ color: '#94a3b8', fontSize: 11.5 }}>{s.location} • {s.lastSeen}</div>
                    </div>
                    {s.id !== 'SES-CURRENT' ? (
                      <button className="cs2-btn cs2-btn-danger" onClick={() => handleSignOutSession(s.id)}>Sign Out</button>
                    ) : (
                      <span className="cs2-pill cs2-pill-green">This Device</span>
                    )}
                  </div>
                ))}
              </div>

              {/* 34, 35, 36: Photo Metadata Removal + Consent Centre + Account Data Deletion */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>🛡️ 34–36. Privacy, Metadata Removal & Consent Centre</span></h2>
                {[
                  ['stripMetadataOnUpload', '34. Strip Hidden EXIF/GPS Metadata Before Upload (Privacy Shield)'],
                  ['sharePublicLeaderboard', 'Display My Citizen ID on Public Leaderboard'],
                  ['gpsPreciseLocation', 'Allow High-Accuracy GPS Tagging for Issue Maps'],
                  ['smsWhatsappAlerts', 'Receive SMS & WhatsApp Status Notifications'],
                  ['aiModelImprovement', 'Allow Anonymized Photos to Improve Civic AI'],
                ].map(([key, label]) => (
                  <label key={key} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', fontSize: 12.5 }}>
                    <span>{label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(consent[key])}
                      onChange={() => {
                        const next = saveConsentPrefs({ ...consent, [key]: !consent[key] });
                        setConsent(next);
                        showToast('🛡️ Privacy consent preference updated');
                      }}
                    />
                  </label>
                ))}
                <button className="cs2-btn cs2-btn-danger" onClick={handleWipeLocalData}>
                  🗑️ 36. Delete My Local Account Data
                </button>
              </div>
            </div>

            <div className="cs2-grid-2">
              {/* 37 & 38: Evidence Integrity SHA-256 Hash + Two-Person Approval */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>🔏 37. Evidence Integrity Hash (SHA-256) & 38. Dual Approval</span></h2>
                <p className="cs2-card-sub">Verify any photo file's cryptographic SHA-256 fingerprint to prove zero tampering</p>
                <input type="file" accept="image/*" onChange={handleVerifyHashFile} style={{ marginBottom: 10 }} />
                {verifiedHash && (
                  <div className="cs2-list-row" style={{ fontFamily: 'monospace', fontSize: 11.5, wordBreak: 'break-all', color: '#38bdf8' }}>
                    {verifiedHash}
                  </div>
                )}
                <div style={{ fontWeight: 700, fontSize: 13, margin: '12px 0 6px' }}>👥 38. Two-Person Approval Queue (Sensitive Admin Actions):</div>
                {secState.approvals.map((a) => (
                  <div key={a.id} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ fontSize: 12 }}>
                      <strong>{a.action}</strong>
                      <div style={{ color: '#94a3b8' }}>Requested by {a.requestedBy} • {a.status}</div>
                    </div>
                    {!a.approver2 ? (
                      <button className="cs2-btn cs2-btn-green" onClick={() => handleDualApprove(a.id)}>Co-Approve</button>
                    ) : (
                      <span className="cs2-pill cs2-pill-green">Approved</span>
                    )}
                  </div>
                ))}
              </div>

              {/* 39 & 40: Secret & Dependency Scan + Security Dashboard */}
              <div className="cs2-card">
                <h2 className="cs2-card-title">
                  <span>📡 39 & 40. Security Posture & Live Threat Audit Log</span>
                  <span className="cs2-pill cs2-pill-green">Score: 96/100</span>
                </h2>
                <div className="cs2-list-row" style={{ fontSize: 12 }}>
                  ✅ JWT Auth Guard • ✅ Anti-AI EXIF/C2PA Scanner • ✅ Metadata Stripping • ✅ SHA-256 Tamper Hash • ✅ Login Lockout (5 tries)
                </div>
                {secState.auditLog.slice(0, 5).map((log) => (
                  <div key={log.id} className="cs2-list-row" style={{ fontSize: 12 }}>
                    <strong style={{ color: '#38bdf8' }}>{log.event}</strong> <span style={{ color: '#64748b' }}>({log.time})</span>
                    <div style={{ color: '#cbd5e1' }}>{log.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* ================= TAB 6: COMMUNITY, ACCESSIBILITY & IoT (41-50) ================= */}
        {activeTab === 'iot' && (
          <>
            <div className="cs2-grid-2">
              {/* 41-43 Accessibility + 44 Volunteer Drives */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>♿ 41–43. Accessibility & 44. Volunteer Clean-Up Drives</span></h2>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
                  <button
                    className={`cs2-btn ${a11y.largeText ? 'cs2-btn-green' : ''}`}
                    onClick={() => setA11y(saveAccessibilityPrefs({ ...a11y, largeText: !a11y.largeText }))}
                  >
                    🔠 Large Text: {a11y.largeText ? 'ON' : 'OFF'}
                  </button>
                  <button
                    className={`cs2-btn ${a11y.highContrast ? 'cs2-btn-gold' : ''}`}
                    onClick={() => setA11y(saveAccessibilityPrefs({ ...a11y, highContrast: !a11y.highContrast }))}
                  >
                    ◐ High Contrast: {a11y.highContrast ? 'ON' : 'OFF'}
                  </button>
                  <button
                    className="cs2-btn cs2-btn-primary"
                    onClick={() => speakAloud('CivicSense 2.0 Smart City Portal is active. 2 smart bins require waste clearance and 1 stormwater drain is under flood warning.')}
                  >
                    🔊 43. Read-Aloud City Status
                  </button>
                </div>

                <form onSubmit={handleCreateDrive} style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                  <input className="cs2-input" placeholder="Organize a new clean-up drive..." value={newDrive.title} onChange={(e) => setNewDrive({ ...newDrive, title: e.target.value })} />
                  <button type="submit" className="cs2-btn cs2-btn-green">+ Create</button>
                </form>

                {communityIoT.volunteerDrives.map((d) => (
                  <div key={d.id} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div style={{ fontSize: 12.5 }}>
                      <strong>{d.title}</strong>
                      <div style={{ color: '#94a3b8', fontSize: 11.5 }}>{d.date} • {d.ward} • {d.volunteers} volunteers</div>
                    </div>
                    <button className={`cs2-btn ${d.joined ? 'cs2-btn-green' : 'cs2-btn-primary'}`} onClick={() => handleJoinDrive(d.id)}>
                      {d.joined ? '✓ Joined' : 'Join Drive'}
                    </button>
                  </div>
                ))}
              </div>

              {/* 45 & 46: Public Transparency & School Civic Challenge */}
              <div className="cs2-card">
                <h2 className="cs2-card-title">
                  <span>🏫 45 & 46. School Civic Challenge & Public Transparency</span>
                  <button className="cs2-btn cs2-btn-primary" onClick={() => navigate('/transparency')}>Open Public Page</button>
                </h2>
                <p className="cs2-card-sub">Student eco-clubs earning civic points for verified neighborhood reports</p>
                {communityIoT.schoolChallenges.map((s, idx) => (
                  <div key={s.id} className="cs2-list-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <strong>#{idx + 1} {s.school}</strong>
                      <div style={{ fontSize: 11.5, color: '#94a3b8' }}>{s.students} students • {s.reportsVerified} verified reports • {s.badge}</div>
                    </div>
                    <span className="cs2-pill cs2-pill-green">{s.points} pts</span>
                  </div>
                ))}
              </div>
            </div>

            {/* 47-50: IoT Smart Bin, Drain Water Level, ESP32-S3 Camera & Device Health */}
            <div className="cs2-grid-3">
              {/* 48. Smart Bin Sensor */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>🗑️ 48. Smart Bin Ultrasonic Sensors</span></h2>
                {communityIoT.smartBins.map((bin) => (
                  <div key={bin.id} className="cs2-list-row">
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                      <strong>{bin.id} — {bin.location}</strong>
                      <span className={`cs2-pill ${bin.fillLevel >= 80 ? 'cs2-pill-red' : 'cs2-pill-green'}`}>{bin.fillLevel}% Full</span>
                    </div>
                    <div className="cs2-meter">
                      <div className="cs2-meter-fill" style={{ width: `${bin.fillLevel}%`, background: bin.fillLevel >= 80 ? '#ef4444' : bin.fillLevel >= 60 ? '#f59e0b' : '#10b981' }} />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, fontSize: 11, color: '#94a3b8' }}>
                      <span>🔋 {bin.battery}% • 📶 {bin.signal} dBm</span>
                      {bin.fillLevel >= 80 && (
                        <button
                          className="cs2-btn cs2-btn-gold"
                          style={{ padding: '4px 8px', fontSize: 11 }}
                          onClick={() => handleIoTAutoRaise(bin, 'garbage', `Smart Bin Overflow: ${bin.id} (${bin.fillLevel}% Full)`, `Ultrasonic smart bin sensor ${bin.id} at ${bin.location} reached ${bin.fillLevel}% capacity. Immediate collection triggered.`)}
                        >
                          🚨 Auto-Raise Token
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* 49. Drain Water Level Sensor */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>🚰 49. Drain Water Level Sensors</span></h2>
                {communityIoT.drainSensors.map((d) => {
                  const pct = Math.min(100, Math.round((d.waterLevelCm / 100) * 100));
                  const alert = d.waterLevelCm >= d.thresholdCm;
                  return (
                    <div key={d.id} className="cs2-list-row">
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                        <strong>{d.id} — {d.location}</strong>
                        <span className={`cs2-pill ${alert ? 'cs2-pill-red' : 'cs2-pill-cyan'}`}>{d.waterLevelCm} cm</span>
                      </div>
                      <div className="cs2-meter">
                        <div className="cs2-meter-fill" style={{ width: `${pct}%`, background: alert ? '#ef4444' : '#38bdf8' }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, fontSize: 11, color: '#94a3b8' }}>
                        <span>Threshold: {d.thresholdCm}cm • 🔋 {d.battery}%</span>
                        {alert && (
                          <button
                            className="cs2-btn cs2-btn-danger"
                            style={{ padding: '4px 8px', fontSize: 11 }}
                            onClick={() => handleIoTAutoRaise(d, 'open_drain', `Flood Drain Alert: ${d.id} (${d.waterLevelCm}cm)`, `Drain sensor ${d.id} at ${d.location} exceeded ${d.thresholdCm}cm flood threshold.`)}
                          >
                            🚨 Raise Alert
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 47 & 50. ESP32-S3 Camera Node & Device Health Monitor */}
              <div className="cs2-card">
                <h2 className="cs2-card-title"><span>📷 47 & 50. ESP32-S3 Edge Nodes & Health</span></h2>
                {communityIoT.cameraNodes.map((cam) => (
                  <div key={cam.id} className="cs2-list-row" style={{ fontSize: 12 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                      <strong>{cam.id}</strong>
                      <span className="cs2-pill cs2-pill-green">● {cam.status}</span>
                    </div>
                    <div style={{ color: '#cbd5e1' }}>📍 {cam.location}</div>
                    <div style={{ color: '#38bdf8', marginTop: 2 }}>🤖 Last AI Edge Hit: {cam.lastDetection}</div>
                    <div style={{ color: '#94a3b8', fontSize: 11, marginTop: 4 }}>
                      ⚡ {cam.fps} FPS • 🌡️ {cam.tempC}°C • 🔋 {cam.battery}% • Uptime {cam.uptime}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default CivicSense2Hub;
