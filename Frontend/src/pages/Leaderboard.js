import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { API_URL } from '../config';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSelector from '../components/LanguageSelector';
import {
  getMergedLeaderboard,
  registerCitizenOnLeaderboard,
} from '../utils/civicStore';

const Leaderboard = () => {
  const { t } = useTranslation();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [citizenIdInput, setCitizenIdInput] = useState('');
  const [citizenNameInput, setCitizenNameInput] = useState('');
  const [statusMsg, setStatusMsg] = useState('');
  const [highlightId, setHighlightId] = useState('');
  const navigate = useNavigate();

  const currentUser = (() => {
    try {
      return JSON.parse(localStorage.getItem('user') || '{}');
    } catch {
      return {};
    }
  })();

  const loadLeaderboard = useCallback(async () => {
    setLoading(true);
    let backendUsers = [];
    try {
      const response = await axios.get(`${API_URL}/auth/leaderboard`, { timeout: 12000 });
      if (response.data?.success && Array.isArray(response.data.data)) {
        backendUsers = response.data.data;
      }
    } catch (err) {
      console.warn('Leaderboard API fallback active:', err.message);
    }

    const storedUser = (() => {
      try {
        return JSON.parse(localStorage.getItem('user') || '{}');
      } catch {
        return {};
      }
    })();
    const merged = getMergedLeaderboard(backendUsers, storedUser);
    setUsers(merged);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  const handleRegisterId = (e) => {
    e.preventDefault();
    const idVal = citizenIdInput.trim();
    if (!idVal) return;

    registerCitizenOnLeaderboard({
      citizenId: idVal,
      name: citizenNameInput.trim() || currentUser.name || idVal,
      email: currentUser.email || '',
    });

    setHighlightId(idVal.toLowerCase());
    setStatusMsg(`✅ Citizen ID "${idVal}" is now registered & highlighted on the Leaderboard!`);
    setCitizenIdInput('');
    setCitizenNameInput('');
    loadLeaderboard();
  };

  const myIndex = users.findIndex(
    (u) =>
      (currentUser.id && (u._id === currentUser.id || u.citizenId === currentUser.id)) ||
      (currentUser.email && u.email?.toLowerCase() === currentUser.email.toLowerCase()) ||
      (currentUser.name && u.name?.toLowerCase() === currentUser.name.toLowerCase())
  );
  const myProfile = myIndex >= 0 ? users[myIndex] : null;

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #0f172a 100%)',
      padding: '32px 20px',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      color: '#f8fafc',
    }}>
      <div style={{ maxWidth: '960px', margin: '0 auto' }}>
        {/* Top Navigation Bar */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '24px' }}>
          <button
            onClick={() => navigate('/citizen-dashboard')}
            style={{ padding: '9px 16px', background: 'rgba(255,255,255,0.1)', color: '#fff', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '8px', cursor: 'pointer', fontWeight: 600 }}
          >
            ← Back to Dashboard
          </button>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            <LanguageSelector dark />
            <button
              onClick={() => navigate('/report-issue')}
              style={{ padding: '9px 16px', background: '#10b981', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 700 }}
            >
              🎫 {t('cs2.nav.report')}
            </button>
            <button
              onClick={() => navigate('/citizen-dashboard?tab=community')}
              style={{ padding: '9px 16px', background: '#0ea5e9', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 700 }}
            >
              🌍 {t('cs2.nav.community')}
            </button>
            <button
              onClick={() => navigate('/analytics')}
              style={{ padding: '9px 16px', background: '#8b5cf6', color: '#fff', border: 'none', borderRadius: '8px', cursor: 'pointer', fontWeight: 700 }}
            >
              📊 {t('cs2.nav.analytics')}
            </button>
          </div>
        </div>

        {/* Header */}
        <div style={{ textAlign: 'center', marginBottom: '26px' }}>
          <h1 style={{ fontSize: '32px', fontWeight: 800, margin: '0 0 8px 0', background: 'linear-gradient(90deg, #fbbf24, #38bdf8, #34d399)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            {t('cs2.leaderboard.title')}
          </h1>
          <p style={{ color: '#94a3b8', margin: 0 }}>
            {t('cs2.leaderboard.subtitle')}
          </p>
        </div>

        {/* My Current Rank & ID Summary Card */}
        {myProfile && (
          <div style={{
            background: 'linear-gradient(135deg, rgba(16,185,129,0.18), rgba(56,189,248,0.15))',
            border: '1px solid rgba(52,211,153,0.5)',
            borderRadius: '16px',
            padding: '20px 24px',
            marginBottom: '24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '16px',
          }}>
            <div>
              <div style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '1px', color: '#34d399', fontWeight: 800 }}>
                ⭐ Your Live Leaderboard Standing
              </div>
              <div style={{ fontSize: '22px', fontWeight: 800, marginTop: '4px' }}>
                Rank #{myIndex + 1} — {myProfile.name}
              </div>
              <div style={{ fontSize: '13px', color: '#cbd5e1', marginTop: '4px', fontFamily: 'monospace' }}>
                Citizen ID: <strong style={{ color: '#38bdf8' }}>{myProfile.citizenId}</strong>
                {myProfile.email ? ` • ${myProfile.email}` : ''}
              </div>
              {myProfile.raisedTokens && myProfile.raisedTokens.length > 0 && (
                <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '10px' }}>
                  {myProfile.raisedTokens.slice(0, 5).map((tk) => (
                    <span key={tk} style={{ padding: '3px 10px', borderRadius: '6px', background: '#0f172a', border: '1px solid #38bdf8', color: '#38bdf8', fontSize: '11px', fontFamily: 'monospace', fontWeight: 700 }}>
                      🎫 {tk}
                    </span>
                  ))}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '28px', fontWeight: 800, color: '#fbbf24' }}>{myProfile.reportsCount || 0}</div>
                <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase' }}>Tokens Raised</div>
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontSize: '28px', fontWeight: 800, color: '#34d399' }}>{myProfile.points || 0}</div>
                <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase' }}>Total Points</div>
              </div>
            </div>
          </div>
        )}

        {/* Register / Enter Your Citizen ID Form */}
        <form
          onSubmit={handleRegisterId}
          style={{
            background: 'rgba(255,255,255,0.05)',
            border: '1px solid rgba(255,255,255,0.12)',
            borderRadius: '14px',
            padding: '18px 20px',
            marginBottom: '24px',
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '14px', marginBottom: '10px', color: '#e2e8f0' }}>
            {t('cs2.leaderboard.registerTitle')}
          </div>
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <input
              type="text"
              value={citizenIdInput}
              onChange={(e) => setCitizenIdInput(e.target.value)}
              placeholder="Enter Citizen ID (e.g. CIT-2026-001 or your Email/ID)"
              style={{ flex: 2, minWidth: '220px', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: '#0f172a', color: '#fff', fontSize: '14px' }}
              required
            />
            <input
              type="text"
              value={citizenNameInput}
              onChange={(e) => setCitizenNameInput(e.target.value)}
              placeholder="Display Name (optional)"
              style={{ flex: 1, minWidth: '160px', padding: '10px 12px', borderRadius: '8px', border: '1px solid rgba(255,255,255,0.2)', background: '#0f172a', color: '#fff', fontSize: '14px' }}
            />
            <button
              type="submit"
              style={{ padding: '10px 18px', borderRadius: '8px', border: 'none', background: '#f59e0b', color: '#0f172a', fontWeight: 800, cursor: 'pointer' }}
            >
              {t('cs2.leaderboard.registerBtn')}
            </button>
          </div>
          {statusMsg && (
            <div style={{ marginTop: '10px', fontSize: '13px', color: '#34d399', fontWeight: 600 }}>
              {statusMsg}
            </div>
          )}
        </form>

        {/* Leaderboard List */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: '48px', color: '#94a3b8' }}>Loading civic heroes...</div>
        ) : users.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '48px', color: '#94a3b8', background: 'rgba(255,255,255,0.04)', borderRadius: '14px' }}>
            No entries yet. Submit your first civic issue or enter your Citizen ID above!
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {users.map((u, index) => {
              const isMe =
                (currentUser.id && (u._id === currentUser.id || u.citizenId === currentUser.id)) ||
                (currentUser.email && u.email?.toLowerCase() === currentUser.email.toLowerCase()) ||
                (highlightId && String(u.citizenId || u._id).toLowerCase() === highlightId);

              const medal = index === 0 ? '🥇' : index === 1 ? '🥈' : index === 2 ? '🥉' : `#${index + 1}`;
              const borderColor = isMe
                ? '#34d399'
                : index === 0
                  ? '#f59e0b'
                  : index === 1
                    ? '#94a3b8'
                    : index === 2
                      ? '#ea580c'
                      : 'rgba(255,255,255,0.08)';

              return (
                <div
                  key={`${u._id}_${index}`}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '14px',
                    padding: '16px 20px',
                    background: isMe
                      ? 'rgba(16,185,129,0.14)'
                      : index === 0
                        ? 'rgba(245,158,11,0.12)'
                        : 'rgba(255,255,255,0.04)',
                    border: `2px solid ${borderColor}`,
                    borderRadius: '14px',
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flex: 1, minWidth: '240px' }}>
                    <div style={{ fontSize: '24px', fontWeight: 800, color: '#fbbf24', width: '44px', textAlign: 'center' }}>
                      {medal}
                    </div>
                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <h3 style={{ margin: 0, fontSize: '17px', color: '#fff', fontWeight: 700 }}>{u.name}</h3>
                        {isMe && (
                          <span style={{ padding: '2px 8px', borderRadius: '10px', background: '#10b981', color: '#fff', fontSize: '10px', fontWeight: 800 }}>
                            YOU
                          </span>
                        )}
                        <span style={{ padding: '2px 8px', borderRadius: '6px', background: 'rgba(56,189,248,0.15)', color: '#38bdf8', fontSize: '11px', fontFamily: 'monospace', fontWeight: 700 }}>
                          ID: {String(u.citizenId || u._id).slice(0, 20)}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '6px' }}>
                        {(u.badges || ['Verified Citizen']).map((badge, i) => (
                          <span key={i} style={{ padding: '2px 8px', background: 'rgba(99,102,241,0.2)', color: '#c7d2fe', borderRadius: '10px', fontSize: '11px', fontWeight: 600 }}>
                            🌟 {badge}
                          </span>
                        ))}
                        {(u.raisedTokens || []).slice(0, 3).map((tk) => (
                          <span key={tk} style={{ padding: '2px 8px', background: '#0f172a', border: '1px solid #334155', color: '#38bdf8', borderRadius: '6px', fontSize: '11px', fontFamily: 'monospace' }}>
                            🎫 {tk}
                          </span>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: '20px', alignItems: 'center' }}>
                    <div style={{ textAlign: 'right' }}>
                      <div style={{ fontSize: '16px', fontWeight: 700, color: '#cbd5e1' }}>
                        {u.reportsCount || 0} reports
                      </div>
                      <div style={{ fontSize: '11px', color: '#64748b' }}>Community Verified</div>
                    </div>
                    <div style={{ textAlign: 'right', minWidth: '72px' }}>
                      <div style={{ fontSize: '24px', fontWeight: 800, color: '#34d399' }}>{u.points || 0}</div>
                      <div style={{ fontSize: '10px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px' }}>
                        Points
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default Leaderboard;
