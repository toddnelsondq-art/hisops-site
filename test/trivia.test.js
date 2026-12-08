const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../netlify/trivia-core.js');
const SEED = require('../netlify/trivia_questions.json');

function memoryStore() {
  const map = new Map();
  return { map, get: async k => (map.has(k) ? JSON.parse(map.get(k)) : null), set: async (k, v) => { map.set(k, JSON.stringify(v)); } };
}

function deps(store, extraEnv = {}) {
  const env = { TRIVIA_PASSWORD: 'play', TRIVIA_ADMIN_PASSWORD: 'admin', ...extraEnv };
  let clock = 1000;
  return { store, env: n => env[n], delayMs: 0, now: () => ++clock };
}

const post = body => ({ method: 'POST', body: JSON.stringify(body) });
const parsed = res => JSON.parse(res.body);

test('the original questions pass validation unchanged in count', () => {
  const out = core.validate(SEED);
  assert.equal(out.error, undefined, out.error);
  assert.equal(out.categories.reduce((s, c) => s + c.qs.length, 0), SEED.reduce((s, c) => s + c.qs.length, 0));
});

test('players need the player password; admins need the admin password', async () => {
  const d = deps(memoryStore());
  assert.equal((await core.handle(post({ password: 'nope' }), d)).statusCode, 401);
  assert.equal((await core.handle(post({ password: 'admin' }), d)).statusCode, 401);
  const play = await core.handle(post({ password: 'play' }), d);
  assert.equal(play.statusCode, 200);
  assert.equal(parsed(play).categories.length, SEED.length);
  assert.equal((await core.handle(post({ action: 'admin-load', adminPassword: 'play' }), d)).statusCode, 401);
  assert.equal((await core.handle(post({ action: 'admin-load', adminPassword: 'admin' }), d)).statusCode, 200);
  assert.equal((await core.handle({ method: 'GET', body: '' }, d)).statusCode, 405);
});

test('missing passwords mean the feature is not set up', async () => {
  const d = deps(memoryStore(), { TRIVIA_PASSWORD: '', TRIVIA_ADMIN_PASSWORD: '' });
  assert.equal((await core.handle(post({ password: 'x' }), d)).statusCode, 503);
  assert.equal((await core.handle(post({ action: 'admin-load', adminPassword: 'x' }), d)).statusCode, 503);
});

test('a save changes what players get and keeps the previous set', async () => {
  const store = memoryStore();
  const d = deps(store);
  const loaded = parsed(await core.handle(post({ action: 'admin-load', adminPassword: 'admin' }), d));
  assert.equal(loaded.version, 'original');
  const cats = loaded.categories;
  cats[0].qs.push({ t: 'New question?', o: ['A', 'B', 'C'], c: 2 });
  cats[1].qs.splice(0, 1);
  cats.push({ name: 'Empty one', blurb: '', qs: [] });
  const saved = await core.handle(post({ action: 'admin-save', adminPassword: 'admin', version: 'original', categories: cats }), d);
  assert.equal(saved.statusCode, 200, saved.body);
  const next = parsed(saved);
  assert.notEqual(next.version, 'original');
  const added = next.categories[0].qs.at(-1);
  assert.equal(added.a, 'C', 'answer defaults to the correct choice');
  assert.equal(next.categories.at(-1).letter, 'E');
  assert.ok(store.map.has('questions-previous'));

  const play = parsed(await core.handle(post({ password: 'play' }), d));
  assert.equal(play.categories.length, SEED.length, 'empty categories are hidden from players');
  assert.equal(play.categories[0].qs.length, SEED[0].qs.length + 1);
  assert.equal(play.categories[1].qs.length, SEED[1].qs.length - 1);

  const stale = await core.handle(post({ action: 'admin-save', adminPassword: 'admin', version: 'original', categories: cats }), d);
  assert.equal(stale.statusCode, 409, 'saving over someone else\'s newer save is refused');
});

test('bad question sets are refused with a clear reason', () => {
  const q = { t: 'Q?', o: ['A', 'B', 'C'], c: 0 };
  const cases = [
    [[], /at least one category/],
    [[{ name: '', qs: [] }], /needs a name/],
    [[{ name: 'X', qs: [] }, { name: 'x', qs: [] }], /Two categories/],
    [[{ name: 'X', qs: [{ ...q, t: ' ' }] }], /question text/],
    [[{ name: 'X', qs: [{ ...q, o: ['A', 'B'] }] }], /exactly three/],
    [[{ name: 'X', qs: [{ ...q, o: ['A', '', 'C'] }] }], /empty choice/],
    [[{ name: 'X', qs: [{ ...q, o: ['A', 'a', 'C'] }] }], /the same/],
    [[{ name: 'X', qs: [{ ...q, c: 3 }] }], /correct choice/]
  ];
  for (const [input, pattern] of cases) assert.match(core.validate(input).error || '', pattern);
});
