import { Copy, Search, UserPlus, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { Role, UserRecord } from '../../../../shared/types.ts';
import { errorMessage, patch, post } from '../../api.ts';
import { StayFields, stayBody, stayValues } from '../../components/StayFields.tsx';
import { ConfirmButton, ErrorBanner, LoadingCards, SectionLabel } from '../../components/ui.tsx';
import { useResource } from '../../hooks.ts';
import { useSession } from '../../session.tsx';
import { bedName, hasStay, roomName, towerName } from '../../stay.ts';
import { useToast } from '../../toast.tsx';
import { useAdmin } from './AdminLayout.tsx';

const ROLE_NAME: Record<Role, string> = { resident: 'Resident', gate: 'Gate screen', admin: 'Office' };
const SECTION: Record<Role, string> = { resident: 'Residents', gate: 'Gate screens', admin: 'Office' };

function makePassword(): string {
  const alphabet = 'abcdefghjkmnpqrstuvwxyz23456789';
  return Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => alphabet[b % alphabet.length]).join('');
}

const suggestUsername = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .join('.')
    .replace(/[^a-z0-9._-]/g, '')
    .slice(0, 32);

/** "Tower - 5 · Room 312 · Bed C" */
const whereabouts = (u: UserRecord) => [towerName(u.tower), roomName(u.unit), bedName(u.bed)].filter(Boolean).join(' · ');

interface Credentials {
  name: string;
  username: string;
  password: string;
}

export function People() {
  const { refreshKey } = useAdmin();
  const list = useResource<{ users: UserRecord[] }>('/admin/users', 120_000, refreshKey);
  const [adding, setAdding] = useState(false);
  const [openId, setOpenId] = useState<number | null>(null);
  const [filter, setFilter] = useState('');
  const [credentials, setCredentials] = useState<Credentials | null>(null);

  if (!list.data) return list.error ? <ErrorBanner message={list.error} onRetry={() => void list.reload()} /> : <LoadingCards />;

  const f = filter.trim().toLowerCase();
  const users = list.data.users.filter(
    (u) => !f || u.name.toLowerCase().includes(f) || u.username.includes(f) || whereabouts(u).toLowerCase().includes(f),
  );

  function saved(user: UserRecord) {
    list.setData((d) => d && { users: d.users.some((u) => u.id === user.id) ? d.users.map((u) => (u.id === user.id ? user : u)) : [...d.users, user] });
  }

  return (
    <>
      {credentials && <CredentialsCard credentials={credentials} onClose={() => setCredentials(null)} />}

      {adding ? (
        <AddPerson
          full={list.data.users.some(hasStay)}
          onCancel={() => setAdding(false)}
          onAdded={(user, password) => {
            saved(user);
            setAdding(false);
            setCredentials({ name: user.name, username: user.username, password });
          }}
        />
      ) : (
        <button type="button" className="btn btn-outline" onClick={() => setAdding(true)}>
          <UserPlus size={20} strokeWidth={1.7} /> Add a person
        </button>
      )}

      <label className="search">
        <Search size={18} strokeWidth={1.8} />
        <input type="search" placeholder="Search people" value={filter} onChange={(e) => setFilter(e.target.value)} />
      </label>

      {(['resident', 'gate', 'admin'] as Role[]).map((role) => {
        const group = users.filter((u) => u.role === role);
        if (group.length === 0) return null;
        return (
          <section key={role} className="stack-tight">
            <SectionLabel>
              {SECTION[role]} · {group.length}
            </SectionLabel>
            <div className="card list-card">
              {group.map((u) => (
                <PersonRow
                  key={u.id}
                  user={u}
                  open={openId === u.id}
                  onToggle={() => setOpenId(openId === u.id ? null : u.id)}
                  onSaved={saved}
                  onNewPassword={(password) => setCredentials({ name: u.name, username: u.username, password })}
                />
              ))}
            </div>
          </section>
        );
      })}
    </>
  );
}

function CredentialsCard({ credentials, onClose }: { credentials: Credentials; onClose: () => void }) {
  const toast = useToast();
  const text = `MyPoshtell sign-in\nUsername: ${credentials.username}\nTemporary password: ${credentials.password}`;
  return (
    <div className="card credentials">
      <div className="pass-head">
        <h2 className="pass-title">Share with {credentials.name}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          <X size={20} />
        </button>
      </div>
      <div className="tiles">
        <div className="tile">
          <span className="tile-label">Username</span>
          <span className="tile-value mono">{credentials.username}</span>
        </div>
        <div className="tile">
          <span className="tile-label">Temporary password</span>
          <span className="tile-value mono">{credentials.password}</span>
        </div>
      </div>
      <p className="pass-note muted">They will choose their own password when they first sign in. This is shown only once.</p>
      <button
        type="button"
        className="btn btn-quiet"
        onClick={() =>
          navigator.clipboard?.writeText(text).then(
            () => toast('Copied.'),
            () => toast("Couldn't copy. Write it down instead.", 'error'),
          )
        }
      >
        <Copy size={18} /> Copy
      </button>
    </div>
  );
}

