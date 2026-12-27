// Building blocks of the Android look: icons, app bar, dialogs, text fields.

import { useId, useState, type ReactNode } from 'react';
import { MATERIAL_ICONS, type MaterialIcon } from './icons.ts';

export function Icon({ name, size = 24, className }: { name: MaterialIcon; size?: number; className?: string }) {
  return (
    <span className={`m-icon${className ? ` ${className}` : ''}`} style={{ fontSize: size, width: size }} aria-hidden>
      {String.fromCodePoint(MATERIAL_ICONS[name])}
    </span>
  );
}

/** A one-colour picture tinted with the current text colour. */
export function Tinted({ src, size }: { src: string; size: number }) {
  const mask = `url("${src}") center / contain no-repeat`;
  return <span className="m-tinted" style={{ width: size, height: size, mask, WebkitMask: mask }} aria-hidden />;
}

export function Spinner({ size = 20 }: { size?: number }) {
  return <span className="m-spinner" style={{ width: size, height: size }} role="progressbar" aria-label="Loading" />;
}

export function Loading() {
  return (
    <div className="m-loading">
      <Spinner size={36} />
    </div>
  );
}

export function AppBar({ title, onBack, action, start, plain }: { title: string; onBack?: () => void; action?: ReactNode; start?: boolean; plain?: boolean }) {
  return (
    <header className={`m-appbar${start ? ' start' : ''}${plain ? ' plain' : ''}`}>
      {onBack && (
        <button type="button" className="m-iconbtn m-appbar-back" onClick={onBack} aria-label="Back">
          <Icon name="arrow_back" />
        </button>
      )}
      <h1>{title}</h1>
      {action && <div className="m-appbar-action">{action}</div>}
    </header>
  );
}

export function Dialog({ title, children, actions, onClose, className }: { title?: string; children: ReactNode; actions?: ReactNode; onClose: () => void; className?: string }) {
  return (
    <div className="m-scrim" onClick={onClose}>
      <div className={`m-dialog${className ? ` ${className}` : ''}`} role="alertdialog" aria-modal="true" aria-label={title} onClick={(e) => e.stopPropagation()}>
        {title && <h2>{title}</h2>}
        <div className="m-dialog-body">{children}</div>
        {actions && <div className="m-dialog-actions">{actions}</div>}
      </div>
    </div>
  );
}

export function Empty({ icon, children }: { icon: MaterialIcon; children: ReactNode }) {
  return (
    <div className="m-empty">
      <Icon name={icon} size={56} />
      <p>{children}</p>
    </div>
  );
}

export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="m-loaderror" role="alert">
      <span>{message}</span>
      <button type="button" onClick={onRetry}>
        Retry
      </button>
    </div>
  );
}

interface TextFieldProps {
  label: string;
  icon: MaterialIcon;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  password?: boolean;
  error?: string | null;
  autoComplete: string;
}

/** The labelled text box used on the sign-in screens. */
export function TextField({ label, icon, value, onChange, placeholder, password, error, autoComplete }: TextFieldProps) {
  const id = useId();
  const [show, setShow] = useState(false);
  return (
    <div className="m-tf">
      <label htmlFor={id}>
        {label}
        <i> *</i>
      </label>
      <div className={`m-tf-box${error ? ' error' : ''}`}>
        <Icon name={icon} size={20} />
        <input
          id={id}
          type={password && !show ? 'password' : 'text'}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
        />
        {password && (
          <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
            <Icon name={show ? 'visibility_outlined' : 'visibility_off_outlined'} size={20} />
          </button>
        )}
      </div>
      {error && <small>{error}</small>}
    </div>
  );
}
