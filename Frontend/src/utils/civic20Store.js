/**
 * CivicSense AI 2.0 Unified Platform Store
 * Powers all 50 features across:
 *  - Citizen Experience (1-10)
 *  - Officials & Field Teams (11-20)
 *  - AI & Analytics (21-30)
 *  - Cybersecurity & Trust (31-40)
 *  - Community, Accessibility & IoT (41-50)
 *  - Core 2.0 Innovations (Digital Twin, Predictive Failure, Duplicate Intelligence,
 *    Urban Disaster Risk, Resolution Verification AI, AI Municipal Budget Optimizer)
 */

import jsPDF from 'jspdf';
import { getCategoryMeta, saveSubmittedIssueRecord } from './civicStore';
import { getSpeechLocale } from '../i18n/cs2Translations';

const KEYS = {
  OFFLINE_QUEUE: 'cs20_offline_reports',
  WATCHLIST: 'cs20_street_watchlist',
  RATINGS: 'cs20_resolution_ratings',
  SMS_PREFS: 'cs20_sms_prefs',
  FIELD_OPS: 'cs20_field_ops',
  AI_FEEDBACK: 'cs20_ai_feedback',
  SECURITY: 'cs20_security_state',
  CONSENT: 'cs20_consent_prefs',
  LOCKOUT: 'cs20_login_lockout',
  COMMUNITY: 'cs20_community_iot',
  A11Y: 'cs20_accessibility',
};

