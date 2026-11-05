/**
 * Residence prompt for hostel students who signed in (for example with Google) before choosing a room.
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AuthLayout from '../components/auth/AuthLayout';
import ResidencePicker, { validateResidence } from '../components/ResidencePicker';
import { Button, Field, InlineError, Input } from '../components/ui';
import { ROLE_HOME } from '../utils/authRouting';

export default function ResidenceInfo() {
  const navigate = useNavigate();
  const { currentUser, updateProfile, authInitializing } = useAuth();

  const [residence, setResidence] = useState({
    hostel: currentUser?.hostel_name || '',
    room: currentUser?.room_number || '',
  });
  const [phone, setPhone] = useState(currentUser?.phone || '');
  const [roomError, setRoomError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!authInitializing && !currentUser) navigate('/login', { replace: true });
  }, [authInitializing, currentUser, navigate]);

  const home = ROLE_HOME[currentUser?.role] || '/student';

  const submit = async (e) => {
    e.preventDefault();
    const problem = validateResidence(residence);
    setRoomError(problem);
    setFormError(null);
    if (problem) return;
    setSaving(true);
    try {
      await updateProfile({ hostel_name: residence.hostel, room_number: residence.room.trim(), phone: phone.trim() || undefined });
      navigate(home, { replace: true });
    } catch (err) {
      setFormError(err.response?.data?.detail || err.message || 'Could not save. Try again.');
      setSaving(false);
    }
  };

  return (
    <AuthLayout
      title="Where do you live?"
      subtitle="We use it to fill in the location when you report a problem from your room."
      footer={<Link to={home} className="font-medium text-accent hover:underline">Skip for now</Link>}
    >
      {formError && <InlineError className="mb-5" title={formError} />}
      <form onSubmit={submit} className="space-y-5" noValidate>
        <ResidencePicker value={residence} onChange={setResidence} error={roomError} />
        <Field label="Phone (optional)" hint="Only staff assigned to your request can see it.">
          <Input type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91" />
        </Field>
        <Button type="submit" variant="primary" size="lg" loading={saving} className="w-full">Save</Button>
      </form>
    </AuthLayout>
  );
}
