import { useMemo, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { formatDateTime, formatDuration } from '../../../../shared/format.ts';
import { PASS_TYPES, checkPassTimes } from '../../../../shared/rules.ts';
import type { PassTypeId } from '../../../../shared/types.ts';
import { errorMessage, post } from '../../api.ts';
import { defaultReturn, fromInputValue, roundUpMinutes, toInputValue } from '../../time.ts';
import { useToast } from '../../toast.tsx';
import { useResident } from './ResidentLayout.tsx';

const PURPOSES = ['Shopping', 'Medical', 'Family visit', 'Outing', 'Work', 'Bank'];

export function NewPass() {
  const { passes, reload } = useResident();
  const navigate = useNavigate();
  const toast = useToast();

  const [type, setType] = useState<PassTypeId>('day_out');
  const [destination, setDestination] = useState('');
  const [purpose, setPurpose] = useState('');
  const [outValue, setOutValue] = useState(() => toInputValue(roundUpMinutes(Date.now() + 5 * 60_000, 15)));
  const [returnValue, setReturnValue] = useState(() => toInputValue(defaultReturn('day_out', fromInputValue(outValue))));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const outAt = fromInputValue(outValue);
  const returnBy = fromInputValue(returnValue);
  const problem = checkPassTimes(type, outAt, returnBy, Date.now());

  const recentPlaces = useMemo(() => {
    const seen = new Set<string>();
    for (const p of passes ?? []) if (seen.size < 4) seen.add(p.destination);
    return [...seen];
  }, [passes]);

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
    if (!purpose.trim()) return setError('What is it for?');
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await post('/passes', { type, destination, purpose, outAt, returnBy });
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
    <form className="card form" onSubmit={submit} noValidate>
      <fieldset className="field">
        <legend>Pass type</legend>
        <div className="choice-row">
          {PASS_TYPES.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`choice${type === t.id ? ' active' : ''}`}
              aria-pressed={type === t.id}
              onClick={() => chooseType(t.id)}
            >
              <strong>{t.short}</strong>
              <small>{t.hint}</small>
            </button>
          ))}
        </div>
      </fieldset>

      <div className="field">
        <label htmlFor="destination">Where are you going?</label>
        <input
          id="destination"
          className="input"
          value={destination}
          onChange={(e) => setDestination(e.target.value)}
          placeholder="e.g. Harohalli"
          maxLength={80}
          autoComplete="off"
        />
        {recentPlaces.length > 0 && (
          <div className="chips">
            {recentPlaces.map((place) => (
              <button key={place} type="button" className={`chip${destination === place ? ' active' : ''}`} onClick={() => setDestination(place)}>
                {place}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="field">
        <label htmlFor="purpose">Purpose</label>
        <input
          id="purpose"
          className="input"
          value={purpose}
          onChange={(e) => setPurpose(e.target.value)}
          placeholder="e.g. Shopping"
          maxLength={120}
          autoComplete="off"
        />
        <div className="chips">
          {PURPOSES.map((p) => (
            <button key={p} type="button" className={`chip${purpose === p ? ' active' : ''}`} onClick={() => setPurpose(p)}>
              {p}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="out-at">Going out</label>
        <input id="out-at" className="input" type="datetime-local" value={outValue} onChange={(e) => changeOut(e.target.value)} />
      </div>
      <div className="field">
        <label htmlFor="return-by">Back by</label>
        <input
          id="return-by"
          className="input"
          type="datetime-local"
          value={returnValue}
          min={outValue}
          onChange={(e) => setReturnValue(e.target.value)}
        />
      </div>

      <p className={`form-summary${problem ? ' warn' : ''}`}>
        {problem ?? (
          <>
            {formatDuration(returnBy - outAt)} out · {formatDateTime(outAt)} to {formatDateTime(returnBy)}
          </>
        )}
      </p>

      {error && <p className="form-error">{error}</p>}
      <button className="btn btn-primary" disabled={busy}>
        {busy ? 'Sending…' : 'Request pass'}
      </button>
    </form>
  );
}
