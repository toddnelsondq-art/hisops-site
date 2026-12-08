// DQ Hub Trivia server logic, kept apart from Netlify so it can be tested.
//
// Players send { password } and get the questions back if it matches
// TRIVIA_PASSWORD. The editor sends { action, adminPassword, ... } and needs
// TRIVIA_ADMIN_PASSWORD. Questions live in a key-value store (Netlify Blobs
// in production); until the first save they come from trivia_questions.json.

const crypto = require('crypto');
const SEED = require('./trivia_questions.json');

const KEY = 'questions';
const PREVIOUS_KEY = 'questions-previous';
const WRONG_PASSWORD_DELAY_MS = 600;
const LIMITS = Object.freeze({ categories: 30, questionsPerCategory: 300, text: 600, option: 200, name: 40, blurb: 120 });

function reply(statusCode, body) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow' },
    body: JSON.stringify(body)
  };
}

function digest(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

function matches(given, expected) {
  return Boolean(given) && crypto.timingSafeEqual(digest(given), digest(expected));
}

function clean(value, max) {
  return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';
}

// Returns { categories } in a tidy shape, or { error } saying what to fix.
function validate(input) {
  if (!Array.isArray(input) || input.length === 0) return { error: 'There must be at least one category.' };
  if (input.length > LIMITS.categories) return { error: `There can be at most ${LIMITS.categories} categories.` };
  const names = new Set();
  const categories = [];
  for (const [ci, c] of input.entries()) {
    const where = `Category ${ci + 1}`;
    if (!c || typeof c !== 'object') return { error: `${where} is not valid.` };
    const name = clean(c.name, LIMITS.name);
    if (!name) return { error: `${where} needs a name.` };
    if (names.has(name.toLowerCase())) return { error: `Two categories are named "${name}".` };
    names.add(name.toLowerCase());
    if (!Array.isArray(c.qs)) return { error: `"${name}" has no question list.` };
    if (c.qs.length > LIMITS.questionsPerCategory) return { error: `"${name}" has more than ${LIMITS.questionsPerCategory} questions.` };
    const qs = [];
    for (const [qi, q] of c.qs.entries()) {
      const at = `"${name}" question ${qi + 1}`;
      if (!q || typeof q !== 'object') return { error: `${at} is not valid.` };
      const t = clean(q.t, LIMITS.text);
      if (!t) return { error: `${at} needs question text.` };
      if (!Array.isArray(q.o) || q.o.length !== 3) return { error: `${at} needs exactly three choices.` };
      const o = q.o.map(x => clean(x, LIMITS.option));
      if (o.some(x => !x)) return { error: `${at} has an empty choice.` };
      if (new Set(o.map(x => x.toLowerCase())).size !== 3) return { error: `${at} has two choices that are the same.` };
      if (![0, 1, 2].includes(q.c)) return { error: `${at} needs a correct choice picked.` };
      qs.push({ t, a: clean(q.a, LIMITS.text) || o[q.c], n: clean(q.n, LIMITS.text), h: clean(q.h, LIMITS.text), o, c: q.c });
    }
    const letter = clean(c.letter, 2) || name.charAt(0).toUpperCase();
    categories.push({ name, letter, blurb: clean(c.blurb, LIMITS.blurb), qs });
  }
  return { categories };
}

async function load(store) {
  const saved = await store.get(KEY);
  if (saved && Array.isArray(saved.categories)) return saved;
  return { categories: SEED, version: 'original' };
}

function parse(body) {
  try {
    const value = JSON.parse(body || '{}');
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

// request: { method, body }. deps: { store: { get(key), set(key, value) }, env(name), delayMs?, now? }
async function handle(request, deps) {
  if (request.method !== 'POST') return reply(405, { error: 'Use POST' });
  const delay = deps.delayMs ?? WRONG_PASSWORD_DELAY_MS;
  const body = parse(request.body);
  const action = body.action || 'play';

  if (action === 'play') {
    const expected = String(deps.env('TRIVIA_PASSWORD') || '').trim();
    if (!expected) return reply(503, { error: 'Trivia is not set up yet: no password has been set.' });
    if (!matches(String(body.password || '').trim(), expected)) {
      await wait(delay);
      return reply(401, { error: 'That password is not right.' });
    }
    const data = await load(deps.store);
    return reply(200, { categories: data.categories.filter(c => c.qs.length > 0) });
  }

  if (action !== 'admin-load' && action !== 'admin-save') return reply(400, { error: 'Unknown action.' });
  const adminExpected = String(deps.env('TRIVIA_ADMIN_PASSWORD') || '').trim();
  if (!adminExpected) return reply(503, { error: 'The editor is not set up yet: no admin password has been set.' });
  if (!matches(String(body.adminPassword || '').trim(), adminExpected)) {
    await wait(delay);
    return reply(401, { error: 'That admin password is not right.' });
  }

  const current = await load(deps.store);
  if (action === 'admin-load') return reply(200, current);

  if (body.version !== current.version) {
    return reply(409, { error: 'Someone else saved changes since you opened the editor. Reload to see them, then make your change again.' });
  }
  const checked = validate(body.categories);
  if (checked.error) return reply(400, { error: checked.error });
  const next = { categories: checked.categories, version: String((deps.now || Date.now)()) };
  await deps.store.set(PREVIOUS_KEY, current);
  await deps.store.set(KEY, next);
  return reply(200, next);
}

module.exports = { handle, validate, LIMITS };
