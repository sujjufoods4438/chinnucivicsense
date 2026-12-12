import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import '../styles/Auth.css';
import { API_BASE_URL, API_URL } from '../config';
import LanguageSelector from '../components/LanguageSelector';

function AdminLogin() {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  // If a valid admin session already exists, redirect straight to Admin Dashboard
  useEffect(() => {
    const existingToken = localStorage.getItem('adminToken');
    if (existingToken && existingToken.split('.').length === 3) {
      navigate('/admin-dashboard');
    }
  }, [navigate]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setError('');

    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      setError('Please enter both admin email and password.');
      return;
    }

    setLoading(true);
    const maxRetries = 3;

    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const response = await axios.post(
          `${API_URL}/auth/admin-login`,
          { email: trimmedEmail, password },
          { timeout: 15000 }
        );

        if (response.data?.success && response.data?.token) {
          localStorage.setItem('adminToken', response.data.token);
          localStorage.setItem('adminUser', JSON.stringify(response.data.user || { email: trimmedEmail, role: 'admin' }));
          setLoading(false);
          navigate('/admin-dashboard');
          return;
        }

        setError(response.data?.message || 'Admin login failed');
        setLoading(false);
        return;
      } catch (err) {
        // Fail immediately on 4xx client/credential errors instead of freezing for 6+ seconds
        if (err.response && err.response.status >= 400 && err.response.status < 500) {
          const errorMsg = err.response.data?.message || err.response.data?.error || 'Invalid admin credentials';
          setError(`❌ ${errorMsg}. Verify you are using an authorized Admin email & password.`);
          setLoading(false);
          return;
        }

        if (attempt === maxRetries) {
          if (err.response) {
            setError(err.response.data?.message || err.response.data?.error || 'Admin login server error');
          } else if (err.request) {
            setError(`Backend waking up or unreachable... Try again in 30s (${API_BASE_URL})`);
          } else {
            setError('Connection error: ' + err.message);
          }
          setLoading(false);
          return;
        }

        await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
      }
    }

    setLoading(false);
  };

  return (
    <div className="auth-container">
      <div className="auth-box">
        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '10px' }}>
          <LanguageSelector />
        </div>
        <h2>{t('cs2.login.adminHeading')}</h2>
        <form onSubmit={handleAdminLogin}>
          <div className="form-group">
            <label>{t('cs2.login.emailLabel')}:</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Enter admin email"
              autoComplete="username"
              required
            />
          </div>
          <div className="form-group">
            <label>{t('cs2.login.passwordLabel')}:</label>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter admin password"
                autoComplete="current-password"
                style={{ width: '100%', paddingRight: '42px' }}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                style={{
                  position: 'absolute',
                  right: '8px',
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  fontSize: '15px',
                  padding: '4px',
                  width: 'auto',
                  color: '#475569',
                }}
              >
                {showPassword ? '🙈' : '👁️'}
              </button>
            </div>
          </div>
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={loading}>
            {loading ? t('cs2.login.loggingIn') : t('cs2.login.adminLoginBtn')}
          </button>
        </form>
        <p>
          {t('cs2.login.citizenLogin')} <Link to="/login">{t('cs2.login.clickHere')}</Link>
        </p>
      </div>
    </div>
  );
}

export default AdminLogin;
