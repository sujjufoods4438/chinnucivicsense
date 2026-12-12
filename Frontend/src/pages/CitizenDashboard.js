import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { API_BASE_URL, API_URL } from '../config';
import { io } from 'socket.io-client';
import { LocalNotifications } from '@capacitor/local-notifications';
import '../styles/CitizenDashboard.css';
import EmergencyAlertSystem from '../components/EmergencyAlertSystem';
import LanguageSelector from '../components/LanguageSelector';
import BeforeAfterSlider from '../components/BeforeAfterSlider.js';
import { MapContainer, TileLayer, CircleMarker, Popup } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import {
  getCategoryMeta,
  mergeWithLocalIssues,
  getCityBenchmarkIssues,
  toggleLocalUpvote,
  saveSubmittedIssueRecord,
} from '../utils/civicStore';
import {
  downloadIssueReceiptPDF,
  speakAloud,
  toggleWatchedStreet,
  buildComplaintTimeline,
  getIssueRatings,
  rateIssueResolution,
} from '../utils/civic20Store';
import CivicSense2Hub from './CivicSense2Hub';
import WhatsAppConnectCard from '../components/WhatsAppConnectCard';
import { sendIssueViaWhatsApp, saveWhatsAppConfig } from '../utils/whatsappConnect';

// Fix for default marker icons in Leaflet
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: require('leaflet/dist/images/marker-icon-2x.png'),
  iconUrl: require('leaflet/dist/images/marker-icon.png'),
  shadowUrl: require('leaflet/dist/images/marker-shadow.png'),
});

const STATUS_META = {
  reported:    { label: 'Reported',    color: '#f59e0b', bg: '#fef3c7', icon: '📝' },
  in_progress: { label: 'In Progress', color: '#3b82f6', bg: '#dbeafe', icon: '🔧' },
  resolved:    { label: 'Resolved',    color: '#10b981', bg: '#d1fae5', icon: '✅' },
  rejected:    { label: 'Rejected',    color: '#ef4444', bg: '#fee2e2', icon: '❌' },
};

const PRIORITY_META = {
  low:      { label: 'Low',      color: '#6b7280', bg: '#f3f4f6' },
  medium:   { label: 'Medium',   color: '#d97706', bg: '#fef3c7' },
  high:     { label: 'High',     color: '#ea580c', bg: '#ffedd5' },
  critical: { label: 'Critical', color: '#dc2626', bg: '#fee2e2' },
};

