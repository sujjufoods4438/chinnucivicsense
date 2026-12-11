import React, { useState } from 'react';
import axios from 'axios';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { API_BASE_URL, API_URL } from '../config';
import { getLoginLockout, recordLoginAttempt } from '../utils/civic20Store';
import LanguageSelector from '../components/LanguageSelector';
import '../styles/Auth.css';

function Login() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const redirectParam = new URLSearchParams(location.search).get('redirect');
  const fromWhatsApp =
    Boolean(redirectParam && redirectParam.includes('from=whatsapp')) ||
    new URLSearchParams(location.search).get('from') === 'whatsapp';

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');

    // CivicSense 2.0 Feature 33: Brute-Force Login Lockout Protection
    const lock = getLoginLockout();
    if (lock.lockedUntil && lock.lockedUntil > Date.now()) {
      const secs = Math.ceil((lock.lockedUntil - Date.now()) / 1000);
      setError(`🔒 Account temporarily locked after 5 failed attempts. Please wait ${secs}s before retrying.`);
      return;
    }

    setLoading(true);

    const maxRetries = 3;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const trimmedEmail = email.trim().toLowerCase();
        const response = await axios.post(`${API_URL}/auth/login`, {
          email: trimmedEmail,
          password
        });

        if (response.data.success) {
          recordLoginAttempt(true);
          localStorage.setItem('token', response.data.token);
          localStorage.setItem('user', JSON.stringify(response.data.user));
          navigate(redirectParam || '/citizen-dashboard');
          return;
        }
      } catch (err) {
        console.log(`Login attempt ${attempt} failed:`, err.message);
        if (attempt === maxRetries) {
          console.error('All login attempts failed:', err);
          if (err.response) {
            const lockState = recordLoginAttempt(false);
            const errorMsg = err.response.data.message || err.response.data.error || 'Login failed';
            setError(
              lockState.lockedUntil
                ? '🔒 5 failed login attempts — login locked for 2 minutes for your security.'
                : `${errorMsg} (${lockState.failedAttempts}/5 attempts)`
            );
          } else if (err.request) {
            setError(`Backend waking up... Try again in 60s (${API_BASE_URL})`);
          } else {
            setError('Connection error: ' + err.message);
          }
          break;
        }
        
        await new Promise(resolve => setTimeout(resolve, 2000 * attempt));
      };
    }
    
    setLoading(false);
  };

  return (
    <div className="auth-container">
      <div className="auth-box">
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
          <LanguageSelector />
        </div>
        <h2>{t('cs2.login.heading')}</h2>
        {fromWhatsApp && (
          <div
            style={{
              marginBottom: '12px',
              padding: '9px 12px',
              borderRadius: '8px',
              background: '#ecfdf5',
              border: '1px solid #10b981',
              color: '#065f46',
              fontSize: '12.5px',
              fontWeight: 700,
            }}
          >
            💬 Redirected from WhatsApp Web — sign in once to open your linked CivicSense Dashboard!
          </div>
        )}
        <form onSubmit={handleLogin}>
          <div className="form-group">
            <label>{t('cs2.login.emailLabel')}:</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <div className="form-group">
            <label>{t('cs2.login.passwordLabel')}:</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={loading}>
            {loading ? t('cs2.login.loggingIn') : t('cs2.login.loginBtn')}
          </button>
        </form>
        <p>
          {t('cs2.login.noAccount')} <Link to="/signup">{t('cs2.login.signupHere')}</Link>
        </p>
        <p>
          {t('cs2.login.areYouAdmin')} <Link to="/admin-login">{t('cs2.login.adminLoginBtn')}</Link>
        </p>
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid #e2e8f0', display: 'flex', flexDirection: 'column', gap: 6, fontSize: 13 }}>
          <Link to="/track" style={{ color: '#2563eb', fontWeight: 700 }}>{t('cs2.login.guestTrackLink')}</Link>
          <Link to="/transparency" style={{ color: '#059669', fontWeight: 700 }}>{t('cs2.login.transparencyLink')}</Link>
          <Link to="/civicsense-2" style={{ color: '#7c3aed', fontWeight: 700 }}>{t('cs2.login.hubLink')}</Link>
        </div>
      </div>
    </div>
  );
}

export default Login;
