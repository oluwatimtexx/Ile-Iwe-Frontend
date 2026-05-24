import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import './App.css';

import { LandingPage } from './pages/LandingPage';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { TutorDashboard } from './pages/dashboards/TutorDashboard';
import { LearnerDashboard } from './pages/dashboards/LearnerDashboard';
import { AdminDashboard } from './pages/dashboards/AdminDashboard';
import { TutorSearchPage } from './pages/TutorSearchPage';
import { TutorProfilePage } from './pages/TutorProfilePage';
import { MessagingPage } from './pages/MessagingPage';
import { VideoCallPage } from './pages/VideoCallPage';
import { AuthProvider, RequireAuth } from './auth';
import { ToastProvider } from './components/Toast';

function App() {
  return (
    <Router>
      <ToastProvider>
        <AuthProvider>
          <div className="min-h-screen bg-gray-50 text-gray-900">
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/dashboard/tutor"
              element={
                <RequireAuth allowedRoles={['TUTOR']}>
                  <TutorDashboard />
                </RequireAuth>
              }
            />
            <Route
              path="/dashboard/learner"
              element={
                <RequireAuth allowedRoles={['LEARNER']}>
                  <LearnerDashboard />
                </RequireAuth>
              }
            />
            <Route
              path="/dashboard/admin"
              element={
                <RequireAuth allowedRoles={['ADMIN']}>
                  <AdminDashboard />
                </RequireAuth>
              }
            />
            <Route
              path="/tutors"
              element={
                <RequireAuth>
                  <TutorSearchPage />
                </RequireAuth>
              }
            />
            <Route
              path="/tutors/:tutorId"
              element={
                <RequireAuth>
                  <TutorProfilePage />
                </RequireAuth>
              }
            />
            <Route
              path="/messages/:connectionId"
              element={
                <RequireAuth>
                  <MessagingPage />
                </RequireAuth>
              }
            />
            <Route
              path="/video/:videoToken"
              element={
                <RequireAuth>
                  <VideoCallPage />
                </RequireAuth>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </AuthProvider>
      </ToastProvider>
    </Router>
  );
}

export default App;