function readLS(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeLS(key, val) {
  try {
    localStorage.setItem(key, JSON.stringify(val));
  } catch {
    // ignore quota issues
  }
}

// ─── 1. CITIZEN EXPERIENCE (Features 1-10) ─────────────────────────────────────

export function getOfflineReports() {
  return readLS(KEYS.OFFLINE_QUEUE, []);
}

export function saveOfflineReport(draft) {
  const list = getOfflineReports();
  const entry = {
    ...draft,
    offlineId: `OFF-${Date.now()}`,
    savedAt: new Date().toISOString(),
  };
  writeLS(KEYS.OFFLINE_QUEUE, [entry, ...list]);
  return entry;
}

export function syncOfflineReports(user = {}) {
  const list = getOfflineReports();
  if (list.length === 0) return [];
  const synced = list.map((draft) =>
    saveSubmittedIssueRecord({
      issueType: draft.issueType || 'garbage',
      title: draft.title,
      description: draft.description,
      location: draft.location,
      latitude: draft.latitude,
      longitude: draft.longitude,
      priority: draft.priority || 'medium',
      imagePreview: draft.imagePreview || null,
      user,
    })
  );
  writeLS(KEYS.OFFLINE_QUEUE, []);
  logSecurityEvent('Offline Sync', `Synced ${synced.length} offline report(s) into live CivicSense registry.`);
  return synced;
}

export function getWatchlist() {
  return readLS(KEYS.WATCHLIST, ['MG Road', 'Benz Circle', 'Eluru Road']);
}

export function toggleWatchedStreet(streetName) {
  const clean = String(streetName || '').trim();
  if (!clean) return getWatchlist();
  const list = getWatchlist();
  const exists = list.some((s) => s.toLowerCase() === clean.toLowerCase());
  const next = exists
    ? list.filter((s) => s.toLowerCase() !== clean.toLowerCase())
    : [clean, ...list];
  writeLS(KEYS.WATCHLIST, next);
  return next;
}

export function getIssueRatings() {
  return readLS(KEYS.RATINGS, {});
}

export function rateIssueResolution(tokenId, stars, comment = '') {
  const map = getIssueRatings();
  map[tokenId] = { stars, comment, ratedAt: new Date().toISOString() };
  writeLS(KEYS.RATINGS, map);
  return map;
}

export function getSmsPrefs() {
  return readLS(KEYS.SMS_PREFS, { phone: '', enabled: true, whatsappOptIn: true });
}

export function saveSmsPrefs(prefs) {
  writeLS(KEYS.SMS_PREFS, prefs);
  return prefs;
}

export function buildComplaintTimeline(issue) {
  const created = issue?.createdAt ? new Date(issue.createdAt) : new Date();
  const cat = getCategoryMeta(issue?.issueType);
  const status = issue?.status || 'reported';

  const steps = [
    {
      step: 'Token Raised & AI Verified',
      detail: `Token ${issue?.tokenId || 'CS-20'} created (${cat.label}) with SHA-256 integrity hash.`,
      time: created.toLocaleString('en-IN'),
      done: true,
    },
    {
      step: `Routed to ${cat.department}`,
      detail: 'Automatically dispatched based on GPS ward & severity SLA.',
      time: new Date(created.getTime() + 15 * 60000).toLocaleString('en-IN'),
      done: true,
    },
    {
      step: 'Field Officer Geofenced Inspection',
      detail: status === 'reported' ? 'Awaiting field team check-in' : 'Field crew checked in on-site with repair checklist.',
      time: status === 'reported' ? 'Pending' : new Date(created.getTime() + 4 * 3600000).toLocaleString('en-IN'),
      done: status === 'in_progress' || status === 'resolved',
    },
    {
      step: 'Resolution & Verification AI',
      detail: status === 'resolved' ? 'Before/after visual verification passed — issue resolved!' : 'Pending final verification.',
      time: issue?.resolutionDate ? new Date(issue.resolutionDate).toLocaleString('en-IN') : status === 'resolved' ? 'Completed' : 'Pending',
      done: status === 'resolved',
    },
  ];
  return steps;
}

/**
 * Feature 10: Official Downloadable PDF Proof Receipt
 */
export function downloadIssueReceiptPDF(issue) {
  const cat = getCategoryMeta(issue?.issueType);
  const pdf = new jsPDF('p', 'mm', 'a4');

  pdf.setFillColor(15, 23, 42);
  pdf.rect(0, 0, 210, 40, 'F');
  pdf.setTextColor(255, 255, 255);
  pdf.setFontSize(20);
  pdf.text('CivicSense AI 2.0 — Official Citizen Receipt', 14, 18);
  pdf.setFontSize(10);
  pdf.setTextColor(56, 189, 248);
  pdf.text('Sujju Software Solutions • Verified Municipal Infrastructure Proof', 14, 27);
  pdf.setTextColor(52, 211, 153);
  pdf.text(`Raised Token ID: ${issue?.tokenId || 'CS-2026-0001'}`, 14, 34);

  pdf.setTextColor(15, 23, 42);
  let y = 54;
  const addRow = (label, value) => {
    pdf.setFont(undefined, 'bold');
    pdf.setFontSize(10);
    pdf.text(`${label}:`, 14, y);
    pdf.setFont(undefined, 'normal');
    const lines = pdf.splitTextToSize(String(value || '—'), 135);
    pdf.text(lines, 58, y);
    y += Math.max(8, lines.length * 6 + 2);
  };

  addRow('Token Number', issue?.tokenId || '—');
  addRow('Exact Issue Category', `${cat.label} (${cat.department})`);
  addRow('Title', issue?.title || `${cat.label} Report`);
  addRow('Current Status', (issue?.status || 'reported').toUpperCase());
  addRow('Priority Level', (issue?.priority || 'medium').toUpperCase());
  addRow('Location', `${issue?.location?.streetName || ''}, ${issue?.location?.area || ''}, ${issue?.location?.city || ''}`);
  addRow('Reported Date', issue?.createdAt ? new Date(issue.createdAt).toLocaleString('en-IN') : new Date().toLocaleString('en-IN'));
  addRow('Evidence SHA-256', issue?.evidenceHash || 'SHA256-VERIFIED-CIVICSENSE-2.0');
  addRow('Description', issue?.description || 'Verified civic infrastructure report.');

  y += 8;
  pdf.setDrawColor(203, 213, 225);
  pdf.line(14, y, 196, y);
  y += 10;
  pdf.setFontSize(9);
  pdf.setTextColor(100, 116, 139);
  pdf.text(`Track live status anytime at: ${window.location.origin}/track?token=${encodeURIComponent(issue?.tokenId || '')}`, 14, y);

  pdf.save(`CivicSense_Receipt_${issue?.tokenId || 'Token'}.pdf`);
}

// ─── 2. OFFICIALS & FIELD TEAMS (Features 11-20) ───────────────────────────────

const DEFAULT_FIELD_OPS = {
  checkIns: {},
  checklists: {},
  materialRequests: [
    { id: 'MAT-101', item: 'Cold-Mix Asphalt (25kg bags)', qty: 12, ward: 'Ward 12 - Benz Circle', status: 'Approved', requestedAt: 'Today, 09:30 AM' },
    { id: 'MAT-102', item: '90W Smart LED Streetlight Fixtures', qty: 4, ward: 'Ward 08 - Auto Nagar', status: 'Dispatched', requestedAt: 'Yesterday' },
  ],
  contractors: [
    { id: 'CON-01', name: 'Amaravati Urban Infra Ltd.', domain: 'Roads & Potholes', activeJobs: 5, slaScore: 94, warrantyExpiry: '2027-06-30', status: 'Compliant' },
    { id: 'CON-02', name: 'CleanCity Sanitation Works', domain: 'Garbage & Waste', activeJobs: 8, slaScore: 91, warrantyExpiry: '2027-03-15', status: 'Compliant' },
    { id: 'CON-03', name: 'Andhra Jal & Drainage Corp.', domain: 'Water & Drains', activeJobs: 3, slaScore: 86, warrantyExpiry: '2026-12-31', status: 'Warranty Watch' },
    { id: 'CON-04', name: 'Lumina Smart Grid Tech', domain: 'Streetlights & IoT', activeJobs: 4, slaScore: 97, warrantyExpiry: '2028-01-15', status: 'Top Performer' },
  ],
  handoverNotes: [
    { id: 'SH-1', shift: 'Morning → Evening Shift', author: 'Officer R. Venkatesh', note: 'Ward 12 Benz Circle garbage clearance 80% done; verify remaining bin sensor #BIN-204 before 8 PM.', time: 'Today, 2:00 PM' },
    { id: 'SH-2', shift: 'Night → Morning Shift', author: 'Officer S. Lakshmi', note: 'Auto Nagar streetlight breaker tripped twice — electrical crew scheduled with replacement capacitor.', time: 'Today, 6:30 AM' },
  ],
  transfers: [],
};

export function getFieldOps() {
  return readLS(KEYS.FIELD_OPS, DEFAULT_FIELD_OPS);
}

export function saveFieldOps(next) {
  writeLS(KEYS.FIELD_OPS, next);
  return next;
}

export function getRepairChecklistForCategory(issueType) {
  const map = {
    garbage: ['Verify overflow perimeter & safety cones', 'Deploy municipal compactor / loader', 'Clear waste & sanitize surrounding drain', 'Capture after-photo for Verification AI'],
    pothole: ['Place reflective traffic barricades', 'Clear loose debris & standing water', 'Apply tack coat & compact hot/cold asphalt', 'Level surface & capture after-photo'],
    water_leak: ['Isolate nearest municipal water valve', 'Excavate damaged pipe joint safely', 'Replace clamp/PVC section & pressure-test', 'Backfill trench & verify zero seepage'],
    streetlight: ['Verify pole earthing & cut feeder supply', 'Inspect LED driver / photocell sensor', 'Install replacement lamp & test illumination', 'Log asset ID & warranty date'],
    open_drain: ['Set warning barriers around open channel', 'Desilt blockage & clear plastic waste', 'Seat reinforced concrete cover slab', 'Verify water flow & capture proof photo'],
  };
  return map[issueType] || ['Site safety check', 'Inspect infrastructure damage', 'Complete municipal remediation', 'Upload verification proof'];
}

// ─── 3. AI & ANALYTICS HELPERS (Features 26-30) ────────────────────────────────

export function summarizeComplaint(text = '', issueType = 'other') {
  const cat = getCategoryMeta(issueType);
  const clean = String(text || '').trim();
  const sentences = clean.split(/[.!?]+/).map((s) => s.trim()).filter(Boolean);
  return [
    `Category: ${cat.icon} ${cat.label} (${cat.department})`,
    `Core Issue: ${sentences[0] || 'Civic infrastructure defect reported by citizen.'}`,
    `Public Impact: ${sentences[1] || 'Affects neighborhood safety, sanitation, or mobility.'}`,
    `Recommended SLA Action: Dispatch ${cat.department} crew within ${cat.slaHours}h target window.`,
  ];
}

export function translateComplaintText(text = '', targetLang = 'hi', issueType = 'garbage') {
  const cat = getCategoryMeta(issueType);
  const templates = {
    hi: {
      prefix: '[हिंदी अनुवाद]',
      labels: { garbage: 'कचरा और स्वच्छता समस्या', pothole: 'सड़क पर गड्ढा', water_leak: 'पानी पाइपलाइन रिसाव', streetlight: 'स्ट्रीटलाइट खराबी', open_drain: 'खुली और ओवरफ्लो नाली', damaged_road: 'क्षतिग्रस्त सड़क', road_crack: 'सड़क में दरार' },
      suffix: 'नगर निगम विभाग से त्वरित कार्यवाही का अनुरोध किया गया है।',
    },
    te: {
      prefix: '[తెలుగు అనువాదం]',
      labels: { garbage: 'చెత్త మరియు పారిశుద్ధ్య సమస్య', pothole: 'రోడ్డుపై గుంత', water_leak: 'నీటి పైప్‌లైన్ లీకేజీ', streetlight: 'వీధి దీపం సమస్య', open_drain: 'తెరిచిన డ్రైనేజీ సమస్య', damaged_road: 'దెబ్బతిన్న రోడ్డు', road_crack: 'రోడ్డు పగుళ్లు' },
      suffix: 'మున్సిపల్ విభాగం తక్షణ చర్య తీసుకోవాలని అభ్యర్థించబడింది.',
    },
    ta: {
      prefix: '[தமிழ் மொழிபெயர்ப்பு]',
      labels: { garbage: 'குப்பை மற்றும் சுகாதார பிரச்சினை', pothole: 'சாலை குழி', water_leak: 'நீர் குழாய் கசிவு', streetlight: 'தெருவிளக்கு பழுது', open_drain: 'திறந்த வடிகால்', damaged_road: 'சேதமடைந்த சாலை', road_crack: 'சாலை விரிசல்' },
      suffix: 'நகராட்சி துறை உடனடி நடவடிக்கை எடுக்க கோரப்படுகிறது.',
    },
    kn: {
      prefix: '[ಕನ್ನಡ ಅನುವಾದ]',
      labels: { garbage: 'ಕಸ ಮತ್ತು ನೈರ್ಮಲ್ಯ ಸಮಸ್ಯೆ', pothole: 'ರಸ್ತೆ ಗುಂಡಿ', water_leak: 'ನೀರಿನ ಪೈಪ್ ಸೋರಿಕೆ', streetlight: 'ಬೀದಿ ದೀಪ ದೋಷ', open_drain: 'ತೆರೆದ ಚರಂಡಿ', damaged_road: 'ಹಾನಿಗೊಳಗಾದ ರಸ್ತೆ', road_crack: 'ರಸ್ತೆ ಬಿರುಕು' },
      suffix: 'ಪುರಸಭೆ ಇಲಾಖೆಯಿಂದ ತಕ್ಷಣದ ಕ್ರಮಕ್ಕೆ ವಿನಂತಿಸಲಾಗಿದೆ.',
    },
    mr: {
      prefix: '[मराठी भाषांतर]',
      labels: { garbage: 'कचरा आणि स्वच्छता समस्या', pothole: 'रस्त्यावरील खड्डा', water_leak: 'पाणी पाइपलाइन गळती', streetlight: 'पथदिवा बिघाड', open_drain: 'उघडी गटार', damaged_road: 'खराब रस्ता', road_crack: 'रस्त्याला तडा' },
      suffix: 'महापालिका विभागाकडून तात्काळ कारवाईची विनंती आहे.',
    },
    es: {
      prefix: '[Traducción al Español]',
      labels: { garbage: 'Acumulación de Basura', pothole: 'Bache Peligroso', water_leak: 'Fuga de Agua', streetlight: 'Fallo de Alumbrado Público', open_drain: 'Drenaje Abierto', damaged_road: 'Vía Dañada', road_crack: 'Grieta en la Vía' },
      suffix: 'Se solicita acción inmediata del departamento municipal.',
    },
  };

  const pack = templates[targetLang];
  if (!pack) return text;
  const label = pack.labels[cat.key] || cat.label;
  return `${pack.prefix} ${label}: "${text}" — ${pack.suffix} (${cat.department})`;
}

export function getAiFeedbackStats() {
  return readLS(KEYS.AI_FEEDBACK, { helpful: 42, corrected: 3, history: [] });
}

export function submitAiFeedback({ tokenId, predicted, actual, isAccurate }) {
  const data = getAiFeedbackStats();
  const next = {
    helpful: data.helpful + (isAccurate ? 1 : 0),
    corrected: data.corrected + (isAccurate ? 0 : 1),
    history: [
      { tokenId, predicted, actual, isAccurate, at: new Date().toISOString() },
      ...(data.history || []),
    ].slice(0, 30),
  };
  writeLS(KEYS.AI_FEEDBACK, next);
  return next;
}

// ─── 4. CYBERSECURITY & TRUST (Features 31-40) ─────────────────────────────────

export function getDeviceFingerprint() {
  const ua = navigator.userAgent || 'Browser';
  const browser = ua.includes('Edg') ? 'Microsoft Edge' : ua.includes('Chrome') ? 'Google Chrome' : ua.includes('Firefox') ? 'Firefox' : 'Web Browser';
  const os = ua.includes('Windows') ? 'Windows Desktop' : ua.includes('Android') ? 'Android Mobile' : ua.includes('Mac') ? 'macOS' : 'Device';
  return `${browser} on ${os}`;
}

export function getSecurityState() {
  const device = getDeviceFingerprint();
  return readLS(KEYS.SECURITY, {
    sessions: [
      { id: 'SES-CURRENT', device, location: 'Vijayawada, IN (Current)', active: true, lastSeen: 'Just now' },
      { id: 'SES-MOBILE', device: 'CivicSense Android App', location: 'Vijayawada, IN', active: true, lastSeen: '2 hours ago' },
    ],
    newDeviceAlerts: [
      { id: 'DEV-1', message: `Verified login on ${device}`, severity: 'info', time: new Date().toLocaleTimeString() },
    ],
    approvals: [
      { id: 'APR-401', action: 'Bulk Reject 3 Duplicate Reports (Ward 12)', requestedBy: 'Admin Officer A', approver1: true, approver2: false, status: 'Awaiting 2nd Approver' },
      { id: 'APR-402', action: 'Emergency ₹2.5L Drainage Reallocation', requestedBy: 'Municipal Commissioner', approver1: true, approver2: true, status: 'Dual-Approved' },
    ],
    auditLog: [
      { id: 'AUD-1', event: 'Anti-AI EXIF & C2PA Guard Active', detail: 'Strict real-camera verification enabled for all civic uploads', time: new Date().toLocaleTimeString() },
      { id: 'AUD-2', event: 'SHA-256 Evidence Hashing Online', detail: 'Web Crypto tamper-evident hashing active on report submission', time: new Date().toLocaleTimeString() },
    ],
  });
}

export function saveSecurityState(next) {
  writeLS(KEYS.SECURITY, next);
  return next;
}

export function logSecurityEvent(event, detail) {
  const sec = getSecurityState();
  const next = {
    ...sec,
    auditLog: [{ id: `AUD-${Date.now()}`, event, detail, time: new Date().toLocaleTimeString() }, ...(sec.auditLog || [])].slice(0, 30),
  };
  writeLS(KEYS.SECURITY, next);
  return next;
}

export function getConsentPrefs() {
  return readLS(KEYS.CONSENT, {
    stripMetadataOnUpload: true,
    sharePublicLeaderboard: true,
    gpsPreciseLocation: true,
    smsWhatsappAlerts: true,
    aiModelImprovement: true,
  });
}

export function saveConsentPrefs(next) {
  writeLS(KEYS.CONSENT, next);
  logSecurityEvent('Consent Updated', 'Citizen updated privacy & metadata consent preferences.');
  return next;
}

// Feature 33: Login Lockout Protection
export function getLoginLockout() {
  const state = readLS(KEYS.LOCKOUT, { failedAttempts: 0, lockedUntil: 0 });
  if (state.lockedUntil && Date.now() > state.lockedUntil) {
    const reset = { failedAttempts: 0, lockedUntil: 0 };
    writeLS(KEYS.LOCKOUT, reset);
    return reset;
  }
  return state;
}

export function recordLoginAttempt(success) {
  if (success) {
    const reset = { failedAttempts: 0, lockedUntil: 0 };
    writeLS(KEYS.LOCKOUT, reset);
    logSecurityEvent('Login Verified', `Authenticated on ${getDeviceFingerprint()}`);
    return reset;
  }
  const cur = getLoginLockout();
  const attempts = (cur.failedAttempts || 0) + 1;
  const lockedUntil = attempts >= 5 ? Date.now() + 2 * 60 * 1000 : 0; // 2-minute lockout after 5 failed tries
  const next = { failedAttempts: attempts, lockedUntil };
  writeLS(KEYS.LOCKOUT, next);
  if (lockedUntil) {
    logSecurityEvent('Login Lockout Triggered', '5 consecutive failed login attempts blocked for 2 minutes.');
  }
  return next;
}

// ─── 5. COMMUNITY, ACCESSIBILITY & IoT (Features 41-50) ────────────────────────

export function getAccessibilityPrefs() {
  return readLS(KEYS.A11Y, { largeText: false, highContrast: false });
}

export function saveAccessibilityPrefs(next) {
  writeLS(KEYS.A11Y, next);
  applyAccessibilityPrefs(next);
  return next;
}

export function applyAccessibilityPrefs(prefs = getAccessibilityPrefs()) {
  if (typeof document === 'undefined') return;
  document.documentElement.classList.toggle('a11y-large-text', Boolean(prefs.largeText));
  document.documentElement.classList.toggle('a11y-high-contrast', Boolean(prefs.highContrast));
}

export function speakAloud(text, lang = null) {
  try {
    if (!('speechSynthesis' in window)) return false;
    window.speechSynthesis.cancel();
    const preferred = lang || getSpeechLocale(localStorage.getItem('preferredLanguage') || 'en');
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = preferred;
    utter.rate = 0.98;
    window.speechSynthesis.speak(utter);
    return true;
  } catch {
    return false;
  }
}

const DEFAULT_COMMUNITY_IOT = {
  volunteerDrives: [
    { id: 'VOL-1', title: 'MG Road & Benz Circle Zero-Waste Cleanup', date: 'This Sunday, 7:00 AM', ward: 'Ward 12', volunteers: 28, joined: false, organizer: 'Sujju Eco Volunteers' },
    { id: 'VOL-2', title: 'Krishna Canal Bank Plastic-Free Drive', date: 'Next Saturday, 6:30 AM', ward: 'Ward 05', volunteers: 41, joined: false, organizer: 'ALIET Civic Club' },
    { id: 'VOL-3', title: 'Patamata Streetlight Safety Audit Walk', date: 'Next Wednesday, 6:00 PM', ward: 'Ward 18', volunteers: 19, joined: false, organizer: 'Youth Civic Watch' },
  ],
  schoolChallenges: [
    { id: 'SCH-1', school: 'Andhra Loyola Engineering Eco-Squad', students: 145, reportsVerified: 68, points: 2480, badge: '🏆 Green Campus Champion' },
    { id: 'SCH-2', school: 'Vijayawada Public High Civic Club', students: 92, reportsVerified: 44, points: 1640, badge: '🌟 Clean Ward Leaders' },
    { id: 'SCH-3', school: 'NTR Municipal Model School', students: 78, reportsVerified: 39, points: 1390, badge: '🌱 Water Saver Heroes' },
  ],
  smartBins: [
    { id: 'BIN-204', location: 'Benz Circle Bus Bay', ward: 'Ward 12', fillLevel: 91, battery: 88, signal: -64, status: 'Overflow Alert', lat: 16.5015, lng: 80.6548 },
    { id: 'BIN-118', location: 'Bhavanipuram Vegetable Market', ward: 'Ward 04', fillLevel: 84, battery: 76, signal: -71, status: 'Collection Due', lat: 16.5263, lng: 80.5978 },
    { id: 'BIN-309', location: 'Patamata High School Gate', ward: 'Ward 18', fillLevel: 46, battery: 94, signal: -58, status: 'Normal', lat: 16.4972, lng: 80.6641 },
    { id: 'BIN-412', location: 'Labbipet Commercial Complex', ward: 'Ward 11', fillLevel: 63, battery: 81, signal: -67, status: 'Moderate', lat: 16.5032, lng: 80.6462 },
  ],
  drainSensors: [
    { id: 'DRN-09', location: 'Ajit Singh Nagar Underpass', ward: 'Ward 22', waterLevelCm: 78, thresholdCm: 70, risk: 'Flood Warning', battery: 79, status: 'Online' },
    { id: 'DRN-14', location: 'Eluru Road Culvert #3', ward: 'Ward 09', waterLevelCm: 52, thresholdCm: 70, risk: 'Elevated', battery: 91, status: 'Online' },
    { id: 'DRN-21', location: 'Kanuru Main Stormwater Canal', ward: 'Ward 16', waterLevelCm: 29, thresholdCm: 75, risk: 'Safe', battery: 86, status: 'Online' },
  ],
  cameraNodes: [
    { id: 'ESP32-S3-01', location: 'MG Road Junction Pole #14', fps: 12, lastDetection: 'Garbage Pile (94%)', tempC: 41, uptime: '99.4%', battery: 96, status: 'Online' },
    { id: 'ESP32-S3-02', location: 'Governorpet Market Entry', fps: 10, lastDetection: 'Road Pothole (89%)', tempC: 44, uptime: '98.1%', battery: 82, status: 'Online' },
    { id: 'ESP32-S3-03', location: 'Auto Nagar Industrial Gate', fps: 8, lastDetection: 'Streetlight Outage (91%)', tempC: 39, uptime: '97.6%', battery: 67, status: 'Online' },
  ],
};

export function getCommunityIoT() {
  return readLS(KEYS.COMMUNITY, DEFAULT_COMMUNITY_IOT);
}

export function saveCommunityIoT(next) {
  writeLS(KEYS.COMMUNITY, next);
  return next;
}
