import React, { useEffect, useState } from 'react';
import { Field, Input, Segmented } from './ui';
import {
  IIITNR_MAP_UPDATED_EVENT,
  fetchAndCacheCampusBuildings,
  getHostelBuildings,
} from '../data/iiitnrCampusData';

export const DAY_SCHOLAR = 'Day Scholar (Off-Campus)';

/**
 * Where the student lives. value: { hostel, room }. A day scholar has no room.
 * Used by registration, the residence prompt and settings.
 */
export default function ResidencePicker({ value, onChange, error }) {
  const [hostels, setHostels] = useState(() => getHostelBuildings());

  useEffect(() => {
    let cancelled = false;
    fetchAndCacheCampusBuildings()
      .then((list) => {
        if (!cancelled) setHostels(getHostelBuildings(list));
      })
      .catch(() => {});
    const sync = () => setHostels(getHostelBuildings());
    window.addEventListener(IIITNR_MAP_UPDATED_EVENT, sync);
    return () => {
      cancelled = true;
      window.removeEventListener(IIITNR_MAP_UPDATED_EVENT, sync);
    };
  }, []);

  const isDayScholar = value.hostel === DAY_SCHOLAR;
  const mode = isDayScholar ? 'day' : 'hostel';

  const setMode = (m) => {
    if (m === 'day') onChange({ hostel: DAY_SCHOLAR, room: 'Day Scholar' });
    else onChange({ hostel: '', room: value.room === 'Day Scholar' ? '' : value.room });
  };

  return (
    <div className="space-y-4">
      <Segmented
        aria-label="Residence type"
        value={mode}
        onChange={setMode}
        options={[{ value: 'hostel', label: 'I live in a hostel' }, { value: 'day', label: 'Day scholar' }]}
      />
      {!isDayScholar && (
        <>
          <div role="radiogroup" aria-label="Hostel" className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {hostels.map((h) => {
              const active = value.hostel === h.name;
              return (
                <button
                  key={h.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onChange({ ...value, hostel: h.name })}
                  className={`rounded-[6px] border px-3 py-2 text-left text-[13px] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-accent ${
                    active ? 'border-accent bg-accent-soft text-fg' : 'border-line-strong text-muted hover:text-fg'
                  }`}
                >
                  {h.shortName || h.name}
                  <span className="block text-[11px] text-muted">{h.name.includes('(') ? h.name.split('(')[1].replace(')', '') : ''}</span>
                </button>
              );
            })}
          </div>
          <Field label="Room number" error={error} hint="For example Wing A, Room 204">
            <Input value={value.room} onChange={(e) => onChange({ ...value, room: e.target.value })} placeholder="Wing A, Room 204" />
          </Field>
        </>
      )}
    </div>
  );
}

/** Returns an error message, or null when the selection is complete. */
export function validateResidence({ hostel, room }) {
  if (!hostel) return 'Choose your hostel, or select day scholar.';
  if (hostel !== DAY_SCHOLAR && !room.trim()) return 'Enter your room number.';
  return null;
}
