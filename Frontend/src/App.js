import React, { useEffect } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login';
import Signup from './pages/Signup';
import AdminLogin from './pages/AdminLogin';
import ReportIssue from './pages/ReportIssue';
import AdminDashboard from './pages/AdminDashboard';
import CitizenDashboard from './pages/CitizenDashboard';
import AdminLiveDetection from './pages/AdminLiveDetection';
import Analytics from './pages/Analytics';
import Leaderboard from './pages/Leaderboard.js';
import CivicSense2Hub from './pages/CivicSense2Hub';
import PublicTracker from './pages/PublicTracker';
import AccessibilityBar from './components/AccessibilityBar';
import AIChatbot from './components/AIChatbot.js';
import { getAccessibilityPrefs, applyAccessibilityPrefs } from './utils/civic20Store';

function App() {
  useEffect(() => {
    applyAccessibilityPrefs(getAccessibilityPrefs());
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js')
        .then((registration) => {
          console.log('SW registered: ', registration);
        })
        .catch((registrationError) => {
          console.log('SW registration failed: ', registrationError);
        });
    }
  }, []);

  return (
    <Router>
      <Routes>
        {/* Public routes */}
        <Route path="/" element={<Navigate to="/login" />} />
        <Route path="/login" element={<Login />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/admin-login" element={<AdminLogin />} />
        <Route path="/track" element={<PublicTracker mode="track" />} />
        <Route path="/transparency" element={<PublicTracker mode="transparency" />} />
        <Route path="/civicsense-2" element={<CivicSense2Hub />} />

        {/* Citizen routes */}
        <Route path="/report-issue" element={<ReportIssue />} />
        <Route path="/citizen-dashboard" element={<CitizenDashboard />} />
        <Route path="/leaderboard" element={<Leaderboard />} />

        {/* Admin routes */}
        <Route path="/admin-dashboard" element={<AdminDashboard />} />
        <Route path="/admin-live-detection" element={<AdminLiveDetection />} />
        <Route path="/analytics" element={<Analytics />} />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/login" />} />
      </Routes>
      <AccessibilityBar />
      <AIChatbot />
    </Router>
  );
}

export default App;
