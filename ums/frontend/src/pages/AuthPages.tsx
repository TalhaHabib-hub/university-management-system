import React, { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { GraduationCap } from "lucide-react";
import { useAuth } from "../lib/auth";
import { post, errMsg } from "../lib/api";
import { Field, Input, Spinner, useToast } from "../components/ui";
import { BRAND } from "../layout/Shell";

function Frame({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-screen">
      <div className="relative hidden w-1/2 flex-col justify-between overflow-hidden bg-navy-deep p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-gold/10" />
        <div className="absolute -bottom-32 -left-16 h-96 w-96 rounded-full bg-white/5" />
        <div className="relative flex items-center gap-3">
          {BRAND.logo ? (
            <img src={BRAND.logo} alt="" className="h-12 w-12 object-contain" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gold text-navy-deep">
              <GraduationCap className="h-7 w-7" />
            </div>
          )}
          <span className="font-display text-2xl font-semibold">
            {BRAND.name}
          </span>
        </div>
        <div className="relative">
          <h2 className="font-display text-4xl font-bold leading-tight">
            One campus.
            <br />
            <span className="text-gold">One connected system.</span>
          </h2>
          <p className="mt-4 max-w-md text-navy-200">
            Admissions, academics, finance, library, hostel and more — with a
            portal for every role.
          </p>
        </div>
        <div className="relative text-xs text-navy-400">
          Secure, role-based access
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center bg-warm p-6 dark:bg-navy-deep">
        <div className="card w-full max-w-md p-8">
          <h1 className="font-display text-2xl font-bold text-navy dark:text-white">
            {title}
          </h1>
          {subtitle && (
            <p className="mb-6 mt-1 text-sm text-ink dark:text-navy-300">
              {subtitle}
            </p>
          )}
          {children}
        </div>
      </div>
    </div>
  );
}
export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await login(email, password);
      nav("/dashboard");
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame title="Welcome back" subtitle="Sign in to your portal">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Email">
          <Input
            type="email"
            required
            autoComplete="username"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </Field>
        <Field label="Password">
          <Input
            type="password"
            required
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {err && (
          <div
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-900/30 dark:text-red-200"
          >
            {err}
          </div>
        )}
        <button className="btn-primary w-full" disabled={busy}>
          {busy && <Spinner />}Sign in
        </button>
        <div className="flex justify-between text-sm">
          <Link className="font-semibold text-gold-dark" to="/forgot-password">
            Forgot password?
          </Link>
          <Link className="font-semibold text-gold-dark" to="/register">
            Apply / create account
          </Link>
        </div>
      </form>
    </Frame>
  );
}
export function Register() {
  const nav = useNavigate();
  const { toast } = useToast();
  const [v, setV] = useState({ name: "", email: "", password: "", phone: "" });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<any>(null);
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      setDone(await post("/auth/register", v));
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setBusy(false);
    }
  };
  if (done)
    return (
      <Frame title="Check your email">
        <p className="text-sm">
          We sent a verification link to <b>{v.email}</b>. After verifying you
          can sign in and start your admission application.
        </p>
        {done.verifyToken && (
          <p className="mt-3 rounded-lg bg-gold/20 p-3 text-xs">
            Development mode:{" "}
            <Link
              className="font-semibold underline"
              to={`/verify-email?token=${done.verifyToken}`}
            >
              verify now
            </Link>
          </p>
        )}
        <Link to="/login" className="btn-primary mt-6 w-full">
          Go to sign in
        </Link>
      </Frame>
    );
  return (
    <Frame
      title="Create an applicant account"
      subtitle="Applicants register here, then apply to a program"
    >
      <form onSubmit={submit} className="space-y-4">
        <Field label="Full name">
          <Input
            required
            value={v.name}
            onChange={(e) => setV({ ...v, name: e.target.value })}
          />
        </Field>
        <Field label="Email">
          <Input
            type="email"
            required
            value={v.email}
            onChange={(e) => setV({ ...v, email: e.target.value })}
          />
        </Field>
        <Field label="Phone">
          <Input
            value={v.phone}
            onChange={(e) => setV({ ...v, phone: e.target.value })}
          />
        </Field>
        <Field
          label="Password"
          hint="At least 10 characters with upper-case, lower-case and a digit."
        >
          <Input
            type="password"
            required
            autoComplete="new-password"
            value={v.password}
            onChange={(e) => setV({ ...v, password: e.target.value })}
          />
        </Field>
        {err && (
          <div
            role="alert"
            className="rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {err}
          </div>
        )}
        <button className="btn-primary w-full" disabled={busy}>
          {busy && <Spinner />}Create account
        </button>
        <div className="text-center text-sm">
          <Link className="font-semibold text-gold-dark" to="/login">
            Already registered? Sign in
          </Link>
        </div>
      </form>
    </Frame>
  );
}
export function VerifyEmail() {
  const [sp] = useSearchParams();
  const [state, setState] = useState<"idle" | "ok" | "err">("idle");
  const [msg, setMsg] = useState("");
  React.useEffect(() => {
    const t = sp.get("token");
    if (!t) {
      setState("err");
      setMsg("Missing token");
      return;
    }
    post("/auth/verify-email", { token: t })
      .then(() => setState("ok"))
      .catch((e) => {
        setState("err");
        setMsg(errMsg(e));
      });
  }, []); // eslint-disable-line
  return (
    <Frame title="Email verification">
      {state === "idle" && <Spinner />}
      {state === "ok" && (
        <>
          <p className="text-sm">Your email is verified.</p>
          <Link to="/login" className="btn-primary mt-6 w-full">
            Sign in
          </Link>
        </>
      )}
      {state === "err" && (
        <p role="alert" className="text-sm text-red-600">
          {msg}
        </p>
      )}
    </Frame>
  );
}
export function Forgot() {
  const [email, setEmail] = useState("");
  const [res, setRes] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      setRes(await post("/auth/forgot-password", { email }));
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame title="Forgot password" subtitle="We'll email you a reset link">
      {res ? (
        <div className="text-sm">
          <p>{res.message}</p>
          {res.resetToken && (
            <p className="mt-3 rounded-lg bg-gold/20 p-3 text-xs">
              Development mode:{" "}
              <Link
                className="font-semibold underline"
                to={`/reset-password?token=${res.resetToken}`}
              >
                open reset link
              </Link>
            </p>
          )}
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Email">
            <Input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </Field>
          {err && (
            <div role="alert" className="text-sm text-red-600">
              {err}
            </div>
          )}
          <button className="btn-primary w-full" disabled={busy}>
            {busy && <Spinner />}Send reset link
          </button>
        </form>
      )}
      <Link
        to="/login"
        className="mt-4 block text-center text-sm font-semibold text-gold-dark"
      >
        Back to sign in
      </Link>
    </Frame>
  );
}
export function Reset() {
  const [sp] = useSearchParams();
  const nav = useNavigate();
  const { toast } = useToast();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr("");
    try {
      await post("/auth/reset-password", { token: sp.get("token"), password });
      toast("success", "Password updated");
      nav("/login");
    } catch (x) {
      setErr(errMsg(x));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Frame title="Choose a new password">
      <form onSubmit={submit} className="space-y-4">
        <Field
          label="New password"
          hint="At least 10 characters with upper-case, lower-case and a digit."
        >
          <Input
            type="password"
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {err && (
          <div role="alert" className="text-sm text-red-600">
            {err}
          </div>
        )}
        <button className="btn-primary w-full" disabled={busy}>
          {busy && <Spinner />}Update password
        </button>
      </form>
    </Frame>
  );
}
