/**
 * Settings: profile, residence (students), security and appearance. Every role uses this page.
 */
import React, { useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import SetPasswordModal from '../components/SetPasswordModal';
import ResidencePicker, { validateResidence } from '../components/ResidencePicker';
import { Button, Field, InlineError, Input, PageHeader, Segmented, useToast } from '../components/ui';

function Section({ title, hint, children }) {
  return (
    <section className="grid gap-x-10 gap-y-4 border-b border-line px-4 py-7 sm:px-6 lg:grid-cols-[240px_minmax(0,1fr)]">
      <div>
        <h2 className="text-[13px] font-semibold">{title}</h2>
        {hint && <p className="mt-1 text-xs leading-relaxed text-muted">{hint}</p>}
      </div>
      <div className="max-w-xl">{children}</div>
    </section>
  );
}

export default function Settings() {
  const { currentUser, updateProfile } = useAuth();
  const { preference, setTheme } = useTheme();
  const toast = useToast();
  const isStudent = currentUser?.role === 'STUDENT';

  const [name, setName] = useState(currentUser?.name || '');
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [residence, setResidence] = useState({
    hostel: currentUser?.hostel_name || '',
    room: currentUser?.room_number || '',
  });
  const [roomError, setRoomError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);

  const save = async (e) => {
    e.preventDefault();
    setFormError(null);
    if (isStudent) {
      const problem = validateResidence(residence);
      setRoomError(problem);
      if (problem && (residence.hostel || residence.room)) return;
    }
    setSaving(true);
    try {
      await updateProfile({
        name: name.trim() || undefined,
        phone: phone.trim(),
        ...(isStudent && residence.hostel ? { hostel_name: residence.hostel, room_number: residence.room.trim() } : {}),
      });
      toast.success('Settings saved');
    } catch (err) {
      setFormError(err.response?.data?.detail || err.message || 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen">
      <PageHeader title="Settings" meta={currentUser?.email} />

      <form onSubmit={save}>
        <Section title="Profile" hint="Your name appears on requests and comments.">
          {formError && <InlineError className="mb-4" title={formError} />}
          <div className="space-y-4">
            <Field label="Name">
              <Input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
            </Field>
            <Field label="Email" hint="Your institute email cannot be changed.">
              <Input value={currentUser?.email || ''} readOnly disabled />
            </Field>
            <Field label="Phone" hint="Only staff assigned to your request can see it.">
              <Input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" placeholder="+91" />
            </Field>
          </div>
        </Section>

        {isStudent && (
          <Section title="Residence" hint="Used to fill in the location when you report from your room.">
            <ResidencePicker value={residence} onChange={setResidence} error={roomError} />
          </Section>
        )}

        <div className="flex justify-end border-b border-line px-4 py-4 sm:px-6">
          <Button type="submit" variant="primary" loading={saving}>Save changes</Button>
        </div>
      </form>

      <Section title="Security" hint="Set a password to sign in without Google, or change the one you have.">
        <Button onClick={() => setPasswordOpen(true)}>
          {currentUser?.has_password ? 'Change password' : 'Set a password'}
        </Button>
      </Section>

      <Section title="Appearance" hint="Auto follows your device setting.">
        <Segmented
          aria-label="Theme"
          value={preference}
          onChange={setTheme}
          options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'Auto' }]}
        />
      </Section>

      <SetPasswordModal isOpen={passwordOpen} onClose={() => setPasswordOpen(false)} />
    </div>
  );
}
