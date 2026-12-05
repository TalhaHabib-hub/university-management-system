import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import "./index.css";
import { AuthProvider, useAuth } from "./lib/auth";
import { ToastProvider, Spinner } from "./components/ui";
import Shell from "./layout/Shell";
import { Login, Register, Forgot, Reset, VerifyEmail } from "./pages/AuthPages";
import { ROUTES, canAccess } from "./routes";

function Guard({ children }: { children: React.ReactElement }) {
  const { user, loading } = useAuth();
  if (loading)
    return (
      <div className="flex h-screen items-center justify-center">
        <Spinner className="h-8 w-8 text-gold" />
      </div>
    );
  return user ? children : <Navigate to="/login" replace />;
}
function Public({ children }: { children: React.ReactElement }) {
  const { user, loading } = useAuth();
  if (loading) return null;
  return user ? <Navigate to="/dashboard" replace /> : children;
}
function RoleGate({
  path,
  children,
}: {
  path: string;
  children: React.ReactElement;
}) {
  const { user } = useAuth();
  if (!user || !canAccess(path, user.role))
    return (
      <div className="py-20 text-center">
        <h1 className="font-display text-2xl font-bold">Access denied</h1>
        <p className="mt-2 text-sm text-ink">
          Your role does not have access to this page.
        </p>
      </div>
    );
  return children;
}
export default function App() {
  return (
    <Routes>
      <Route
        path="/login"
        element={
          <Public>
            <Login />
          </Public>
        }
      />
      <Route
        path="/register"
        element={
          <Public>
            <Register />
          </Public>
        }
      />
      <Route
        path="/forgot-password"
        element={
          <Public>
            <Forgot />
          </Public>
        }
      />
      <Route path="/reset-password" element={<Reset />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route
        element={
          <Guard>
            <Shell />
          </Guard>
        }
      >
        <Route path="/" element={<Navigate to="/dashboard" replace />} />
        {ROUTES.map((r) => (
          <Route
            key={r.to}
            path={r.to}
            element={<RoleGate path={r.to}>{r.element}</RoleGate>}
          />
        ))}
        <Route
          path="*"
          element={
            <div className="py-20 text-center">
              <h1 className="font-display text-2xl font-bold">
                Page not found
              </h1>
            </div>
          }
        />
      </Route>
    </Routes>
  );
}
ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  </React.StrictMode>,
);
