// The "menu" Supabase Edge Function: copies the mess menu from the original My Poshtell app's server.
//
// The database (app.update_menu in schema.sql) calls it about once a day with a one-time ticket. It signs in to
// My Poshtell, reads the month's menu and saves it in our database. Calls without a valid ticket do nothing, so
// deploy it with "Verify JWT" turned off.
//
// Needs two secrets, the ID and password of a real My Poshtell account: MYPOSHTELL_ID and MYPOSHTELL_PASSWORD.
// They are only sent to My Poshtell's own server, and neither they nor the session are saved or logged.

// Deno is the runtime on Supabase. Declared here so the project's own type check can read this file.
export {};
declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (req: Request) => Promise<Response>): void };

const ORIGINAL = 'https://api.xendomo.com/api/v1';

type Json = Record<string, unknown>;

/** A problem to show the office. `refused`: the sign-in was turned down, so don't try again soon. */
class Problem extends Error {
  refused: boolean;
  constructor(message: string, refused = false) {
    super(message);
    this.refused = refused;
  }
}

const need = (name: string) => {
  const value = Deno.env.get(name);
  if (!value) throw new Problem(`The secret ${name} is not set in Supabase.`);
  return value;
};

/** Calls a database function that only the service role may use. */
async function rpc(name: string, args: unknown): Promise<unknown> {
  const secretKeys = Deno.env.get('SUPABASE_SECRET_KEYS');
  const key = (secretKeys && (JSON.parse(secretKeys) as Record<string, string>).default) || need('SUPABASE_SERVICE_ROLE_KEY');
  const headers: Record<string, string> = { 'Content-Type': 'application/json', apikey: key };
  // The older service_role key is a JWT and also goes in Authorization; the newer secret keys must not.
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(`${need('SUPABASE_URL')}/rest/v1/rpc/${name}`, { method: 'POST', headers, body: JSON.stringify(args) });
  const text = await res.text();
  if (!res.ok) throw new Error(`${name}: ${res.status} ${text}`);
  return text ? JSON.parse(text) : null;
}

/** One request to the original server, with the headers its app sends. */
async function original(path: string, hostel: string, options: { token?: string; body?: Json } = {}): Promise<{ status: number; reply: Json }> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Platform': 'mobile', 'X-Hostel-Id': hostel };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  let res: Response;
  try {
    res = await fetch(ORIGINAL + path, {
      method: options.body ? 'POST' : 'GET',
      headers,
      body: options.body && JSON.stringify(options.body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw new Problem("My Poshtell's server can't be reached.");
  }
  const reply = (await res.json().catch(() => null)) as Json | null;
  if (res.status >= 500 || !reply || typeof reply !== 'object') throw new Problem(`My Poshtell's server had a problem (${res.status}).`);
  return { status: res.status, reply };
}

const isObject = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): Json[] => (Array.isArray(v) ? v.filter(isObject) : []);
const text = (v: unknown) => (typeof v === 'string' ? v.trim().slice(0, 120) : '');

/** Only the published days, in our own shape. */
const publishedDays = (reply: Json) =>
  list(reply.data)
    .filter((d) => d.isPublished === true && /^\d{4}-\d\d-\d\d/.test(text(d.date)))
    .map((d) => ({
      date: text(d.date).slice(0, 10),
      meals: list(d.meals).map((m) => ({
        type: text(m.mealType).toUpperCase(),
        items: list(m.items)
          .map((i) => ({ name: text(i.name), veg: typeof i.isVeg === 'boolean' ? i.isVeg : null }))
          .filter((i) => i.name),
      })),
    }));

const mealTimings = (reply: Json) =>
  Object.fromEntries(
    Object.entries(isObject(reply.mealTimings) ? reply.mealTimings : {}).flatMap(([meal, v]) =>
      isObject(v) && text(v.start) && text(v.end) ? [[meal.toUpperCase(), { start: text(v.start), end: text(v.end) }]] : [],
    ),
  );

async function copyMenu(months: string[]): Promise<number> {
  const id = need('MYPOSHTELL_ID').trim();
  const password = need('MYPOSHTELL_PASSWORD');

  const info = await original('/auth/hostel-info', 'hostel001');
  const hostel = (isObject(info.reply.data) && text(info.reply.data.hostelId)) || 'hostel001';

  const login = await original('/auth/login', hostel, { body: { email: id, password, hostelId: hostel } });
  const token = isObject(login.reply.data) ? login.reply.data.token : null;
  if (typeof token !== 'string' || !token) {
    throw new Problem(`My Poshtell refused the sign-in: ${text(login.reply.message) || login.status}`, true);
  }

  const days: ReturnType<typeof publishedDays> = [];
  let timings: ReturnType<typeof mealTimings> = {};
  for (const month of months) {
    const { status, reply } = await original(`/mess/menu?month=${month}`, hostel, { token });
    if (status !== 200 || !Array.isArray(reply.data)) {
      throw new Problem(`My Poshtell didn't send the menu for ${month}: ${text(reply.message) || status}`);
    }
    days.push(...publishedDays(reply));
    timings = { ...timings, ...mealTimings(reply) };
  }
  await rpc('menu_save', { p_days: days, p_timings: timings });
  return days.length;
}

Deno.serve(async (req) => {
  try {
    const { ticket } = (await req.json().catch(() => ({}))) as { ticket?: unknown };
    if (typeof ticket !== 'string' || !/^[0-9a-f-]{36}$/.test(ticket)) return Response.json({ error: 'No ticket' }, { status: 400 });
    const months = (await rpc('menu_take', { p_ticket: ticket })) as string[] | null;
    if (!months) return Response.json({ days: 0 });
    try {
      const days = await copyMenu(months);
      console.log(`Saved ${days} days for ${months.join(', ')}`);
      return Response.json({ days });
    } catch (err) {
      if (!(err instanceof Problem)) throw err;
      console.error(err.message);
      await rpc('menu_failed', { p_problem: err.message, p_refused: err.refused });
      return Response.json({ days: 0 });
    }
  } catch (err) {
    console.error(err);
    return Response.json({ error: 'Not updated. See the function logs.' }, { status: 500 });
  }
});
