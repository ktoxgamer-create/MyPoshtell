// "Apply Gate Pass": pass type, out and return date & time, destination, reason, emergency contact.

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { PASS_TYPES, checkPassTimes, passType } from '../../../../shared/rules.ts';
import type { PassTypeId } from '../../../../shared/types.ts';
import { errorMessage, post } from '../../api.ts';
import { fromInputValue, returnFor, toInputValue } from '../../time.ts';
import { useToast } from '../../toast.tsx';
import { useResident } from '../resident/ResidentLayout.tsx';
import type { MaterialIcon } from './icons.ts';
import { AppBar, Icon, Spinner } from './kit.tsx';

const H = 3_600_000;

/** "2026-12-07" → "07-12-26" */
const showDate = (d: string) => `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(2, 4)}`;

export function ApplyPass() {
  const { reload } = useResident();
  const navigate = useNavigate();
  const toast = useToast();
  const [type, setType] = useState<PassTypeId>('day_out');
  const [out, setOut] = useState(() => toInputValue(Date.now() + H));
  const [ret, setRet] = useState(() => returnFor('day_out', toInputValue(Date.now() + H), toInputValue(Date.now() + 5 * H)));
  const [destination, setDestination] = useState('');
  const [reason, setReason] = useState('');
  const [contact, setContact] = useState('');
  const [busy, setBusy] = useState(false);

  // Day out, overnight and commuter passes work out the return date themselves.
  const locked = type === 'day_out' || type === 'night_out' || type === 'commuter';
  const [outDate, outTime] = out.split('T') as [string, string];
  const [retDate, retTime] = ret.split('T') as [string, string];

  const changeType = (next: PassTypeId) => {
    setType(next);
    setRet(returnFor(next, out, ret));
  };
  const changeOut = (value: string) => {
    setOut(value);
    setRet(returnFor(type, value, ret));
  };
  const changeRet = (value: string) => setRet(returnFor(type, out, value));

  async function submit(e: FormEvent) {
    e.preventDefault();
    const outAt = fromInputValue(out);
    const returnBy = fromInputValue(ret);
    if (!destination.trim()) return toast('Destination is required', 'error');
    if (!reason.trim()) return toast('Reason for leave is required', 'error');
    if (!contact.trim()) return toast('Emergency contact is required', 'error');
    if (contact.replace(/\D/g, '').length < 10) return toast('Enter a 10-digit mobile number.', 'error', 'Invalid emergency contact');
    if (outAt < Date.now() - 60_000) {
      return toast('Select a departure date and time that has not passed.', 'error', 'Invalid departure time');
    }
    if (returnBy <= outAt) return toast('Return date and time must be after the departure time.', 'error', 'Invalid return time');
    const problem = checkPassTimes(type, outAt, returnBy, Date.now());
    if (problem) return toast(problem, 'error', type === 'day_out' && returnBy - outAt > 6 * H ? 'Day out pass limit exceeded' : 'Invalid pass time');
    setBusy(true);
    try {
      await post('/passes', { type, destination, purpose: reason, outAt, returnBy, emergencyContact: `+91 ${contact.trim()}` });
      toast('Gate pass applied successfully.');
      await reload();
      navigate('/requests', { replace: true });
    } catch (err) {
      toast(errorMessage(err), 'error');
      setBusy(false);
    }
  }

  return (
    <>
      <AppBar title="Apply Gate Pass" onBack={() => navigate('/requests')} />
      <form className="m-apply" onSubmit={submit} noValidate>
        <h2>Select Leave Request For</h2>
        <TypeDropdown value={type} onChange={changeType} />

        <section className="m-apply-card">
          <h3>OUT DATE &amp; TIME</h3>
          <div className="m-pair">
            <Picker kind="date" icon="calendar_today_outlined" label="Out date" value={outDate} onChange={(d) => changeOut(`${d}T${outTime}`)} />
            <Picker kind="time" icon="access_time" label="Out time" value={outTime} onChange={(t) => changeOut(`${outDate}T${t}`)} />
          </div>
          <h3>RETURN DATE &amp; TIME</h3>
          <div className="m-pair">
            <Picker
              kind="date"
              icon={locked ? 'lock_outline' : 'calendar_today_outlined'}
              label="Return date"
              value={retDate}
              min={outDate}
              locked={locked}
              onChange={(d) => changeRet(`${d}T${retTime}`)}
            />
            <Picker kind="time" icon="access_time" label="Return time" value={retTime} onChange={(t) => changeRet(`${retDate}T${t}`)} />
          </div>
        </section>

        <section className="m-apply-card">
          <h3>DESTINATION</h3>
          <label className="m-input">
            <Icon name="location_on_outlined" size={18} />
            <input value={destination} onChange={(e) => setDestination(e.target.value)} placeholder="e.g. Guindy, Chennai" aria-label="Destination" maxLength={80} autoComplete="off" />
          </label>
          <h3>REASON FOR LEAVE</h3>
          <textarea
            className="m-input"
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Briefly describe the reason for your request."
            aria-label="Reason for leave"
            maxLength={120}
          />
          <h3>EMERGENCY CONTACT</h3>
          <label className="m-input">
            <Icon name="phone_outlined" size={18} />
            <span className="m-input-prefix">+91</span>
            <input
              value={contact}
              onChange={(e) => setContact(e.target.value.replace(/[^\d ]/g, ''))}
              placeholder="98766 54321"
              aria-label="Emergency contact"
              inputMode="tel"
              maxLength={12}
              autoComplete="off"
            />
          </label>
        </section>

        <button type="submit" className="m-btn primary m-submit" disabled={busy}>
          {busy ? <Spinner /> : 'Submit Request'}
        </button>
      </form>
    </>
  );
}

/** Opens over the field with the chosen type highlighted, as Android menus do. */
function TypeDropdown({ value, onChange }: { value: PassTypeId; onChange: (value: PassTypeId) => void }) {
  const [open, setOpen] = useState(false);
  const chosen = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    chosen.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <div className="m-dropdown">
      <button type="button" className="m-dropdown-field" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(true)}>
        {passType(value).label}
        <Icon name="arrow_drop_down" />
      </button>
      {open && (
        <>
          <div className="m-dropdown-scrim" onClick={() => setOpen(false)} />
          <div className="m-dropdown-menu" role="listbox" aria-label="Pass type">
            {PASS_TYPES.map((t) => (
              <button
                key={t.id}
                ref={t.id === value ? chosen : undefined}
                type="button"
                role="option"
                aria-selected={t.id === value}
                onClick={() => {
                  onChange(t.id);
                  setOpen(false);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/** Shows "07-12-26" or "13:30"; a tap opens the phone's own picker. */
function Picker(props: {
  kind: 'date' | 'time';
  icon: MaterialIcon;
  label: string;
  value: string;
  min?: string;
  locked?: boolean;
  onChange: (value: string) => void;
}) {
  const { kind, icon, label, value, min, locked, onChange } = props;
  const input = useRef<HTMLInputElement>(null);
  const open = () => {
    try {
      input.current?.showPicker();
    } catch {
      // Older browsers open the picker when the field itself is tapped.
    }
  };
  return (
    <span className={`m-picker${locked ? ' locked' : ''}`}>
      <Icon name={icon} size={16} />
      {kind === 'date' ? showDate(value) : value}
      {!locked && (
        <input ref={input} type={kind} value={value} min={min} aria-label={label} onClick={open} onChange={(e) => e.target.value && onChange(e.target.value)} />
      )}
    </span>
  );
}
