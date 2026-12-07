// DQ Hub Trivia: hands out the question set only to people who know the
// shared password. The password lives in the TRIVIA_PASSWORD environment
// variable (Netlify site settings), so it can be changed without a deploy.

const crypto = require('crypto');
const CATEGORIES = require('../trivia_questions.json');

const WRONG_PASSWORD_DELAY_MS = 600;

function json(statusCode, body) {
  return {
    statusCode,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow'
    },
    body: JSON.stringify(body)
  };
}

function digest(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest();
}

function passwordMatches(given, expected) {
  return crypto.timingSafeEqual(digest(given), digest(expected));
}

function readPassword(event) {
  try {
    const raw = event.isBase64Encoded ? Buffer.from(event.body || '', 'base64').toString('utf8') : (event.body || '');
    const body = JSON.parse(raw || '{}');
    return typeof body.password === 'string' ? body.password : '';
  } catch {
    return '';
  }
}

const wait = ms => new Promise(resolve => setTimeout(resolve, ms));

async function handler(event, options = {}) {
  if (event.httpMethod !== 'POST') return json(405, { error: 'Use POST' });
  const expected = String(process.env.TRIVIA_PASSWORD || '').trim();
  if (!expected) return json(503, { error: 'Trivia is not set up yet: no password has been set.' });
  const given = readPassword(event).trim();
  if (!given || !passwordMatches(given, expected)) {
    await wait(options.delayMs ?? WRONG_PASSWORD_DELAY_MS);
    return json(401, { error: 'That password is not right.' });
  }
  return json(200, { categories: CATEGORIES });
}

exports.handler = event => handler(event);
exports._test = { handler };
