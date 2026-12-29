// The mess menu, copied once a day from the original app (supabase/functions/menu): the card on the home page and
// the page with a week to choose from.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Menu, MenuStatus } from '../../../../shared/types.ts';
import { errorMessage, post } from '../../api.ts';
import breakfast from '../../assets/orig/breakfast.webp';
import dinner from '../../assets/orig/dinner.webp';
import lunch from '../../assets/orig/lunch.webp';
import { useNow, useResource } from '../../hooks.ts';
import { useToast } from '../../toast.tsx';
import { fullDate } from './format.ts';
import type { MaterialIcon } from './icons.ts';
import { AppBar, Icon } from './kit.tsx';

const MEALS = [
  { type: 'BREAKFAST', name: 'Breakfast', image: breakfast, tint: '#EEF9FF', time: '7:00 AM – 9:00 AM' },
  { type: 'LUNCH', name: 'Lunch', image: lunch, tint: '#FFF8EE', time: '12:30 PM – 2:30 PM' },
  { type: 'DINNER', name: 'Dinner', image: dinner, tint: '#EEFBF4', time: '7:00 PM – 9:00 PM' },
];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/** The database is older than 1.4.0 and has no menu. */
const missing = (error: string | null) => error === 'Not found';

/** Asks more often until the first copy has arrived. */
function useMenu() {
  const [first, setFirst] = useState(false);
  const menu = useResource<Menu>('/menu', first ? 15_000 : 600_000);
  const waiting = menu.data !== null && menu.data.updatedAt === null;
  if (waiting !== first) setFirst(waiting);
  return menu;
}

const pad = (n: number) => String(n).padStart(2, '0');
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** "07:00" → "7:00 AM" */
function clock(time: string): string {
  const [h, m] = time.split(':');
  const hour = Number(h);
  if (!m || !Number.isInteger(hour)) return time;
  return `${hour % 12 || 12}:${m} ${hour < 12 ? 'AM' : 'PM'}`;
}

function mealTime(menu: Menu | null, meal: (typeof MEALS)[number]): string {
  const t = menu?.timings[meal.type];
  return t ? `${clock(t.start)} – ${clock(t.end)}` : meal.time;
}

const mealItems = (menu: Menu | null, date: string, type: string) =>
  menu?.days.find((d) => d.date === date)?.meals.find((m) => m.type === type)?.items ?? [];

export function TodaysMess({ title }: { title: (day: string, link: string) => ReactNode }) {
  const menu = useMenu();
  const now = new Date(useNow());
  return (
    <section className="m-homecard mess">
      {title(WEEKDAYS[now.getDay()]!, missing(menu.error) ? '/coming-soon' : '/menu')}
      <hr />
      {missing(menu.error) ? (
        <p>Today's menu has not been added yet.</p>
      ) : (
        MEALS.map((meal) => {
          const items = mealItems(menu.data, dateKey(now), meal.type);
          return (
            <Link key={meal.type} to="/menu" className="m-messrow">
              <span style={{ background: meal.tint }}>
                <img src={meal.image} alt="" />
              </span>
              <div>
                <b>{meal.name}</b>
                <small>{mealTime(menu.data, meal)}</small>
                <p>
                  {items.length
                    ? items.map((i) => i.name).join(' • ')
                    : menu.data
                      ? 'Menu not published'
                      : menu.error
                        ? 'Unable to load menu'
                        : 'Loading menu…'}
                </p>
              </div>
            </Link>
          );
        })
      )}
    </section>
  );
}