function AddPerson({ full, onCancel, onAdded }: { full: boolean; onCancel: () => void; onAdded: (user: UserRecord, password: string) => void }) {
  const [role, setRole] = useState<Role>('resident');
  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [stay, setStay] = useState(stayValues());
  const [phone, setPhone] = useState('');
  const [parentPhone, setParentPhone] = useState('');
  const [password, setPassword] = useState(makePassword);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await post<{ user: UserRecord }>('/admin/users', {
        role,
        name,
        username,
        ...(role === 'resident' && stayBody(stay, full)),
        phone,
        parentPhone: role === 'resident' ? parentPhone : undefined,
        password,
      });
      onAdded(res.user, password);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="card form" onSubmit={submit}>
      <h2 className="form-title">Add a person</h2>
      <fieldset className="field">
        <legend>They are</legend>
        <div className="choice-row">
          {(['resident', 'gate', 'admin'] as Role[]).map((r) => (
            <button key={r} type="button" className={`choice center${role === r ? ' active' : ''}`} onClick={() => setRole(r)}>
              <strong>{ROLE_NAME[r]}</strong>
            </button>
          ))}
        </div>
      </fieldset>
      <label className="field">
        <span>{role === 'gate' ? 'Gate name' : 'Full name'}</span>
        <input
          className="input"
          value={name}
          placeholder={role === 'gate' ? 'e.g. Main Gate' : ''}
          onChange={(e) => {
            setName(e.target.value);
            if (!usernameTouched) setUsername(suggestUsername(e.target.value));
          }}
          required
        />
      </label>
      <label className="field">
        <span>Username</span>
        <input
          className="input"
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            setUsernameTouched(true);
          }}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          required
        />
      </label>
      {role === 'resident' && <StayFields values={stay} onChange={setStay} full={full} />}
      {role !== 'gate' && (
        <label className="field">
          <span>Phone (optional)</span>
          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
        </label>
      )}
      {role === 'resident' && (
        <label className="field">
          <span>Parent's mobile (optional)</span>
          <input className="input" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} inputMode="tel" />
        </label>
      )}
      <label className="field">
        <span>{role === 'gate' ? 'Password for the gate device' : 'Temporary password'}</span>
        <div className="input-with-btn">
          <input className="input mono" value={password} onChange={(e) => setPassword(e.target.value)} spellCheck={false} />
          <button type="button" className="btn btn-quiet" onClick={() => setPassword(makePassword())}>
            New
          </button>
        </div>
      </label>
      {error && <p className="form-error">{error}</p>}
      <div className="btn-row">
        <button type="button" className="btn btn-quiet" onClick={onCancel}>
          Cancel
        </button>
        <button className="btn btn-primary" disabled={busy}>
          {busy ? 'Adding…' : 'Add'}
        </button>
      </div>
    </form>
  );
}

function PersonRow({
  user,
  open,
  onToggle,
  onSaved,
  onNewPassword,
}: {
  user: UserRecord;
  open: boolean;
  onToggle: () => void;
  onSaved: (user: UserRecord) => void;
  onNewPassword: (password: string) => void;
}) {
  const { user: me } = useSession();
  const toast = useToast();
  const [name, setName] = useState(user.name);
  const [stay, setStay] = useState(stayValues(user));
  const [phone, setPhone] = useState(user.phone ?? '');
  const [parentPhone, setParentPhone] = useState(user.parentPhone ?? '');
  const [busy, setBusy] = useState(false);

  async function update(body: Record<string, unknown>, message: string) {
    const res = await patch<{ user: UserRecord }>(`/admin/users/${user.id}`, body);
    onSaved(res.user);
    toast(message);
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await update(user.role === 'resident' ? { name, phone, parentPhone, ...stayBody(stay, hasStay(user)) } : { name, phone }, 'Saved.');
    } catch (err) {
      toast(errorMessage(err), 'error');
    } finally {
      setBusy(false);
    }
  }

  const meta = [user.username, whereabouts(user), user.phone].filter(Boolean).join(' · ');

  return (
    <div className={`person${open ? ' open' : ''}${user.active ? '' : ' inactive'}`}>
      <button type="button" className="person-row" onClick={onToggle} aria-expanded={open}>
        <span className="avatar">{user.name.slice(0, 1).toUpperCase()}</span>
        <span className="person-text">
          <strong>{user.name}</strong>
          <small>{meta}</small>
        </span>
        {!user.active && <span className="pill pill-cancelled">Off</span>}
        {user.active && user.mustChangePassword && <span className="pill pill-pending">New</span>}
      </button>
      {open && (
        <form className="person-edit" onSubmit={save}>
          <label className="field">
            <span>Name</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          {user.role === 'resident' && <StayFields values={stay} onChange={setStay} full={hasStay(user)} />}
          {user.role !== 'gate' && (
            <label className="field">
              <span>Phone</span>
              <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} inputMode="tel" />
            </label>
          )}
          {user.role === 'resident' && (
            <label className="field">
              <span>Parent's mobile</span>
              <input className="input" value={parentPhone} onChange={(e) => setParentPhone(e.target.value)} inputMode="tel" />
            </label>
          )}
          <button className="btn btn-primary" disabled={busy}>
            Save
          </button>
          <div className="btn-row">
            <ConfirmButton
              className="btn btn-quiet"
              confirmLabel="Tap to reset"
              onConfirm={async () => {
                const password = makePassword();
                await update({ password }, 'Password reset.');
                onNewPassword(password);
              }}
            >
              Reset password
            </ConfirmButton>
            {user.id !== me.id && (
              <ConfirmButton
                className={user.active ? 'btn btn-danger-outline' : 'btn btn-outline'}
                confirmLabel={user.active ? 'Tap to turn off' : 'Tap to turn on'}
                onConfirm={() => update({ active: !user.active }, user.active ? 'Account turned off.' : 'Account turned on.')}
              >
                {user.active ? 'Turn off' : 'Turn on'}
              </ConfirmButton>
            )}
          </div>
        </form>
      )}
    </div>
  );
}
