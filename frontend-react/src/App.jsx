import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import DashboardPage from './pages/DashboardPage';
import NgoDashboardPage from './pages/NgoDashboardPage';
import VolunteerDashboardPage from './pages/VolunteerDashboardPage';
import VolunteerProfilePage from './pages/VolunteerProfilePage';
import LoginPage from './pages/LoginPage';
import PrivacyPage from './pages/PrivacyPage';
import AdminPage from './pages/AdminPage';
import MapPage from './pages/MapPage';
import SignupPage from './pages/SignupPage';
import DemoBanner from './components/DemoBanner';
import ApiService from './services/api';

function AdminOnly({ children }) {
  const isAdmin = ApiService.getAuthSession()?.role === 'admin';
  return isAdmin || ApiService.isMockMode() ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <DemoBanner />
      <Routes>
        {/* Public Project Landing Page as the Root Route */}
        <Route path="/" element={<LandingPage />} />

        {/* Public Sign-Up (Volunteer & NGO) */}
        <Route path="/signup" element={<SignupPage />} />

        {/* Public Reports Map */}
        <Route path="/map" element={<MapPage />} />

        {/* Privacy Policy */}
        <Route path="/privacy" element={<PrivacyPage />} />

        {/* Admin Verification Console */}
        <Route path="/admin" element={<AdminPage />} />

        {/* Email OTP Authentication */}
        <Route path="/login" element={<LoginPage />} />

        {/* Dedicated Role-Specific NGO Dashboard */}
        <Route path="/ngo-dashboard" element={<NgoDashboardPage />} />

        {/* Dedicated Role-Specific Volunteer Dashboard & Profile */}
        <Route path="/volunteer-dashboard" element={<VolunteerDashboardPage />} />
        <Route path="/volunteer-profile" element={<VolunteerProfilePage />} />

        {/* All reports, for the admin */}
        <Route path="/dashboard" element={<AdminOnly><DashboardPage /></AdminOnly>} />

        {/* Catch-all redirect to public landing page */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
