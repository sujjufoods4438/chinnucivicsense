/**
 * CivicSense AI — WhatsApp Connect & Messaging Engine
 * Supports:
 *  - Direct Click-to-WhatsApp (wa.me) on Mobile & WhatsApp Web (works instantly, zero paid keys required)
 *  - Scannable WhatsApp QR code for instant citizen reporting
 *  - Optional Backend Meta WhatsApp Cloud API delivery via /api/whatsapp/send
 */

import axios from 'axios';
import { API_URL } from '../config';
import { getCategoryMeta } from './civicStore';

const WA_STORAGE_KEY = 'cs20_whatsapp_config_v1';
export const OFFICIAL_WA_AGENT_NUMBER = '918885856060';

const DEFAULT_WA_CONFIG = {
  citizenPhone: '',
  helplinePhone: OFFICIAL_WA_AGENT_NUMBER,
  connected: false,
  notifyOnRaise: true,
  notifyOnStatus: true,
  notifyOnIoT: true,
  lastSentAt: null,
};

export function sanitizePhone(raw = '') {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.length === 10) return `91${digits}`; // Default India +91 for 10-digit mobile numbers
  return digits;
}

export function getWhatsAppConfig() {
  try {
    const raw = localStorage.getItem(WA_STORAGE_KEY);
    if (!raw) return DEFAULT_WA_CONFIG;
    const parsed = { ...DEFAULT_WA_CONFIG, ...JSON.parse(raw) };
    // Auto-upgrade old placeholder helpline to official 918885856060
    if (!parsed.helplinePhone || parsed.helplinePhone === '919999999999') {
      parsed.helplinePhone = OFFICIAL_WA_AGENT_NUMBER;
    }
    return parsed;
  } catch {
    return DEFAULT_WA_CONFIG;
  }
}

