import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { LoadingState } from "./components/FeedbackStates";
import { Navbar } from "./components/Navbar";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { CustomerDashboard } from "./pages/CustomerDashboard";
import { EscalationReviewPage } from "./pages/EscalationReviewPage";
import { LoginPage } from "./pages/LoginPage";
import { RegisterPage } from "./pages/RegisterPage";
import { SupportDashboard } from "./pages/SupportDashboard";
import { TicketDetailChatPage } from "./pages/TicketDetailChatPage";

function ProtectedRoute({
  children,
  staffOnly = false,
}: {
  children: React.ReactNode;
  staffOnly?: boolean;
}) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <main className="page-container">
        <LoadingState label="Restoring session..." />
      </main>
    );
  }
  if (!user) {
    return <Navigate to="/login" replace />;
  }
  if (staffOnly && user.role === "customer") {
    return <Navigate to="/dashboard" replace />;
  }
  return <>{children}</>;
}

function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <LoadingState label="Loading..." />;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={user.role === "customer" ? "/dashboard" : "/support"} replace />;
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <div className="app-shell">
          <Navbar />
          <Routes>
            <Route path="/" element={<HomeRedirect />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route
              path="/dashboard"
              element={
                <ProtectedRoute>
                  <CustomerDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/tickets/:ticketId"
              element={
                <ProtectedRoute>
                  <TicketDetailChatPage />
                </ProtectedRoute>
              }
            />
            <Route
              path="/support"
              element={
                <ProtectedRoute staffOnly>
                  <SupportDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/escalations"
              element={
                <ProtectedRoute staffOnly>
                  <EscalationReviewPage />
                </ProtectedRoute>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
