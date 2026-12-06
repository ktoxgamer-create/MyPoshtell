import { MonitorSmartphone, Smartphone } from 'lucide-react';
import { switchUi, ui } from '../platform.ts';

const label = ui === 'android' ? 'Switch to iOS / web look' : 'Switch to Android look';

/** Icon button for the header. */
export function UiSwitchIcon() {
  return (
    <button type="button" className="icon-btn" onClick={switchUi} aria-label={label} title={label}>
      {ui === 'android' ? <MonitorSmartphone size={21} strokeWidth={1.8} /> : <Smartphone size={21} strokeWidth={1.8} />}
    </button>
  );
}

/** Text link, for the sign-in screen and the Android profile. */
export function UiSwitchLink({ className = 'link-btn' }: { className?: string }) {
  return (
    <button type="button" className={className} onClick={switchUi}>
      {ui === 'android' ? <MonitorSmartphone size={18} /> : <Smartphone size={18} />}
      {label}
    </button>
  );
}
