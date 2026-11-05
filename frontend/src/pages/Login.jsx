/**
 * Sign in. Email and password, or Google Workspace. Forgot password lives on its own page.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import useGoogleSignIn from '../hooks/useGoogleSignIn';
import AuthLayout from '../components/auth/AuthLayout';
import { Divider, GoogleButton, PasswordInput } from '../components/auth/AuthParts';
import { Button, Field, InlineError, Input } from '../components/ui';
import { ALLOWED_DOMAIN, isInstituteEmail, routeAfterAuth } from '../utils/authRouting';

export default function Login() {
  const navigate = useNavigate();
  const { login, currentUser, authInitializing } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [loading, setLoading] = useState(false);

  const goHome = useCallback((user) => navigate(routeAfterAuth(user), { replace: true }), [navigate]);
  const google = useGoogleSignIn({ onSuccess: goHome, rememberMe: remember });

  useEffect(() => {
    if (!authInitializing && currentUser) goHome(currentUser);
  }, [currentUser, authInitializing, goHome]);

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    const clean = email.trim().toLowerCase();
    if (!clean) next.email = 'Enter your institute email.';
    else if (!isInstituteEmail(clean)) next.email = `Use your @${ALLOWED_DOMAIN} address.`;
    if (!password) next.password = 'Enter your password.';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      goHome(await login(clean, password, remember));
    } catch (err) {
      const msg = err.message || '';
      if (msg.includes('GOOGLE_AUTH_REQUIRED')) {
        setFormError('This account uses Google sign-in. Continue with Google, or reset your password to add one.');
      } else if (msg.includes('USER_NOT_FOUND') || msg.includes('404')) {
        setFormError('No account found for that email. Create one first.');
      } else if (msg.includes('INVALID_CREDENTIALS') || msg.includes('401')) {
        setFormError('That email and password do not match.');
      } else {
        setFormError(err.response?.data?.detail || msg || 'Could not sign in. Try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthLayout
      title="Sign in"
      subtitle="Use your institute account to report problems and follow them."
      footer={
        <>
          New here?{' '}
          <Link to="/register" className="font-medium text-accent hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      {(formError || google.error) && <InlineError className="mb-5" title={formError || google.error} />}

      {google.available && (
        <>
          <GoogleButton onClick={google.start} loading={google.loading} label="Continue with Google" />
          <Divider />
        </>
      )}

      <form onSubmit={submit} className="space-y-4" noValidate>
        <Field label="Institute email" error={errors.email}>
          <Input type="email" autoComplete="username" placeholder={`name@${ALLOWED_DOMAIN}`} value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
        </Field>
        <Field label="Password" error={errors.password}>
          <PasswordInput autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <div className="flex items-center justify-between">
          <label className="flex items-center gap-2 text-[13px] text-muted cursor-pointer">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-[rgb(var(--c-accent))]" />
            Keep me signed in
          </label>
          <Link to="/forgot-password" className="text-[13px] font-medium text-accent hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">
          Sign in
        </Button>
      </form>
    </AuthLayout>
  );
}
