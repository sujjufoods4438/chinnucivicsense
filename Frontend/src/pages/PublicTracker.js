import React, { useState, useMemo } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { QRCodeCanvas } from 'qrcode.react';
import {
  getCategoryMeta,
  mergeWithLocalIssues,
  getCityBenchmarkIssues,
} from '../utils/civicStore';
import {
  buildComplaintTimeline,
  downloadIssueReceiptPDF,
  getIssueRatings,
  rateIssueResolution,
  speakAloud,
} from '../utils/civic20Store';
import '../styles/CivicSense2.css';

function PublicTracker({ mode = 'track' }) {
  const navigate = useNavigate();
  const location = useLocation();
  const initialToken = new URLSearchParams(location.search).get('token') || '';
  const allIssues = useMemo(() => mergeWithLocalIssues(getCityBenchmarkIssues()), []);
  const [tokenQuery, setTokenQuery] = useState(initialToken || allIssues[0]?.tokenId || '');
  const [ratings, setRatings] = useState(getIssueRatings);
  const [toast, setToast] = useState('');

  const matched = useMemo(() => {
    const q = tokenQuery.trim().toLowerCase();
    if (!q) return null;
    return allIssues.find(
      (i) => (i.tokenId || '').toLowerCase() === q || (i._id || '').toLowerCase() === q
    );
  }, [allIssues, tokenQuery]);

  const wards = useMemo(() => {
    const map = {};
    allIssues.forEach((i) => {
      const area = i.location?.area || i.location?.city || 'City Ward';
      if (!map[area]) map[area] = { area, total: 0, resolved: 0, votes: 0 };
      map[area].total += 1;
      if (i.status === 'resolved') map[area].resolved += 1;
      map[area].votes += i.votes || 0;
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [allIssues]);

  const isTransparency = mode === 'transparency' || location.pathname === '/transparency';

  return (
    <div className="cs2-root">
      {toast && <div className="cs2-toast">{toast}</div>}
      <div className="cs2-shell" style={{ maxWidth: 1040 }}>
        <header className="cs2-hero">
          <div>
            <div className="cs2-badge">🏛️ Open Public Portal — No Login Required</div>
            <h1>{isTransparency ? '🏛️ Public Ward Transparency Scorecard' : '🔍 Guest Civic Token Tracker'}</h1>
            <p>
              {isTransparency
                ? 'Open municipal accountability: live ward resolution rates, SLA performance & verified civic tokens'
                : 'Enter any raised CivicSense Token ID to view its live action timeline, SHA-256 proof & PDF receipt'}
            </p>
          </div>
          <div className="cs2-hero-actions">
            <button className="cs2-btn cs2-btn-primary" onClick={() => navigate(isTransparency ? '/track' : '/transparency')}>
              {isTransparency ? '🔍 Track Token' : '🏛️ Public Transparency'}
            </button>
            <button className="cs2-btn cs2-btn-gold" onClick={() => navigate('/civicsense-2')}>🚀 CivicSense 2.0 Hub</button>
            <button className="cs2-btn" onClick={() => navigate('/login')}>👤 Citizen Login</button>
          </div>
        </header>

        {!isTransparency ? (
          <div className="cs2-card">
            <h2 className="cs2-card-title"><span>🎫 Enter Guest Tracking Token Code</span></h2>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 16 }}>
              <input
                className="cs2-input"
                style={{ flex: 1, minWidth: 240 }}
                value={tokenQuery}
                onChange={(e) => setTokenQuery(e.target.value)}
                placeholder="e.g. CS-GRB-2612-1042"
              />
              {matched && (
                <>
                  <button className="cs2-btn cs2-btn-gold" onClick={() => downloadIssueReceiptPDF(matched)}>
                    📄 Download PDF Receipt
                  </button>
                  <button
                    className="cs2-btn cs2-btn-primary"
                    onClick={() => speakAloud(`Token ${matched.tokenId}. Issue category ${getCategoryMeta(matched.issueType).label}. Current status is ${matched.status}. Location ${matched.location?.streetName}.`)}
                  >
                    🔊 Read Aloud
                  </button>
                </>
              )}
            </div>

            {/* Quick sample token pills */}
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 18 }}>
              <span style={{ fontSize: 12, color: '#94a3b8', alignSelf: 'center' }}>Recent Tokens:</span>
              {allIssues.slice(0, 5).map((i) => (
                <button key={i._id} className="cs2-btn" style={{ padding: '4px 10px', fontSize: 11.5 }} onClick={() => setTokenQuery(i.tokenId)}>
                  🎫 {i.tokenId}
                </button>
              ))}
            </div>

            {matched ? (
              <div className="cs2-grid-2">
                <div className="cs2-list-row">
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                    <span className="cs2-pill cs2-pill-cyan">🎫 {matched.tokenId}</span>
                    <span className={`cs2-pill ${matched.status === 'resolved' ? 'cs2-pill-green' : 'cs2-pill-amber'}`}>
                      {(matched.status || 'reported').toUpperCase()}
                    </span>
                  </div>
                  <h3 style={{ margin: '0 0 8px 0' }}>
                    {getCategoryMeta(matched.issueType).icon} {getCategoryMeta(matched.issueType).label}: {matched.title}
                  </h3>
                  <p style={{ fontSize: 13, color: '#cbd5e1', lineHeight: 1.5 }}>{matched.description}</p>
                  <div style={{ fontSize: 12, color: '#94a3b8', marginBottom: 12 }}>
                    📍 {matched.location?.streetName}, {matched.location?.area}, {matched.location?.city}
                  </div>
                  <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
                    <div style={{ background: '#fff', padding: 8, borderRadius: 8 }}>
                      <QRCodeCanvas value={`${window.location.origin}/track?token=${matched.tokenId}`} size={84} />
                    </div>
                    <div style={{ fontSize: 12, color: '#94a3b8' }}>
                      <strong style={{ color: '#34d399' }}>🔐 Integrity Proof</strong>
                      <div>Scan QR to share official live status.</div>
                      <div style={{ marginTop: 6 }}>
                        Rate Service:{' '}
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => {
                              setRatings(rateIssueResolution(matched.tokenId, s));
                              setToast(`⭐ Thanks for rating ${matched.tokenId}: ${s}/5!`);
                              setTimeout(() => setToast(''), 2500);
                            }}
                            style={{ background: 'transparent', border: 'none', cursor: 'pointer', fontSize: 16, color: (ratings[matched.tokenId]?.stars || 0) >= s ? '#fbbf24' : '#475569' }}
                          >
                            ★
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="cs2-list-row">
                  <h3 style={{ margin: '0 0 12px 0', fontSize: 15 }}>⏱️ Complaint Action Timeline</h3>
                  {buildComplaintTimeline(matched).map((st, idx) => (
                    <div key={idx} style={{ display: 'flex', gap: 10, marginBottom: 12, fontSize: 13 }}>
                      <span>{st.done ? '✅' : '⏳'}</span>
                      <div>
                        <strong style={{ color: st.done ? '#34d399' : '#fbbf24' }}>{st.step}</strong>
                        <div style={{ fontSize: 12, color: '#94a3b8' }}>{st.detail}</div>
                        <div style={{ fontSize: 11, color: '#64748b' }}>{st.time}</div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: 36, color: '#94a3b8' }}>
                No token found matching <code>{tokenQuery}</code>. Click any recent token pill above to preview.
              </div>
            )}
          </div>
        ) : (
          <div className="cs2-grid-2">
            {wards.map((w) => {
              const rate = w.total ? Math.round((w.resolved / w.total) * 100) : 0;
              return (
                <div key={w.area} className="cs2-card">
                  <div className="cs2-card-title">
                    <span>📍 {w.area}</span>
                    <span className={`cs2-pill ${rate >= 60 ? 'cs2-pill-green' : 'cs2-pill-amber'}`}>{rate}% Resolved</span>
                  </div>
                  <div style={{ fontSize: 13, color: '#94a3b8', marginBottom: 8 }}>
                    Total Tokens: <strong>{w.total}</strong> • Resolved: <strong>{w.resolved}</strong> • Citizen Upvotes: <strong>👍 {w.votes}</strong>
                  </div>
                  <div className="cs2-meter">
                    <div className="cs2-meter-fill" style={{ width: `${rate}%`, background: rate >= 60 ? '#10b981' : '#f59e0b' }} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export default PublicTracker;
