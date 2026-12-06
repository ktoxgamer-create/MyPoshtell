// The Android app's "Apply Gate Pass" form: pass type, out and return date & time, destination,
// reason and emergency contact. Same rules and request as the web form (resident/NewPass.tsx).

import { Calendar, Clock3, Lock, MapPin, Phone, type LucideIcon } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { PASS_TYPES, checkPassTimes, passType } from '../../../../shared/rules.ts';
import type { PassTypeId } from '../../../../shared/types.ts';
import { errorMessage, post } from '../../api.ts';
import { Select } from '../../components/Select.tsx';
import { defaultReturn, fromInputValue, roundUpMinutes, toInputValue } from '../../time.ts';
import { useToast } from '../../toast.tsx';
import { useResident } from '../resident/ResidentLayout.tsx';

const TYPE_OPTIONS = PASS_TYPES.map((t) => ({ value: t.id, label: t.label }));

/** "2026-12-07" → "07-12-26" */
const showDate = (d: string) => `${d.slice(8, 10)}-${d.slice(5, 7)}-${d.slice(2, 4)}`;

export function AndroidNewPass() {
  const { reload } = useResident();
  const navigate = useNavigate();
  const toast = useToast();

  const [type, setType] = useState<PassTypeId>('day_out');
  const [outValue, setOutValue] = useState(() => toInputValue(roundUpMinutes(Date.now() + 5 * 60_000, 15)));
  const [returnValue, setReturnValue] = useState(() => toInputValue(defaultReturn('day_out', fromInputValue(outValue))));
  const [destination, setDestination] = useState('');
  const [purpose, setPurpose] = useState('');
  const [emergency, setEmergency] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const sameDay = passType(type).sameDay;
  const outAt = fromInputValue(outValue);
  const returnBy = fromInputValue(returnValue);
  const problem = checkPassTimes(type, outAt, returnBy, Date.now());
  const [outDate, outTime] = outValue.split('T') as [string, string];
  const [returnDate, returnTime] = returnValue.split('T') as [string, string];

  function chooseType(next: PassTypeId) {
    setType(next);
    setReturnValue(toInputValue(defaultReturn(next, outAt)));
    setError(null);
  }

  function changeOut(value: string) {
    setOutValue(value);
    const o = fromInputValue(value);
    // Same-day passes come back on the day they go out; keep the return time if it still works.
    const kept = sameDay ? `${value.slice(0, 10)}T${returnTime}` : returnValue;
    setReturnValue(checkPassTimes(type, o, fromInputValue(kept), Date.now()) ? toInputValue(defaultReturn(type, o)) : kept);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!destination.trim()) return setError('Where are you going?');
    if (!purpose.trim()) return setError('Add a reason for the pass.');
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await post('/passes', { type, destination, purpose, outAt, returnBy, emergencyContact: emergency.trim() || undefined });
      toast('Pass requested. It will show as Approved once the office okays it.');
      await reload();
      navigate('/');
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="a-apply" onSubmit={submit} noValidate>
      <label className="a-apply-lead" htmlFor="a-pass-type">
        Select Leave Request For
      </label>
      <Select id="a-pass-type" value={type} options={TYPE_OPTIONS} onChange={chooseType} />

      <section className="a-group">
        <span className="a-label">Out date &amp; time</span>
        <div className="a-pair">
          <DateTimeField kind="date" label="Out date" icon={Calendar} value={outDate} onChange={(d) => changeOut(`${d}T${outTime}`)} />
          <DateTimeField kind="time" label="Out time" icon={Clock3} value={outTime} onChange={(t) => changeOut(`${outDate}T${t}`)} />
        </div>
        <span className="a-label">Return date &amp; time</span>
        <div className="a-pair">
          <DateTimeField
            kind="date"
            label="Return date"
            icon={sameDay ? Lock : Calendar}
            value={returnDate}
            min={outDate}
            locked={sameDay}
            onChange={(d) => setReturnValue(`${d}T${returnTime}`)}
          />
          <DateTimeField kind="time" label="Return time" icon={Clock3} value={returnTime} onChange={(t) => setReturnValue(`${returnDate}T${t}`)} />
        </div>
        {problem && <p className="a-warn">{problem}</p>}
      </section>

      <section className="a-group">
        <label className="a-label" htmlFor="a-destination">
          Destination
        </label>
        <span className="a-field">
          <MapPin size={20} strokeWidth={2} className="a-field-icon" />
          <input
            id="a-destination"
            value={destination}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="e.g. Guindy, Chennai"
            maxLength={80}
            autoComplete="off"
          />
        </span>

        <label className="a-label" htmlFor="a-purpose">
          Reason for leave
        </label>
        <textarea
          id="a-purpose"
          className="a-field a-textarea"
          rows={3}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="Briefly describe the reason for your request."
          maxLength={120}
        />

        <label className="a-label" htmlFor="a-emergency">
          Emergency contact
        </label>
        <span className="a-field">
          <Phone size={20} strokeWidth={2} className="a-field-icon" />
          <input
            id="a-emergency"
            value={emergency}
            onChange={(e) => setEmergency(e.target.value)}
            placeholder="Parent's mobile if blank"
            inputMode="tel"
            maxLength={24}
            autoComplete="off"
          />
        </span>
      </section>

      {error && <p className="a-error">{error}</p>}
      <button type="submit" className="a-btn a-submit" disabled={busy}>
        {busy ? 'Sending…' : 'Submit Request'}
      </button>
    </form>
  );
}

/** Shows the date as 07-12-26 (or the time as 01:30); tapping it opens the phone's own picker. */
function DateTimeField({
  kind,
  label,
  icon: Icon,
  value,
  min,
  locked,
  onChange,
}: {
  kind: 'date' | 'time';
  label: string;
  icon: LucideIcon;
  value: string;
  min?: string;
  locked?: boolean;
  onChange: (value: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const open = () => {
    try {
      input.current?.showPicker();
    } catch {
      // Older browsers open the picker when the field itself is tapped.
    }
  };
  return (
    <span className={`a-field a-dt${locked ? ' locked' : ''}`} title={locked ? 'Comes back the same day' : undefined}>
      <Icon size={17} strokeWidth={2} className="a-field-icon" />
      <span className="a-dt-text">{kind === 'date' ? showDate(value) : value}</span>
      {!locked && (
        <input
          ref={input}
          className="a-dt-native"
          type={kind}
          value={value}
          min={min}
          aria-label={label}
          onClick={open}
          onChange={(e) => e.target.value && onChange(e.target.value)}
        />
      )}
    </span>
  );
}
