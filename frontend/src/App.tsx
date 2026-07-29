import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import LoginPage from "@/pages/login";
import SignupPage from "@/pages/signup";
import ForgotPasswordPage from "@/pages/forgot-password";
import SaaSDataMasking from "@/pages/dashboard";
import AccountPage from "@/pages/account";

// Wrapper for routes that require authentication
function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const userEmail = localStorage.getItem("user_email");
  if (!userEmail) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

// Wrapper for login/signup pages to redirect authenticated users to dashboard
function PublicRoute({ children }: { children: React.ReactNode }) {
  const userEmail = localStorage.getItem("user_email");
  if (userEmail) {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route 
          path="/login" 
          element={
            <PublicRoute>
              <LoginPage />
            </PublicRoute>
          } 
        />
        <Route 
          path="/signup" 
          element={
            <PublicRoute>
              <SignupPage />
            </PublicRoute>
          } 
        />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route 
          path="/dashboard" 
          element={
            <ProtectedRoute>
              <SaaSDataMasking />
            </ProtectedRoute>
          } 
        />
        <Route 
          path="/account" 
          element={
            <ProtectedRoute>
              <AccountPage />
            </ProtectedRoute>
          } 
        />
        {/* Fallback redirection */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