/** `office` adds a line about the daily copy. */
export function MessMenuPage({ office }: { office?: boolean }) {
  const navigate = useNavigate();
  const menu = useMenu();
  const today = new Date(useNow());
  const [chosen, setChosen] = useState(() => dateKey(today));
  const week = Array.from({ length: 7 }, (_, i) => new Date(today.getFullYear(), today.getMonth(), today.getDate() - today.getDay() + i));
  const published = menu.data?.days.some((d) => d.date === chosen);

  return (
    <div className="m-menupage">
      <AppBar title="Mess Menu" onBack={() => navigate('/')} />
      <nav className="m-week">
        {week.map((d) => {
          const key = dateKey(d);
          return (
            <button key={key} type="button" className={key === chosen ? 'active' : undefined} aria-pressed={key === chosen} aria-label={`${WEEKDAYS[d.getDay()]} ${d.getDate()}`} onClick={() => setChosen(key)}>
              <b>{WEEKDAYS[d.getDay()]!.slice(0, 3)}</b>
              <small>{d.getDate()}</small>
            </button>
          );
        })}
      </nav>
      {office && <CopyStatus onUpdated={() => void menu.reload()} />}
      <main>
        {!menu.data ? (
          menu.error ? (
            <Message icon="wifi_off_rounded" title="Unable to load the menu" text={menu.error}>
              <button type="button" className="m-btn outlined" onClick={() => void menu.reload()}>
                Try again
              </button>
            </Message>
          ) : (
            MEALS.map((m) => <div key={m.type} className="m-mealcard loading" />)
          )
        ) : !published ? (
          <Message icon="restaurant_menu_rounded" title="Menu not published" text="The menu for this date is not available yet." />
        ) : (
          <>
            {MEALS.map((meal) => {
              const items = mealItems(menu.data, chosen, meal.type);
              return (
                <section key={meal.type} className="m-mealcard">
                  <div>
                    <h2>{meal.name}</h2>
                    <time>({mealTime(menu.data, meal)})</time>
                    {items.length ? (
                      <ul>
                        {items.map((item, i) => (
                          <li key={i} className={item.veg ? 'veg' : undefined}>
                            {item.name}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p>Menu not published</p>
                    )}
                  </div>
                  <img src={meal.image} alt="" />
                </section>
              );
            })}
            <p className="m-menunote">Menus are subject to change without prior notice.</p>
          </>
        )}
      </main>
    </div>
  );
}

function Message({ icon, title, text, children }: { icon: MaterialIcon; title: string; text: string; children?: ReactNode }) {
  return (
    <div className="m-menumsg">
      <Icon name={icon} size={48} />
      <h2>{title}</h2>
      <p>{text}</p>
      {children}
    </div>
  );
}

/** What the office should know about the copy, and whether it needs them. */
export function describeCopy(s: MenuStatus, now: number): { text: string; bad: boolean } {
  const busy = s.triedAt !== null && s.triedAt > (s.answeredAt ?? 0);
  if (busy && now - s.triedAt! < 90_000) return { text: 'Updating…', bad: false };
  if (busy) return { text: 'The "menu" function in Supabase did not answer. Is it deployed, with JWT verification off?', bad: true };
  if (s.problem) return { text: s.problem, bad: true };
  return s.updatedAt ? { text: `Copied from My Poshtell on ${fullDate(s.updatedAt)}`, bad: false } : { text: 'Not copied yet', bad: false };
}

function CopyStatus({ onUpdated }: { onUpdated: () => void }) {
  const status = useResource<MenuStatus>('/admin/menu', 5_000);
  const toast = useToast();
  const s = status.data;
  // Show a new copy as soon as it has arrived.
  const reload = useRef(onUpdated);
  reload.current = onUpdated;
  const updatedAt = s?.updatedAt;
  useEffect(() => {
    if (updatedAt) reload.current();
  }, [updatedAt]);
  if (!s) return null;
  const { text, bad } = describeCopy(s, Date.now());

  async function update() {
    try {
      const { started } = await post<{ started: boolean }>('/admin/menu/update');
      if (!started) toast('Please wait a moment before trying again.', 'error');
      await status.reload();
    } catch (err) {
      toast(errorMessage(err), 'error');
    }
  }

  return (
    <div className={`m-copystatus${bad ? ' bad' : ''}`} role="status">
      <span>{text}</span>
      <button type="button" onClick={() => void update()}>
        Update now
      </button>
    </div>
  );
}
