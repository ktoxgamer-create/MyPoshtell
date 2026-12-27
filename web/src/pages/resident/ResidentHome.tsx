import { Check, ChevronRight, DoorOpen, IndianRupee, Smartphone, UserRoundPen } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { canEditDetails } from '../../components/StayFields.tsx';
import { QrImage } from '../../components/QrImage.tsx';
import { isApp } from '../../platform.ts';
import { useSession } from '../../session.tsx';
import { bedName, dayTime, towerName } from '../../stay.ts';
import { longDate } from '../android/format.ts';

const APK_URL = 'https://github.com/ktoxgamer-create/MyPoshtell/releases/latest';
const SITE_URL = 'https://ktoxgamer-create.github.io/MyPoshtell/?ui=android';

const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;

export function ResidentHome() {
  const { user } = useSession();
  const app = user.application;
  const allocated = !!user.unit;
  const fees = app?.fees;
  const payments = [
    ['Hostel Fee', fees?.hostel],
    ['Caution Deposit', fees?.deposit],
    ['Mess Fee', fees?.mess],
  ].filter((row): row is [string, number] => typeof row[1] === 'number');

  return (
    <>
      <section className="w-appcard">
        <div>
          <span>{app ? 'Application No.' : 'Resident'}</span>
          <b className={allocated ? 'green' : 'amber'}>{allocated ? 'Room Allocated' : 'Approved'}</b>
        </div>
        <h2>{app?.no ?? user.username}</h2>
        <p>{user.name}</p>
        {app && (
          <small>
            Academic Year: {app.year}-{app.year + 1}
          </small>
        )}
        {user.unit && <small>Room: {[towerName(user.tower), user.unit, bedName(user.bed)].filter(Boolean).join(', ')}</small>}
        {(user.moveIn || user.moveOut) && (
          <small>
            Stay: {user.moveIn ? longDate(dayTime(user.moveIn)) : '—'} to {user.moveOut ? longDate(dayTime(user.moveOut)) : '—'}
          </small>
        )}
      </section>

      {allocated && (
        <section className="w-allocated">
          <span>
            <Check size={18} strokeWidth={2.5} />
          </span>
          <div>
            <h3>Room Allocated!</h3>
            <p>A room has been assigned to you. Download the MyPoshtell app to view your room details and your gate pass QR code.</p>
          </div>
        </section>
      )}

      <Link to="/passes" className="w-card w-linkcard">
        <span>
          <DoorOpen size={18} />
        </span>
        <div>
          <b>Gate Pass</b>
          <small>Request a pass and track its approval</small>
        </div>
        <ChevronRight size={16} />
      </Link>

      {canEditDetails(user) && (
        <Link to="/details" className="w-card w-linkcard">
          <span>
            <UserRoundPen size={18} />
          </span>
          <div>
            <b>My Details</b>
            <small>Edit your name, room, dates and phone numbers</small>
          </div>
          <ChevronRight size={16} />
        </Link>
      )}

      <section>
        <h3 className="w-title">Approval Pipeline</h3>
        <ol className="w-card w-pipeline">
          <Step title="Fee Payment" text="Hostel fee & caution deposit received" />
          <Step title="Under Review" text="Application being reviewed by office" />
          <Step title="Approved" text="Application approved by management" />
          <Step title="Room Allocated" text="Room & bed number has been assigned" current={!allocated} />
        </ol>
      </section>

      {payments.length > 0 && (
        <section>
          <h3 className="w-title">Payment Summary</h3>
          <div className="w-card w-payments">
            {payments.map(([label, amount]) => (
              <p key={label}>
                <span>
                  <IndianRupee size={14} /> {label}
                </span>
                <b>{rupees(amount)}</b>
              </p>
            ))}
          </div>
        </section>
      )}

      {!isApp && (
        <section className="w-card w-getapp">
          <h3>
            <Smartphone size={16} /> Get more details in the app
          </h3>
          <p>Download the MyPoshtell app to request passes, show your QR at the gate and see updates on your phone.</p>
          <div>
            <AppQr url={APK_URL}>Android</AppQr>
            <AppQr url={SITE_URL}>iOS (web app)</AppQr>
          </div>
        </section>
      )}
    </>
  );
}

function Step({ title, text, current }: { title: string; text: string; current?: boolean }) {
  return (
    <li className={current ? 'now' : 'done'}>
      <span aria-hidden>{current ? <i /> : <Check size={16} strokeWidth={2.5} />}</span>
      <div>
        <b>{title}</b>
        <small>{text}</small>
      </div>
      {current && <em>Now</em>}
    </li>
  );
}

function AppQr({ url, children }: { url: string; children: ReactNode }) {
  return (
    <a href={url} target="_blank" rel="noreferrer">
      <QrImage text={url} dark="#404A4D" className="w-appqr" />
      {children}
    </a>
  );
}
