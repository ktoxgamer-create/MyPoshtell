import { Plus } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { PASS_TYPES, checkPassTimes } from '../../../../shared/rules.ts';
import type { PassTypeId } from '../../../../shared/types.ts';
import { errorMessage, post } from '../../api.ts';
import { Select } from '../../components/Select.tsx';
import { defaultReturn, fromInputValue, roundUpMinutes, toInputValue } from '../../time.ts';
import { useToast } from '../../toast.tsx';
import { useResident } from './ResidentLayout.tsx';

const TYPE_OPTIONS = PASS_TYPES.map((t) => ({ value: t.id, label: t.label }));

const Req = () => <i className="req">*</i>;

export function NewPass() {
  const { reload } = useResident();
  const navigate = useNavigate();
  const toast = useToast();

  const [type, setType] = useState<PassTypeId>('day_out');
  const [destination, setDestination] = useState('');
  const [purpose, setPurpose] = useState('');
  const [emergency, setEmergency] = useState('');
  const [outValue, setOutValue] = useState(() => toInputValue(roundUpMinutes(Date.now() + 5 * 60_000, 15)));
  const [returnValue, setReturnValue] = useState(() => toInputValue(defaultReturn('day_out', fromInputValue(outValue))));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const outAt = fromInputValue(outValue);
  const returnBy = fromInputValue(returnValue);
  const problem = checkPassTimes(type, outAt, returnBy, Date.now());

  function chooseType(next: PassTypeId) {
    setType(next);
    setReturnValue(toInputValue(defaultReturn(next, outAt)));
    setError(null);
  }

  function changeOut(value: string) {
    setOutValue(value);
    const o = fromInputValue(value);
    // Keep the chosen return time if it still works; otherwise suggest one.
    if (checkPassTimes(type, o, returnBy, Date.now())) setReturnValue(toInputValue(defaultReturn(type, o)));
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
    <form className="card form pass-form" onSubmit={submit} noValidate>
      <div className="field">
        <label htmlFor="pass-type">
          Pass type <Req />
        </label>
        <Select id="pass-type" value={type} options={TYPE_OPTIONS} onChange={chooseType} />
      </div>

      <div className="field-pair">
        <div className="field">
          <label htmlFor="out-at">
            Going out <Req />
          </label>
          <input id="out-at" className="input" type="datetime-local" value={outValue} onChange={(e) => changeOut(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="return-by">
            Back by <Req />
          </label>
          <input
            id="return-by"
            className="input"
            type="datetime-local"
            value={returnValue}
            min={outValue}
            onChange={(e) => setReturnValue(e.target.value)}
          />
        </div>
      </div>
      {problem && <p className="form-summary warn">{problem}</p>}

      <div className="field">
        <label htmlFor="destination">
          Destination <Req />
        </label>
        <input
          id="destination"
          className="input"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          placeholder="Where are you going?"
          maxLength={80}
          autoComplete="off"
        />
      </div>

      <div className="field">
        <label htmlFor="purpose">
          Reason <Req />
        </label>
        <textarea
          id="purpose"
          className="input"
          rows={3}
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="Reason for leave"
          maxLength={120}
        />
      </div>

      <div className="field">
        <label htmlFor="emergency">
          Emergency contact <span className="optional">(optional)</span>
        </label>
        <input
          id="emergency"
          className="input"
          value={emergency}
          onChange={(e) => setEmergency(e.target.value)}
          placeholder="Leave blank to use your parent's mobile"
          inputMode="tel"
          maxLength={24}
          autoComplete="off"
        />
      </div>

      {error && <p className="form-error">{error}</p>}
      <button type="submit" className="btn btn-primary btn-big" disabled={busy}>
        <Plus size={22} strokeWidth={1.8} />
        {busy ? 'Sending…' : 'Request Gate Pass'}
      </button>
    </form>
  );
}