export function saveWhatsAppConfig(updates) {
  const cur = getWhatsAppConfig();
  const next = {
    ...cur,
    ...updates,
    citizenPhone: updates.citizenPhone !== undefined ? sanitizePhone(updates.citizenPhone) : cur.citizenPhone,
    helplinePhone: updates.helplinePhone !== undefined ? sanitizePhone(updates.helplinePhone) : cur.helplinePhone,
  };
  next.connected = Boolean(next.citizenPhone || next.helplinePhone);
  try {
    localStorage.setItem(WA_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function buildWhatsAppUrl(phoneDigits = '', message = '') {
  const clean = sanitizePhone(phoneDigits);
  const encoded = encodeURIComponent(message);
  return clean ? `https://wa.me/${clean}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildWhatsAppApiLink(phoneDigits = '', message = '') {
  const clean = sanitizePhone(phoneDigits);
  const encoded = encodeURIComponent(message);
  return clean
    ? `https://api.whatsapp.com/send?phone=${clean}&text=${encoded}`
    : `https://api.whatsapp.com/send?text=${encoded}`;
}

export function buildWhatsAppWebUrl(phoneDigits = '', message = '') {
  const clean = sanitizePhone(phoneDigits);
  const encoded = encodeURIComponent(message);
  return clean
    ? `https://web.whatsapp.com/send?phone=${clean}&text=${encoded}`
    : `https://web.whatsapp.com/send?text=${encoded}`;
}

export const WA_BRIDGE_URL =
  process.env.REACT_APP_WA_BRIDGE_URL || 'http://localhost:5055';

export function getAppRedirectFromWhatsAppUrl(route = '/citizen-dashboard', params = {}) {
  const origin =
    typeof window !== 'undefined' ? window.location.origin : 'https://chinnicivic.netlify.app';
  const cfg = getWhatsAppConfig();
  const qs = new URLSearchParams({
    from: 'whatsapp',
    ...(cfg.citizenPhone ? { wa_phone: cfg.citizenPhone } : {}),
    ...params,
  }).toString();
  return `${origin}${route}?${qs}`;
}

export function getWhatsAppIntegrationLinks(customPhone = '', customMessage = '') {
  const cfg = getWhatsAppConfig();
  const phone = sanitizePhone(customPhone || cfg.helplinePhone || cfg.citizenPhone || OFFICIAL_WA_AGENT_NUMBER);
  const message = customMessage || 'HI';
  const baseApi = String(API_URL || 'https://civicsense-backend-1.onrender.com/api').replace(/\/$/, '');
  const appRedirectDashboard = getAppRedirectFromWhatsAppUrl('/citizen-dashboard', { tab: 'whatsapp' });
  const appRedirectReport = getAppRedirectFromWhatsAppUrl('/report-issue', { autoGpsSubmit: '1' });
  const appRedirectTrack = getAppRedirectFromWhatsAppUrl('/track');
  const netlifyReportUrl = `https://chinnicivic.netlify.app/report-issue?from=whatsapp&autoGpsSubmit=1&wa_phone=${phone}`;
  return {
    phone,
    waMeLink: buildWhatsAppUrl(phone, message),
    waApiLink: buildWhatsAppApiLink(phone, message),
    waWebLink: buildWhatsAppWebUrl(phone, message),
    netlifyReportUrl,
    appRedirectDashboard,
    appRedirectReport,
    appRedirectTrack,
    waWebWithReturnLink: buildWhatsAppWebUrl(
      phone,
      `HI — Report Civic Issue: ${netlifyReportUrl}`
    ),
    webhookUrl: `${baseApi}/whatsapp/webhook`,
    sendApiUrl: `${baseApi}/whatsapp/send`,
    linkApiUrl: `${baseApi}/whatsapp/link?phone=${phone}&text=${encodeURIComponent(message)}`,
    verifyToken: 'civicsense_2_verify',
  };
}

export function getWhatsAppQRUrl(helplinePhone = '') {
  const cfg = getWhatsAppConfig();
  const target = sanitizePhone(helplinePhone || cfg.helplinePhone || OFFICIAL_WA_AGENT_NUMBER);
  const prefill = 'HI';
  return buildWhatsAppUrl(target, prefill);
}

export function buildIssueWhatsAppMessage(issue) {
  const cat = getCategoryMeta(issue?.issueType);
  const street = issue?.location?.streetName || 'Reported Street';
  const area = issue?.location?.area || '';
  const city = issue?.location?.city || '';
  const locLine = [street, area, city].filter(Boolean).join(', ');
  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://chinnicivic.netlify.app';
  const trackUrl = `${origin}/track?token=${encodeURIComponent(issue?.tokenId || '')}`;
  const mapsLine =
    issue?.latitude && issue?.longitude
      ? `\n🗺️ GPS Map: https://www.google.com/maps?q=${issue.latitude},${issue.longitude}`
      : '';

  return [
    '🏛️ *CivicSense AI — Verified Civic Token*',
    `🎫 *Token ID:* ${issue?.tokenId || 'CS-2026-NEW'}`,
    `🏷️ *Category:* ${cat.icon} ${cat.label} (${cat.department})`,
    `📌 *Issue:* ${issue?.title || cat.label}`,
    `📍 *Location:* ${locLine}${mapsLine}`,
    `📊 *Status:* ${(issue?.status || 'reported').toUpperCase()} | *Priority:* ${(issue?.priority || 'medium').toUpperCase()}`,
    issue?.evidenceHash ? `🔐 *SHA-256:* ${String(issue.evidenceHash).slice(0, 18)}...` : '',
    `🔍 *Live Tracking:* ${trackUrl}`,
  ]
    .filter(Boolean)
    .join('\n');
}

export async function sendWhatsAppMessage({ phone = '', message = '', preferCloudApi = false }) {
  const cfg = getWhatsAppConfig();
  const targetPhone = sanitizePhone(phone || cfg.citizenPhone || cfg.helplinePhone);
  const waUrl = buildWhatsAppUrl(targetPhone, message);

  // Attempt Backend Meta WhatsApp Cloud API if requested and configured
  if (preferCloudApi && targetPhone) {
    try {
      const res = await axios.post(
        `${API_URL}/whatsapp/send`,
        { to: targetPhone, message },
        { timeout: 6000 }
      );
      if (res.data?.deliveredViaCloudApi) {
        saveWhatsAppConfig({ lastSentAt: new Date().toISOString() });
        return { mode: 'cloud_api', waUrl, phone: targetPhone };
      }
    } catch {
      // Gracefully fall through to instant WhatsApp Web / App link
    }
  }

  saveWhatsAppConfig({ lastSentAt: new Date().toISOString() });
  window.open(waUrl, '_blank', 'noopener,noreferrer');
  return { mode: 'wa_link', waUrl, phone: targetPhone };
}

export function sendIssueViaWhatsApp(issue, customPhone = '') {
  const message = buildIssueWhatsAppMessage(issue);
  return sendWhatsAppMessage({ phone: customPhone, message });
}

export function sendIoTAlertViaWhatsApp(sensor, alertText, customPhone = '') {
  const message = [
    '📡 *CivicSense AI — Smart City IoT Alert*',
    `🆔 *Sensor:* ${sensor?.id || 'IOT-NODE'} (${sensor?.location || 'City Zone'})`,
    `⚠️ *Alert:* ${alertText}`,
    `🕒 *Time:* ${new Date().toLocaleString('en-IN')}`,
    'Please dispatch municipal crew immediately.',
  ].join('\n');
  return sendWhatsAppMessage({ phone: customPhone, message });
}