function CitizenDashboard() {
  const location = useLocation();
  const initialParams = new URLSearchParams(location.search);
  const rawTab = initialParams.get('tab');
  const initialTab =
    rawTab === 'community'
      ? 'community'
      : rawTab === 'whatsapp' || rawTab === 'cs2_whatsapp'
        ? 'cs2_whatsapp'
        : 'mine';

  const [issues, setIssues] = useState([]);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeTab, setActiveTab] = useState(initialTab); // 'mine' | 'community' | 'cs2_all50' | 'cs2_iot' | 'cs2_field' | 'cs2_security'
  const [ratings, setRatings] = useState(getIssueRatings);
  const [expanded, setExpanded] = useState(null);
  const [notification, setNotification] = useState('');
  const [ringtone, setRingtone] = useState(localStorage.getItem('ringtone') || 'triangle');
  const { t } = useTranslation();
  const navigate = useNavigate();

  const token = localStorage.getItem('token');
  const user = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  })();

  const fetchUserIssues = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const endpoint = activeTab === 'mine' ? '/issues/user/my-issues' : '/issues';
      const response = await axios.get(`${API_URL}${endpoint}`, {
        headers: { Authorization: `Bearer ${token}` },
        timeout: 15000,
      });
      const apiData = response.data?.data || [];
      if (activeTab === 'mine') {
        setIssues(mergeWithLocalIssues(apiData, { onlyForUserId: user.id || user._id }));
      } else {
        const merged = mergeWithLocalIssues(apiData);
        setIssues(merged.length > 0 ? merged : mergeWithLocalIssues(getCityBenchmarkIssues()));
      }
    } catch (err) {
      console.warn('Issues fetch fallback active:', err?.response?.status || err.message);
      if (activeTab === 'community') {
        // Remote backend may restrict GET /issues to admins; gracefully merge user issues + local + community feed
        let mine = [];
        try {
          const myRes = await axios.get(`${API_URL}/issues/user/my-issues`, {
            headers: { Authorization: `Bearer ${token}` },
            timeout: 10000,
          });
          mine = myRes.data?.data || [];
        } catch {
          mine = [];
        }
        const combined = mergeWithLocalIssues([...mine, ...getCityBenchmarkIssues()]);
        setIssues(combined);
      } else {
        const localOnly = mergeWithLocalIssues([], { onlyForUserId: user.id || user._id });
        setIssues(localOnly);
        if (localOnly.length === 0) {
          setError('Unable to reach server right now. Showing your local reports.');
        }
      }
    } finally {
      setLoading(false);
    }
  }, [token, activeTab, user.id, user._id]);

  const handleUpvote = async (issueId) => {
    try {
      const response = await axios.post(
        `${API_URL}/issues/${issueId}/upvote`,
        {},
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (response.data?.success) {
        setIssues((prev) =>
          prev.map((i) =>
            i._id === issueId
              ? { ...i, votes: response.data.data.votes, upvotedBy: response.data.data.upvotedBy }
              : i
          )
        );
        return;
      }
    } catch {
      // Fallback to local instant upvote for benchmark/local issues
      const voted = toggleLocalUpvote(issueId, user.id || 'citizen-local');
      setIssues((prev) =>
        prev.map((i) =>
          i._id === issueId
            ? {
                ...i,
                votes: Math.max(0, (i.votes || 0) + (voted ? 1 : -1)),
                upvotedBy: voted
                  ? [...(i.upvotedBy || []), user.id || 'citizen-local']
                  : (i.upvotedBy || []).filter((id) => id !== (user.id || 'citizen-local')),
              }
            : i
        )
      );
    }
  };

  useEffect(() => {
    if (!token) {
      const target = `${location.pathname}${location.search}`;
      navigate(`/login?redirect=${encodeURIComponent(target)}`);
      return;
    }

    const params = new URLSearchParams(location.search);
    const tabParam = params.get('tab');
    if (tabParam === 'whatsapp' || tabParam === 'cs2_whatsapp') {
      setActiveTab('cs2_whatsapp');
    } else if (tabParam === 'community') {
      setActiveTab('community');
    } else if (tabParam === 'mine') {
      setActiveTab('mine');
    }

    if (params.get('from') === 'whatsapp') {
      const waPhone = params.get('wa_phone');
      if (waPhone) {
        saveWhatsAppConfig({ citizenPhone: waPhone });
      }
      const waToken = params.get('wa_token');
      if (waToken) {
        const existing = mergeWithLocalIssues([]);
        const alreadySaved = existing.some(
          (i) => String(i.tokenId || '').toUpperCase() === waToken.toUpperCase()
        );
        if (!alreadySaved) {
          const catKey = params.get('wa_cat') || 'garbage';
          const street = params.get('wa_loc') || 'WhatsApp Web Location';
          const prio = params.get('wa_prio') || 'high';
          const meta = getCategoryMeta(catKey);
          const storedUser = (() => {
            try {
              return JSON.parse(localStorage.getItem('user') || '{}');
            } catch {
              return {};
            }
          })();
          saveSubmittedIssueRecord({
            tokenId: waToken,
            issueType: meta.key,
            title: `${meta.label} at ${street} (WhatsApp Web)`,
            description: `Redirected & synced directly from WhatsApp Web (+${waPhone || 'Citizen'}).`,
            location: { streetName: street, area: 'WhatsApp Web Redirect', city: 'Vijayawada' },
            priority: prio,
            user: storedUser,
          });
        }
        setNotification(`🟢 Redirected from WhatsApp Web! Token ${waToken} is live on your CivicSense Dashboard.`);
      } else {
        setNotification(
          `🟢 Redirected from WhatsApp Web${waPhone ? ` (+${waPhone})` : ''} — Connected to CivicSense AI!`
        );
      }
    }
  }, [token, location.pathname, location.search, navigate]);

  useEffect(() => {
    if (!token) return;

    fetchUserIssues();

    const requestPermissions = async () => {
      try {
        const status = await LocalNotifications.checkPermissions();
        if (status.display !== 'granted') {
          await LocalNotifications.requestPermissions();
        }
      } catch {
        // Web browser without Capacitor native bridge
      }
    };
    requestPermissions();

    const playUserAlert = () => {
      try {
        const context = new (window.AudioContext || window.webkitAudioContext)();
        const now = context.currentTime;
        const g = context.createGain();
        g.gain.setValueAtTime(0.08, now);
        g.connect(context.destination);

        const o = context.createOscillator();
        let freq = 720;
        let type = 'triangle';
        if (ringtone === 'sine') {
          type = 'sine';
          freq = 880;
        } else if (ringtone === 'square') {
          type = 'square';
          freq = 660;
        } else if (ringtone === 'sawtooth') {
          type = 'sawtooth';
          freq = 520;
        }
        o.type = type;
        o.frequency.setValueAtTime(freq, now);
        o.connect(g);
        o.start(now);
        o.stop(now + 0.18);
      } catch {
        // Ignore audio autoplay restrictions
      }
    };

    const socket = io(API_BASE_URL);

    socket.on('new_issue', (issue) => {
      if (issue.reportedBy === user.id || issue.reportedBy?._id === user.id) {
        setNotification('✅ Your complaint token has been submitted and recorded live.');
      }
      fetchUserIssues();
      playUserAlert();
    });

    socket.on('issue_updated', async (updatedIssue) => {
      const reporterId = updatedIssue.reportedBy?.id || updatedIssue.reportedBy?._id || updatedIssue.reportedBy;
      if (reporterId === user.id) {
        setNotification(`🔔 Complaint update: status changed to ${updatedIssue.status}.`);
        try {
          await LocalNotifications.schedule({
            notifications: [
              {
                title: updatedIssue.status === 'resolved' ? '🎉 Issue Resolved!' : '📋 CivicSense Update',
                body: `Your report about "${getCategoryMeta(updatedIssue.issueType).label}" is now: ${updatedIssue.status.toUpperCase()}`,
                id: Math.floor(Math.random() * 1000),
                schedule: { at: new Date(Date.now() + 1000) },
              },
            ],
          });
        } catch {
          // Ignore on desktop browser
        }
      }
      fetchUserIssues();
      playUserAlert();
    });

    return () => socket.disconnect();
  }, [token, navigate, fetchUserIssues, user.id, ringtone]);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    navigate('/login');
  };

  // Stats
  const total = issues.length;
  const resolved = issues.filter((i) => i.status === 'resolved').length;
  const inProgress = issues.filter((i) => i.status === 'in_progress').length;
  const pending = issues.filter((i) => i.status === 'reported').length;

  const filtered = issues
    .filter((i) => (filter === 'all' ? true : i.status === filter))
    .filter((i) => {
      if (!searchQuery.trim()) return true;
      const q = searchQuery.toLowerCase();
      return (
        (i.tokenId || '').toLowerCase().includes(q) ||
        (i.categoryLabel || '').toLowerCase().includes(q) ||
        (i.title || '').toLowerCase().includes(q) ||
        (i.location?.streetName || '').toLowerCase().includes(q) ||
        (i.location?.area || '').toLowerCase().includes(q)
      );
    });

  const formatDate = (d) =>
    d
      ? new Date(d).toLocaleDateString('en-IN', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : '—';

  const getImageSrc = (issue) => {
    if (!issue.image) return null;
    if (issue.image.startsWith('http') || issue.image.startsWith('data:')) return issue.image;
    return `${API_BASE_URL}/uploads/${issue.image}`;
  };

  return (
    <div className="cd-root">
      {/* Sidebar */}
      <aside className="cd-sidebar">
        <div className="cd-brand">
          <span className="cd-brand-icon">🏛️</span>
          <div>
            <div className="cd-brand-name">{t('cs2.brand')}</div>
            <div className="cd-brand-sub">{t('cs2.portalSub')}</div>
          </div>
        </div>

        <nav className="cd-nav">
          <button
            className={`cd-nav-item ${activeTab === 'mine' ? 'active' : ''}`}
            onClick={() => setActiveTab('mine')}
          >
            <span>📋</span> {t('cs2.nav.dashboard')}
          </button>
          <button
            className={`cd-nav-item ${activeTab === 'community' ? 'active' : ''}`}
            onClick={() => setActiveTab('community')}
          >
            <span>🌍</span> {t('cs2.nav.community')}
          </button>
          <button
            className={`cd-nav-item ${activeTab === 'cs2_all50' ? 'active' : ''}`}
            onClick={() => setActiveTab('cs2_all50')}
          >
            <span>⚡</span> {t('cs2.nav.all50')}
          </button>
          <button
            className={`cd-nav-item ${activeTab === 'cs2_iot' ? 'active' : ''}`}
            onClick={() => setActiveTab('cs2_iot')}
          >
            <span>🏙️</span> {t('cs2.nav.iot')}
          </button>
          <button
            className={`cd-nav-item ${activeTab === 'cs2_field' ? 'active' : ''}`}
            onClick={() => setActiveTab('cs2_field')}
          >
            <span>👷</span> {t('cs2.nav.field')}
          </button>
          <button
            className={`cd-nav-item ${activeTab === 'cs2_security' ? 'active' : ''}`}
            onClick={() => setActiveTab('cs2_security')}
          >
            <span>🛡️</span> {t('cs2.nav.security')}
          </button>
          <button
            className={`cd-nav-item ${activeTab === 'cs2_whatsapp' ? 'active' : ''}`}
            onClick={() => setActiveTab('cs2_whatsapp')}
            style={{ color: activeTab === 'cs2_whatsapp' ? '#fff' : '#4ade80' }}
          >
            <span>💬</span> WhatsApp Connect
          </button>
          <button className="cd-nav-item" onClick={() => navigate('/report-issue')}>
            <span>➕</span> {t('cs2.nav.report')}
          </button>
          <button className="cd-nav-item" onClick={() => navigate('/leaderboard')}>
            <span>🏆</span> {t('cs2.nav.leaderboard')}
          </button>
          <button className="cd-nav-item" onClick={() => navigate('/analytics')}>
            <span>📊</span> {t('cs2.nav.analytics')}
          </button>
          <button className="cd-nav-item" onClick={() => navigate('/track')}>
            <span>🔍</span> {t('cs2.nav.tracker')}
          </button>
          <button className="cd-nav-item" onClick={() => navigate('/transparency')}>
            <span>🏛️</span> {t('cs2.nav.transparency')}
          </button>
        </nav>

        <div className="cd-user-card">
          <div className="cd-avatar">{user.name ? user.name[0].toUpperCase() : 'U'}</div>
          <div className="cd-user-info">
            <div className="cd-user-name">{user.name || 'Citizen'}</div>
            <div className="cd-user-email">{user.email || ''}</div>
            {(user.id || user._id) && (
              <div style={{ fontSize: '10px', color: '#94a3b8', marginTop: '2px', fontFamily: 'monospace' }}>
                ID: {String(user.id || user._id).slice(-8).toUpperCase()}
              </div>
            )}
          </div>
          <button className="cd-logout-btn" onClick={handleLogout} title="Logout">
            ⏻
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="cd-main">
        <EmergencyAlertSystem />

        {/* Top Header */}
        <div className="cd-topbar">
          <div>
            <h1 className="cd-title">
              {activeTab === 'mine' ? t('dashboard.citizenTitle') : '🌍 Community Civic Feed'}
            </h1>
            <p className="cd-subtitle">
              {activeTab === 'mine'
                ? 'Track your raised tokens, exact AI-detected issue categories & live resolution status'
                : 'Explore & upvote community-raised civic tokens across your city'}
            </p>
          </div>
          <div className="cd-topbar-actions" style={{ alignItems: 'center' }}>
            <LanguageSelector />
            <label style={{ marginRight: 8, fontSize: 14, marginLeft: 16 }} htmlFor="ringtone-select">
              Ringtone:
            </label>
            <select
              id="ringtone-select"
              value={ringtone}
              onChange={(e) => {
                setRingtone(e.target.value);
                localStorage.setItem('ringtone', e.target.value);
              }}
              style={{ marginRight: 12, padding: '6px 10px', borderRadius: 4, border: '1px solid #ccc' }}
            >
              <option value="triangle">Classic</option>
              <option value="sine">Soft Chime</option>
              <option value="square">Alert</option>
              <option value="sawtooth">Buzz</option>
              <option value="chime">Melody</option>
            </select>
            <button className="cd-refresh-btn" onClick={fetchUserIssues} title="Refresh">
              🔄 Refresh
            </button>
            <button className="cd-report-btn" onClick={() => navigate('/report-issue')}>
              ➕ {t('dashboard.reportIssue')}
            </button>
          </div>
        </div>

        {/* Notification alert */}
        {notification && (
          <div
            className="cd-notification"
            style={{
              margin: '0 0 16px',
              padding: '12px',
              background: '#eaf7f0',
              color: '#065f46',
              borderRadius: '8px',
              border: '1px solid #b7ebde',
            }}
          >
            {notification}
            <button
              onClick={() => setNotification('')}
              style={{
                marginLeft: '12px',
                background: 'transparent',
                border: 'none',
                fontWeight: 'bold',
                cursor: 'pointer',
                color: '#064e3b',
              }}
            >
              ✕
            </button>
          </div>
        )}

        {/* Native Embedded CivicSense 2.0 Workspace Tabs inside Main Website */}
        {activeTab === 'cs2_whatsapp' ? (
          <WhatsAppConnectCard
            onToast={(m) => setNotification(m)}
            onReportsSynced={() => fetchUserIssues()}
          />
        ) : activeTab.startsWith('cs2_') ? (
          <CivicSense2Hub
            embedded
            initialTab={
              activeTab === 'cs2_iot'
                ? 'iot'
                : activeTab === 'cs2_field'
                  ? 'field'
                  : activeTab === 'cs2_security'
                    ? 'security'
                    : 'all50'
            }
          />
        ) : (
        <>

        {/* Priority Map Section */}
        <div
          className="cd-map-section"
          style={{
            marginBottom: '24px',
            background: '#fff',
            padding: '16px',
            borderRadius: '12px',
            boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
            <h2 style={{ fontSize: '18px', fontWeight: 700, color: '#1e293b', margin: 0 }}>
              📍 {activeTab === 'mine' ? 'My Raised Issues Priority Map' : 'Community Civic Hotspots Map'}
            </h2>
            <div style={{ display: 'flex', gap: '12px', fontSize: '12px', fontWeight: 600 }}>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#ef4444' }}></span> Critical
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#f59e0b' }}></span> Medium/High
              </span>
              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                <span style={{ width: 10, height: 10, borderRadius: '50%', background: '#10b981' }}></span> Low
              </span>
            </div>
          </div>
          <div style={{ height: '280px', width: '100%', borderRadius: '8px', overflow: 'hidden', border: '1px solid #e2e8f0' }}>
            {issues.some((i) => i.location?.latitude || i.latitude) ? (
              <MapContainer
                center={(() => {
                  const first = issues.find((i) => i.location?.latitude || i.latitude);
                  return first
                    ? [first.location?.latitude || first.latitude, first.location?.longitude || first.longitude]
                    : [16.5062, 80.648];
                })()}
                zoom={12}
                style={{ height: '100%', width: '100%' }}
              >
                <TileLayer
                  attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                  url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                />
                {issues
                  .filter((i) => i.location?.latitude || i.latitude)
                  .map((issue) => {
                    const cat = getCategoryMeta(issue.issueType);
                    const color =
                      issue.priority === 'critical'
                        ? '#ef4444'
                        : issue.priority === 'high' || issue.priority === 'medium'
                          ? '#f59e0b'
                          : '#10b981';
                    return (
                      <CircleMarker
                        key={issue._id}
                        center={[issue.location?.latitude || issue.latitude, issue.location?.longitude || issue.longitude]}
                        pathOptions={{ color, fillColor: color, fillOpacity: 0.7 }}
                        radius={issue.priority === 'critical' ? 12 : 9}
                      >
                        <Popup>
                          <div style={{ fontSize: '13px' }}>
                            <div style={{ fontFamily: 'monospace', fontWeight: 700, color: '#2563eb' }}>
                              🎫 {issue.tokenId}
                            </div>
                            <strong>
                              {cat.icon} {t(`cs2.categories.${cat.key}`, cat.label)}: {issue.title}
                            </strong>
                            <br />
                            <span>Status: {issue.status}</span> • <span>Priority: {issue.priority}</span>
                          </div>
                        </Popup>
                      </CircleMarker>
                    );
                  })}
              </MapContainer>
            ) : (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', color: '#64748b' }}>
                <p>No GPS coordinates yet — use "Get Current GPS Location" when reporting an issue to pin it here.</p>
              </div>
            )}
          </div>
        </div>

        {/* Tab Switcher + Token/Category Search */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '20px' }}>
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={() => setActiveTab('mine')}
              style={{
                padding: '10px 20px',
                borderRadius: '8px',
                border: 'none',
                background: activeTab === 'mine' ? '#3b82f6' : '#e2e8f0',
                color: activeTab === 'mine' ? '#fff' : '#475569',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              👤 My Reports
            </button>
            <button
              onClick={() => setActiveTab('community')}
              style={{
                padding: '10px 20px',
                borderRadius: '8px',
                border: 'none',
                background: activeTab === 'community' ? '#3b82f6' : '#e2e8f0',
                color: activeTab === 'community' ? '#fff' : '#475569',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              🌍 Community Feed
            </button>
            <button
              onClick={() => setActiveTab('cs2_whatsapp')}
              style={{
                padding: '10px 20px',
                borderRadius: '8px',
                border: 'none',
                background: '#16a34a',
                color: '#fff',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              💬 WhatsApp Services
            </button>
            <button
              onClick={() => setActiveTab('cs2_all50')}
              style={{
                padding: '10px 20px',
                borderRadius: '8px',
                border: 'none',
                background: 'linear-gradient(135deg, #f59e0b, #ef4444)',
                color: '#fff',
                fontWeight: 800,
                cursor: 'pointer',
              }}
            >
              ⚡ All 50 Features (2.0)
            </button>
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="🔍 Search by Token ID, Garbage, Pothole, Street..."
            style={{
              minWidth: '280px',
              padding: '10px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              fontSize: '14px',
            }}
          />
        </div>

        {/* Stats Row */}
        <div className="cd-stats">
          <div className="cd-stat-card cd-stat-total">
            <div className="cd-stat-icon">📊</div>
            <div className="cd-stat-num">{total}</div>
            <div className="cd-stat-label">{t('dashboard.totalComplaints')}</div>
          </div>
          <div className="cd-stat-card cd-stat-pending">
            <div className="cd-stat-icon">📝</div>
            <div className="cd-stat-num">{pending}</div>
            <div className="cd-stat-label">{t('dashboard.pendingReview')}</div>
          </div>
          <div className="cd-stat-card cd-stat-progress">
            <div className="cd-stat-icon">🔧</div>
            <div className="cd-stat-num">{inProgress}</div>
            <div className="cd-stat-label">{t('dashboard.inProgress')}</div>
          </div>
          <div className="cd-stat-card cd-stat-resolved">
            <div className="cd-stat-icon">✅</div>
            <div className="cd-stat-num">{resolved}</div>
            <div className="cd-stat-label">{t('dashboard.resolved')}</div>
          </div>
        </div>

        {/* Filter Tabs */}
        <div className="cd-filters">
          {['all', 'reported', 'in_progress', 'resolved', 'rejected'].map((f) => (
            <button
              key={f}
              className={`cd-filter-btn ${filter === f ? 'cd-filter-active' : ''}`}
              onClick={() => setFilter(f)}
            >
              {f === 'all' ? '🗂️ All' : `${STATUS_META[f]?.icon} ${STATUS_META[f]?.label}`}
              <span className="cd-filter-count">
                {f === 'all' ? total : issues.filter((i) => i.status === f).length}
              </span>
            </button>
          ))}
        </div>

        {error && (
          <div className="cd-error">
            ⚠️ {error}
            <button onClick={fetchUserIssues}>Retry</button>
          </div>
        )}

        {/* Complaints List */}
        {loading ? (
          <div className="cd-loading">
            <div className="cd-spinner"></div>
            <p>{t('dashboard.loadingComplaints')}</p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="cd-empty">
            <div className="cd-empty-icon">📭</div>
            <h3>{t('dashboard.noComplaints')}</h3>
            <p>
              {filter === 'all'
                ? t('dashboard.noComplaintsYet')
                : `No ${STATUS_META[filter]?.label || filter} complaints found.`}
            </p>
            {filter === 'all' && (
              <button className="cd-report-btn" onClick={() => navigate('/report-issue')}>
                Report Your First Issue
              </button>
            )}
          </div>
        ) : (
          <div className="cd-complaints-list">
            {filtered.map((issue) => {
              const status = STATUS_META[issue.status] || STATUS_META.reported;
              const priority = PRIORITY_META[issue.priority] || PRIORITY_META.medium;
              const cat = getCategoryMeta(issue.issueType);
              const imgSrc = getImageSrc(issue);
              const isOpen = expanded === issue._id;

              return (
                <div key={issue._id} className={`cd-complaint-card ${isOpen ? 'cd-card-open' : ''}`}>
                  {/* Card Header */}
                  <div className="cd-card-header" onClick={() => setExpanded(isOpen ? null : issue._id)}>
                    <div className="cd-card-left">
                      <div className="cd-issue-icon">{cat.icon}</div>
                      <div className="cd-card-info">
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', marginBottom: '4px' }}>
                          <span style={{
                            padding: '2px 9px',
                            borderRadius: '6px',
                            fontSize: '11px',
                            fontWeight: 800,
                            fontFamily: 'monospace',
                            background: '#0f172a',
                            color: '#38bdf8',
                            letterSpacing: '0.5px',
                          }}>
                            🎫 {issue.tokenId}
                          </span>
                          <span style={{
                            padding: '2px 10px',
                            borderRadius: '12px',
                            fontSize: '12px',
                            fontWeight: 800,
                            background: cat.bg,
                            color: '#0f172a',
                            border: `1px solid ${cat.color}`,
                          }}>
                            {cat.icon} {t(`cs2.categories.${cat.key}`, cat.label)}
                          </span>
                        </div>
                        <div className="cd-card-title">{issue.title}</div>
                        <div className="cd-card-meta">
                          <span>
                            📍 {issue.location?.streetName || 'Unknown Street'}
                            {issue.location?.area ? `, ${issue.location.area}` : ''}
                            {issue.location?.city ? `, ${issue.location.city}` : ''}
                          </span>
                          <span>📅 {formatDate(issue.createdAt)}</span>
                          {issue.reportedBy?.name && <span>👤 {issue.reportedBy.name}</span>}
                        </div>
                      </div>
                    </div>
                    <div className="cd-card-right">
                      <span className="cd-status-badge" style={{ color: status.color, background: status.bg }}>
                        {status.icon} {status.label}
                      </span>
                      <span className="cd-priority-badge" style={{ color: priority.color, background: priority.bg }}>
                        {priority.label}
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleUpvote(issue._id);
                        }}
                        style={{
                          marginLeft: '6px',
                          background: issue.upvotedBy?.includes(user.id) ? '#dbeafe' : 'transparent',
                          border: '1px solid #3b82f6',
                          color: '#3b82f6',
                          borderRadius: '15px',
                          padding: '3px 10px',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                        title="Upvote this civic token"
                      >
                        👍 {issue.votes || 0}
                      </button>
                      <span className="cd-card-chevron">{isOpen ? '▲' : '▼'}</span>
                    </div>
                  </div>

                  {/* Expanded Detail */}
                  {isOpen && (
                    <div className="cd-card-body">
                      {imgSrc && (
                        <div className="cd-card-img-wrap">
                          <img src={imgSrc} alt={cat.label} className="cd-card-img" />
                        </div>
                      )}

                      <div className="cd-card-details">
                        <div className="cd-detail-row">
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">Raised Token ID</span>
                            <span className="cd-detail-value" style={{ fontFamily: 'monospace', fontWeight: 800, color: '#2563eb' }}>
                              🎫 {issue.tokenId}
                            </span>
                          </div>
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">Exact Issue Category</span>
                            <span className="cd-detail-value" style={{ fontWeight: 800 }}>
                              {cat.icon} {t(`cs2.categories.${cat.key}`, cat.label)}
                            </span>
                          </div>
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">Department</span>
                            <span className="cd-detail-value">{cat.department}</span>
                          </div>
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">Priority</span>
                            <span className="cd-detail-value" style={{ color: priority.color }}>
                              {priority.label}
                            </span>
                          </div>
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">Status</span>
                            <span className="cd-detail-value" style={{ color: status.color }}>
                              {status.icon} {status.label}
                            </span>
                          </div>
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">Date Reported</span>
                            <span className="cd-detail-value">{formatDate(issue.createdAt)}</span>
                          </div>
                        </div>

                        <div className="cd-detail-full">
                          <span className="cd-detail-label">Description</span>
                          <p className="cd-detail-desc">{issue.description}</p>
                        </div>

                        <div className="cd-detail-row">
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">Street</span>
                            <span className="cd-detail-value">{issue.location?.streetName || '—'}</span>
                          </div>
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">Area</span>
                            <span className="cd-detail-value">{issue.location?.area || '—'}</span>
                          </div>
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">City</span>
                            <span className="cd-detail-value">{issue.location?.city || '—'}</span>
                          </div>
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">District</span>
                            <span className="cd-detail-value">{issue.location?.district || '—'}</span>
                          </div>
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">State</span>
                            <span className="cd-detail-value">{issue.location?.state || '—'}</span>
                          </div>
                          <div className="cd-detail-item">
                            <span className="cd-detail-label">Municipality</span>
                            <span className="cd-detail-value">{issue.location?.municipality || '—'}</span>
                          </div>
                        </div>

                        {issue.comments && (
                          <div className="cd-admin-comment">
                            <span className="cd-detail-label">💬 Admin Comments</span>
                            <p>{issue.comments}</p>
                          </div>
                        )}

                        {issue.progressImages && issue.progressImages.length > 0 && (
                          <div style={{ marginTop: '16px', borderTop: '2px solid #e5e7eb', paddingTop: '14px' }}>
                            {issue.status === 'resolved' &&
                              issue.image &&
                              issue.progressImages[issue.progressImages.length - 1].image && (
                                <div style={{ marginBottom: '20px' }}>
                                  <span className="cd-detail-label" style={{ display: 'block', marginBottom: '10px' }}>
                                    ✨ Before & After Comparison
                                  </span>
                                  <BeforeAfterSlider
                                    beforeImage={imgSrc}
                                    afterImage={issue.progressImages[issue.progressImages.length - 1].image}
                                  />
                                </div>
                              )}
                            <span className="cd-detail-label" style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px' }}>
                              📸 {t('dashboard.progressImages')}
                            </span>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                              {issue.progressImages.map((prog, idx) => (
                                <div
                                  key={idx}
                                  style={{
                                    padding: '10px',
                                    borderRadius: '8px',
                                    border:
                                      '1px solid ' +
                                      (prog.status === 'resolved'
                                        ? '#86efac'
                                        : prog.status === 'rejected'
                                          ? '#fca5a5'
                                          : '#93c5fd'),
                                    background:
                                      prog.status === 'resolved'
                                        ? '#f0fdf4'
                                        : prog.status === 'rejected'
                                          ? '#fef2f2'
                                          : '#eff6ff',
                                  }}
                                >
                                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                                    <span
                                      style={{
                                        padding: '2px 8px',
                                        borderRadius: '10px',
                                        fontSize: '11px',
                                        fontWeight: 700,
                                        color: '#fff',
                                        background:
                                          prog.status === 'resolved'
                                            ? '#10b981'
                                            : prog.status === 'rejected'
                                              ? '#ef4444'
                                              : '#3b82f6',
                                      }}
                                    >
                                      {prog.status === 'resolved'
                                        ? '✅ Resolved'
                                        : prog.status === 'rejected'
                                          ? '❌ Rejected'
                                          : '🔧 In Progress'}
                                    </span>
                                    <span style={{ fontSize: '11px', color: '#9ca3af' }}>
                                      {new Date(prog.timestamp).toLocaleString()}
                                    </span>
                                  </div>
                                  {prog.image && (
                                    <img
                                      src={prog.image}
                                      alt={`Progress ${idx + 1}`}
                                      style={{ maxWidth: '100%', maxHeight: '180px', borderRadius: '6px', objectFit: 'cover', display: 'block' }}
                                      onError={(e) => {
                                        e.target.style.display = 'none';
                                      }}
                                    />
                                  )}
                                  {prog.comments && (
                                    <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#374151' }}>
                                      💬 {prog.comments}
                                    </p>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* CivicSense AI Inline Timeline & 5-Star Resolution Rating */}
                        <div style={{ marginTop: '14px', padding: '12px', borderRadius: '10px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                          <div style={{ fontWeight: 700, fontSize: '12.5px', color: '#0f172a', marginBottom: '8px' }}>
                            ⏱️ Complaint Action Timeline (CivicSense AI)
                          </div>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '8px', marginBottom: '10px' }}>
                            {buildComplaintTimeline(issue).map((st, idx) => (
                              <div key={idx} style={{ padding: '8px', borderRadius: '6px', background: st.done ? '#f0fdf4' : '#fffbeb', border: `1px solid ${st.done ? '#86efac' : '#fde68a'}`, fontSize: '11.5px' }}>
                                <div style={{ fontWeight: 700, color: st.done ? '#166534' : '#92400e' }}>{st.done ? '✅' : '⏳'} {st.step}</div>
                                <div style={{ color: '#64748b', marginTop: '2px' }}>{st.time}</div>
                              </div>
                            ))}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', fontSize: '12px' }}>
                            <strong style={{ color: '#334155' }}>⭐ Rate Resolution Quality:</strong>
                            {[1, 2, 3, 4, 5].map((star) => (
                              <button
                                key={star}
                                type="button"
                                onClick={() => {
                                  setRatings(rateIssueResolution(issue.tokenId, star));
                                  setNotification(`⭐ Rated ${issue.tokenId}: ${star}/5 stars!`);
                                }}
                                style={{
                                  padding: '2px 7px',
                                  borderRadius: '5px',
                                  border: '1px solid #cbd5e1',
                                  background: (ratings[issue.tokenId]?.stars || 0) >= star ? '#f59e0b' : '#fff',
                                  color: (ratings[issue.tokenId]?.stars || 0) >= star ? '#fff' : '#475569',
                                  cursor: 'pointer',
                                  fontWeight: 700,
                                }}
                              >
                                ★
                              </button>
                            ))}
                          </div>
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
                          <button
                            type="button"
                            onClick={() => {
                              sendIssueViaWhatsApp(issue);
                              setNotification(`💬 Opened WhatsApp for Token ${issue.tokenId}!`);
                            }}
                            style={{ padding: '7px 12px', borderRadius: '6px', border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                          >
                            💬 Send to WhatsApp
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadIssueReceiptPDF(issue)}
                            style={{ padding: '7px 12px', borderRadius: '6px', border: 'none', background: '#0f172a', color: '#38bdf8', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                          >
                            📄 Download PDF Receipt
                          </button>
                          <button
                            type="button"
                            onClick={() => speakAloud(`Token ${issue.tokenId}. ${cat.label} issue: ${issue.title}. Current status is ${status.label}.`)}
                            style={{ padding: '7px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#1e293b', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                          >
                            🔊 Read Aloud
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const rec = saveSubmittedIssueRecord({
                                issueType: issue.issueType,
                                title: `Recurring: ${issue.title}`,
                                description: `One-tap repeat escalation of ${issue.tokenId}: ${issue.description}`,
                                location: issue.location,
                                priority: 'high',
                                user,
                              });
                              setNotification(`🔁 One-tap repeat report raised! New Token: ${rec.tokenId} (+25 pts)`);
                              fetchUserIssues();
                            }}
                            style={{ padding: '7px 12px', borderRadius: '6px', border: 'none', background: '#f59e0b', color: '#0f172a', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                          >
                            🔁 One-Tap Repeat
                          </button>
                          {issue.location?.streetName && (
                            <button
                              type="button"
                              onClick={() => {
                                toggleWatchedStreet(issue.location.streetName);
                                setNotification(`👁️ Updated Street Watchlist for "${issue.location.streetName}"`);
                              }}
                              style={{ padding: '7px 12px', borderRadius: '6px', border: '1px solid #3b82f6', background: '#eff6ff', color: '#1d4ed8', fontWeight: 700, fontSize: '12px', cursor: 'pointer' }}
                            >
                              👁️ Watch Street
                            </button>
                          )}
                          {issue.latitude && issue.longitude && (
                            <a
                              className="cd-maps-link"
                              href={`https://www.google.com/maps?q=${issue.latitude},${issue.longitude}`}
                              target="_blank"
                              rel="noreferrer"
                            >
                              🗺️ View on Google Maps
                            </a>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        </>
        )}
      </main>
    </div>
  );
}

export default CitizenDashboard;
