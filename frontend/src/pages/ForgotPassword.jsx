/**
 * Forgot password: email a code, then set a new password with it.
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { resetPassword, sendOTP } from '../api/auth';
import AuthLayout from '../components/auth/AuthLayout';
import { PasswordInput, PasswordMeter } from '../components/auth/AuthParts';
import { Button, Field, InlineError, Input, useToast, ToastProvider } from '../components/ui';
import { ALLOWED_DOMAIN, isInstituteEmail } from '../utils/authRouting';

const RESEND_SECONDS = 30;

function Flow() {
  const navigate = useNavigate();
  const toast = useToast();
  const [step, setStep] = useState('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [challenge, setChallenge] = useState({ token: null, devCode: null });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const requestCode = async (e) => {
    e?.preventDefault();
    const clean = email.trim().toLowerCase();
    if (!isInstituteEmail(clean)) {
      setErrors({ email: `Use your @${ALLOWED_DOMAIN} address.` });
      return;
    }
    setErrors({});
    setFormError(null);
    setLoading(true);
    try {
      const res = await sendOTP(clean, 'reset');
      setChallenge({ token: res.otp_token || null, devCode: res.dev_otp || null });
      setCooldown(RESEND_SECONDS);
      setStep('reset');
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Could not send the code. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const submitReset = async (e) => {
    e.preventDefault();
    const next = {};
    if (code.trim().length < 6) next.code = 'Enter the 6-digit code from your email.';
    if (password.length < 6) next.password = 'Use at least 6 characters.';
    if (confirm !== password) next.confirm = 'Passwords do not match.';
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      await resetPassword({ email, otp: code, otpToken: challenge.token, newPassword: password });
      toast.success('Password updated. Sign in with your new password.');
      navigate('/login', { replace: true });
    } catch (err) {
      setFormError(err.response?.data?.detail || 'Could not reset the password. Try again.');
    } finally {
      setLoading(false);
    }
  };

  if (step === 'email') {
    return (
      <AuthLayout
        title="Reset your password"
        subtitle="Enter your institute email and we will send a 6-digit code."
        footer={<Link to="/login" className="font-medium text-accent hover:underline">Back to sign in</Link>}
      >
        {formError && <InlineError className="mb-5" title={formError} />}
        <form onSubmit={requestCode} className="space-y-4" noValidate>
          <Field label="Institute email" error={errors.email}>
            <Input type="email" autoComplete="username" placeholder={`name@${ALLOWED_DOMAIN}`} value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </Field>
          <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">Send code</Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      title="Check your email"
      subtitle={`If ${email.trim().toLowerCase()} has an account, a code is on its way. It expires in 10 minutes.`}
      footer={<Link to="/login" className="font-medium text-accent hover:underline">Back to sign in</Link>}
    >
      {formError && <InlineError className="mb-5" title={formError} />}
      {challenge.devCode && (
        <p className="mb-4 rounded-[6px] border border-line bg-raised px-3 py-2 text-xs text-muted">
          Development mode: your code is <span className="font-mono text-fg">{challenge.devCode}</span>
        </p>
      )}
      <form onSubmit={submitReset} className="space-y-4" noValidate>
        <Field label="Code" error={errors.code}>
          <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" className="font-mono tracking-[0.3em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
        </Field>
        <Field label="New password" error={errors.password}>
          <PasswordInput autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <PasswordMeter value={password} />
        <Field label="Confirm new password" error={errors.confirm}>
          <PasswordInput autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">Update password</Button>
        <Button variant="ghost" className="w-full" disabled={cooldown > 0} onClick={requestCode}>
          {cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
        </Button>
      </form>
    </AuthLayout>
  );
}

export default function ForgotPassword() {
  return (
    <ToastProvider>
      <Flow />
    </ToastProvider>
  );
}
