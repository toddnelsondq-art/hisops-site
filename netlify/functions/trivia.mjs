// DQ Hub Trivia endpoint (/.netlify/functions/trivia). See ../trivia-core.js.
import { getStore } from '@netlify/blobs';
import core from '../trivia-core.js';

function env(name) {
  const fromNetlify = globalThis.Netlify?.env?.get(name);
  return fromNetlify ?? process.env[name];
}

export default async req => {
  const blobs = getStore({ name: 'trivia', consistency: 'strong' });
  const store = {
    get: key => blobs.get(key, { type: 'json' }),
    set: (key, value) => blobs.setJSON(key, value)
  };
  const body = req.method === 'POST' ? await req.text() : '';
  if (body.length > 1_000_000) return new Response(JSON.stringify({ error: 'Too much data.' }), { status: 413 });
  const result = await core.handle({ method: req.method, body }, { store, env });
  return new Response(result.body, { status: result.statusCode, headers: result.headers });
};
