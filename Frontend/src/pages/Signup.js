import React, { useState } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { API_BASE_URL, API_URL } from '../config';
import LanguageSelector from '../components/LanguageSelector';
import '../styles/Auth.css';

function Signup() {
  const { t } = useTranslation();
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    password: '',
    confirmPassword: ''
  });
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value
    });
  };

  const handleSignup = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (formData.password !== formData.confirmPassword) {
      setError('Passwords do not match');
      setLoading(false);
      return;
    }

    const maxRetries = 3;
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const trimmedEmail = formData.email.trim().toLowerCase();
        const response = await axios.post(`${API_URL}/auth/signup`, {
          name: formData.name,
          email: trimmedEmail,
          password: formData.password,
          confirmPassword: formData.confirmPassword
        });

        if (response.data.success) {
          localStorage.setItem('token', response.data.token);
          localStorage.setItem('user', JSON.stringify(response.data.user));
          navigate('/citizen-dashboard');
          return;
        }
      } catch (err) {
        console.log(`Signup attempt ${attempt} failed:`, err.message);
        if (attempt === maxRetries) {
          if (err.response) {
            setError(err.response.data.message || 'Signup failed');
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
        <h2>{t('cs2.login.signupHeading')}</h2>
        <form onSubmit={handleSignup}>
          <div className="form-group">
            <label>{t('cs2.login.nameLabel')}:</label>
            <input
              type="text"
              name="name"
              value={formData.name}
              onChange={handleChange}
              required
            />
          </div>
          <div className="form-group">
            <label>{t('cs2.login.emailLabel')}:</label>
            <input
              type="email"
              name="email"
              value={formData.email}
              onChange={handleChange}
              required
            />
          </div>
          <div className="form-group">
            <label>{t('cs2.login.passwordLabel')}:</label>
            <input
              type="password"
              name="password"
              value={formData.password}
              onChange={handleChange}
              required
            />
          </div>
          <div className="form-group">
            <label>{t('cs2.login.confirmPasswordLabel')}:</label>
            <input
              type="password"
              name="confirmPassword"
              value={formData.confirmPassword}
              onChange={handleChange}
              required
            />
          </div>
          {error && <p className="error">{error}</p>}
          <button type="submit" disabled={loading}>
            {loading ? t('cs2.login.creatingAccount') : t('cs2.login.signupBtn')}
          </button>
        </form>
        <p>
          {t('cs2.login.haveAccount')} <Link to="/login">{t('cs2.login.loginHere')}</Link>
        </p>
      </div>
    </div>
  );
}

export default Signup;
