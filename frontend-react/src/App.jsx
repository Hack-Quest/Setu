import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import PrivacyPage from './pages/PrivacyPage';
import SignupPage from './pages/SignupPage';
import StatusPage from './pages/StatusPage';
import DemoBanner from './components/DemoBanner';
import ApiService from './services/api';
const DashboardPage = React.lazy(() => import('./pages/DashboardPage'));
const NgoDashboardPage = React.lazy(() => import('./pages/NgoDashboardPage'));
const VolunteerDashboardPage = React.lazy(() => import('./pages/VolunteerDashboardPage'));
const VolunteerProfilePage = React.lazy(() => import('./pages/VolunteerProfilePage'));
const AdminPage = React.lazy(() => import('./pages/AdminPage'));
const MapPage = React.lazy(() => import('./pages/MapPage'));

function AdminOnly({ children }) {
  const isAdmin = ApiService.getAuthSession()?.role === 'admin';
  return isAdmin || ApiService.isMockMode() ? children : <Navigate to="/login" replace />;
}

export default function App() {
  return (
    <BrowserRouter>
      <DemoBanner />
      <React.Suspense
        fallback={
          <p role="status" className="p-8 text-center">
            Loading SETU…
          </p>
        }
      >
        <Routes>
          {/* Public Project Landing Page as the Root Route */}
          <Route path="/" element={<LandingPage />} />

          {/* Public Sign-Up (Volunteer & NGO) */}
          <Route path="/signup" element={<SignupPage />} />

          {/* Public Reports Map */}
          <Route path="/map" element={<MapPage />} />

          {/* Progress of one report, by its reference */}
          <Route path="/status" element={<StatusPage />} />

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
          <Route
            path="/dashboard"
            element={
              <AdminOnly>
                <DashboardPage />
              </AdminOnly>
            }
          />

          {/* Catch-all redirect to public landing page */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </React.Suspense>
    </BrowserRouter>
  );
}
