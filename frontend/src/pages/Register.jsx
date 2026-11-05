/**
 * Create account: email, emailed code, password, and (for hostel students) where you live.
 * The code is checked as soon as it is entered, and sent again with the final request.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { isUndergradHostelStudent, resolveIiitnrProfileFromEmail, sendOTP, verifyOTP } from '../api/auth';
import useGoogleSignIn from '../hooks/useGoogleSignIn';
import AuthLayout from '../components/auth/AuthLayout';
import { Divider, GoogleButton, PasswordInput, PasswordMeter } from '../components/auth/AuthParts';
import ResidencePicker, { validateResidence } from '../components/ResidencePicker';
import { Button, Field, InlineError, Input } from '../components/ui';
import { ALLOWED_DOMAIN, isInstituteEmail, routeAfterAuth } from '../utils/authRouting';

const RESEND_SECONDS = 30;

export default function Register() {
  const navigate = useNavigate();
  const { register, currentUser, authInitializing } = useAuth();

  const [step, setStep] = useState('email'); // email | code | password | residence
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [challenge, setChallenge] = useState({ token: null, devCode: null });
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [residence, setResidence] = useState({ hostel: '', room: '' });
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  const cleanEmail = email.trim().toLowerCase();
  const needsResidence = useMemo(() => isUndergradHostelStudent(cleanEmail), [cleanEmail]);
  const profile = useMemo(() => (isInstituteEmail(cleanEmail) ? resolveIiitnrProfileFromEmail(cleanEmail) : null), [cleanEmail]);

  const goHome = useCallback((user) => navigate(routeAfterAuth(user), { replace: true }), [navigate]);
  const google = useGoogleSignIn({ onSuccess: goHome });

  useEffect(() => {
    if (!authInitializing && currentUser) goHome(currentUser);
  }, [currentUser, authInitializing, goHome]);

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const fail = (err, fallback) => setFormError(err.response?.data?.detail || err.message || fallback);

  const requestCode = async (e) => {
    e?.preventDefault();
    if (!isInstituteEmail(cleanEmail)) {
      setErrors({ email: `Use your @${ALLOWED_DOMAIN} address.` });
      return;
    }
    setErrors({});
    setFormError(null);
    setLoading(true);
    try {
      const res = await sendOTP(cleanEmail, 'register');
      setChallenge({ token: res.otp_token || null, devCode: res.dev_otp || null });
      setCooldown(RESEND_SECONDS);
      setStep('code');
    } catch (err) {
      fail(err, 'Could not send the code. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const checkCode = async (e) => {
    e.preventDefault();
    if (code.trim().length < 6) {
      setErrors({ code: 'Enter the 6-digit code from your email.' });
      return;
    }
    setErrors({});
    setFormError(null);
    setLoading(true);
    try {
      await verifyOTP(cleanEmail, code, challenge.token);
      setStep('password');
    } catch (err) {
      setErrors({ code: err.response?.data?.detail || 'That code is not right, or it has expired.' });
    } finally {
      setLoading(false);
    }
  };

  const finish = async (withResidence) => {
    setFormError(null);
    setLoading(true);
    try {
      const user = await register({
        name: profile?.name || cleanEmail.split('@')[0],
        email: cleanEmail,
        password,
        department_name: profile?.department_name,
        hostel_name: withResidence ? residence.hostel : undefined,
        room_number: withResidence ? residence.room.trim() : undefined,
        remember_me: true,
        otp: code,
        otp_token: challenge.token,
      });
      goHome(user);
    } catch (err) {
      fail(err, 'Could not create the account. Try again.');
      setLoading(false);
    }
  };

  const submitPassword = (e) => {
    e.preventDefault();
    const next = {};
    if (password.length < 6) next.password = 'Use at least 6 characters.';
    if (confirm !== password) next.confirm = 'Passwords do not match.';
    setErrors(next);
    if (Object.keys(next).length) return;
    if (needsResidence) setStep('residence');
    else finish(false);
  };

  const submitResidence = (e) => {
    e.preventDefault();
    const problem = validateResidence(residence);
    setErrors({ room: problem });
    if (!problem) finish(true);
  };

  const stepNumber = { email: 1, code: 2, password: 3, residence: 4 }[step];
  const totalSteps = needsResidence ? 4 : 3;
  const progress = (
    <div className="mb-6 flex gap-1.5" aria-label={`Step ${stepNumber} of ${totalSteps}`}>
      {Array.from({ length: totalSteps }, (_, i) => (
        <span key={i} className={`h-1 flex-1 rounded-full ${i < stepNumber ? 'bg-accent' : 'bg-line'}`} />
      ))}
    </div>
  );

  const signInLink = (
    <>
      Already have an account?{' '}
      <Link to="/login" className="font-medium text-accent hover:underline">Sign in</Link>
    </>
  );

  const errorBlock = (formError || google.error) && <InlineError className="mb-5" title={formError || google.error} />;

  if (step === 'email') {
    return (
      <AuthLayout title="Create your account" subtitle="Students and residents sign up with their institute email." footer={signInLink}>
        {progress}
        {errorBlock}
        {google.available && (
          <>
            <GoogleButton onClick={google.start} loading={google.loading} label="Sign up with Google" />
            <Divider />
          </>
        )}
        <form onSubmit={requestCode} className="space-y-4" noValidate>
          <Field label="Institute email" error={errors.email} hint={profile ? `${profile.name} · ${profile.department_name}` : 'Staff and technician accounts are created by the Directorate.'}>
            <Input type="email" autoComplete="username" placeholder={`name@${ALLOWED_DOMAIN}`} value={email} onChange={(e) => setEmail(e.target.value)} autoFocus />
          </Field>
          <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">Send code</Button>
        </form>
      </AuthLayout>
    );
  }

  if (step === 'code') {
    return (
      <AuthLayout title="Check your email" subtitle={`We sent a 6-digit code to ${cleanEmail}. It expires in 10 minutes.`} footer={signInLink}>
        {progress}
        {errorBlock}
        {challenge.devCode && (
          <p className="mb-4 rounded-[6px] border border-line bg-raised px-3 py-2 text-xs text-muted">
            Development mode: your code is <span className="font-mono text-fg">{challenge.devCode}</span>
          </p>
        )}
        <form onSubmit={checkCode} className="space-y-4" noValidate>
          <Field label="Code" error={errors.code}>
            <Input inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="123456" className="font-mono tracking-[0.3em]" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} autoFocus />
          </Field>
          <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">Verify</Button>
          <div className="flex gap-2">
            <Button variant="ghost" className="flex-1" onClick={() => { setStep('email'); setCode(''); }}>Change email</Button>
            <Button variant="ghost" className="flex-1" disabled={cooldown > 0} onClick={requestCode}>
              {cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code'}
            </Button>
          </div>
        </form>
      </AuthLayout>
    );
  }

  if (step === 'password') {
    return (
      <AuthLayout title="Choose a password" subtitle="You will use it with your institute email to sign in." footer={signInLink}>
        {progress}
        {errorBlock}
        <form onSubmit={submitPassword} className="space-y-4" noValidate>
          <Field label="Password" error={errors.password}>
            <PasswordInput autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} autoFocus />
          </Field>
          <PasswordMeter value={password} />
          <Field label="Confirm password" error={errors.confirm}>
            <PasswordInput autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          </Field>
          <Button type="submit" variant="primary" size="lg" loading={loading && !needsResidence} className="w-full">
            {needsResidence ? 'Continue' : 'Create account'}
          </Button>
        </form>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Where do you live?" subtitle="Requests from your room are filled in for you." footer={signInLink}>
      {progress}
      {errorBlock}
      <form onSubmit={submitResidence} className="space-y-5" noValidate>
        <ResidencePicker value={residence} onChange={setResidence} error={errors.room} />
        <Button type="submit" variant="primary" size="lg" loading={loading} className="w-full">Create account</Button>
      </form>
    </AuthLayout>
  );
}
