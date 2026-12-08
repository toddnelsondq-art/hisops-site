// DQ Hub Trivia. Each visitor picks a category, answers one question, and the
// app goes back home for the next person. The questions come from
// /.netlify/functions/trivia, which only answers with the shared password.
(function () {
  'use strict';

  var PASSWORD_KEY = 'dqTrivia.password';
  var MODE_KEY = 'dqTrivia.mode';
  var ENDPOINT = '/.netlify/functions/trivia';

  var main = document.getElementById('main');
  var backBtn = document.getElementById('back');
  var kicker = document.getElementById('kicker');
  var headline = document.getElementById('headline');

  var SOUND_KEY = 'dqTrivia.sound';

  var cats = [];
  var used = [];
  var state = { view: 'loading', cat: 0, q: 0, picked: -1, done: false, judged: '', error: '' };
  var mode = readStore(MODE_KEY) === 'host' ? 'host' : 'choice';
  var soundOn = readStore(SOUND_KEY) !== 'off';

  function play(right) {
    if (!soundOn || !window.TriviaSounds) return;
    try { if (right) window.TriviaSounds.win(); else window.TriviaSounds.lose(); } catch (e) { /* no sound on this device */ }
  }

  function readStore(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }
  function writeStore(key, value) {
    try {
      if (value === null) localStorage.removeItem(key); else localStorage.setItem(key, value);
    } catch (e) { /* private browsing: just don't remember */ }
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      if (k === 'text') node.textContent = attrs[k];
      else if (k === 'onclick') node.addEventListener('click', attrs[k]);
      else if (k === 'className') node.className = attrs[k];
      else if (attrs[k] === true) node.setAttribute(k, '');
      else if (attrs[k] !== false && attrs[k] != null) node.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function unlock(password) {
    return fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: password })
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (body) {
        if (res.ok && body && Array.isArray(body.categories)) return body.categories;
        var err = new Error(body && body.error ? body.error : 'Something went wrong. Try again.');
        err.status = res.status;
        throw err;
      });
    });
  }

  function loaded(categories, password) {
    writeStore(PASSWORD_KEY, password);
    cats = categories;
    used = cats.map(function () { return []; });
    goHome();
  }

  function goHome() {
    state.view = 'home';
    render();
    window.scrollTo(0, 0);
  }

  function startCat(ci) {
    var total = cats[ci].qs.length;
    var list = used[ci];
    if (list.length >= total) list = used[ci] = [];
    var pool = [];
    for (var k = 0; k < total; k++) if (list.indexOf(k) < 0) pool.push(k);
    var pick = pool[Math.floor(Math.random() * pool.length)];
    list.push(pick);
    state.view = 'quiz';
    state.cat = ci;
    state.q = pick;
    state.picked = -1;
    state.done = false;
    state.judged = '';
    render();
    window.scrollTo(0, 0);
  }

  function setHeader(k, h, showBack) {
    kicker.textContent = k;
    headline.textContent = h;
    backBtn.hidden = !showBack;
  }

  function renderGate() {
    setHeader('DQ Hub', 'Trivia', false);
    var input = el('input', { type: 'password', id: 'pw', autocomplete: 'current-password', enterkeyhint: 'go' });
    var btn = el('button', { type: 'submit', className: 'primary', text: 'Start' });
    var form = el('form', { className: 'gate' }, [
      el('p', { className: 'lead', text: 'Enter the password you were given to play.' }),
      el('label', { for: 'pw', text: 'Password' }),
      input,
      state.error ? el('p', { className: 'error', role: 'alert', text: state.error }) : null,
      btn
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var pw = input.value.trim();
      if (!pw) return;
      btn.disabled = true;
      btn.textContent = 'Checking…';
      unlock(pw).then(function (c) { state.error = ''; loaded(c, pw); }).catch(function (err) {
        state.error = err.message;
        render();
      });
    });
    main.appendChild(form);
    input.focus();
  }

  function renderHome() {
    setHeader('DQ Hub', 'Trivia', false);
    main.appendChild(el('div', { className: 'mode', role: 'group', 'aria-label': 'How to answer' }, [
      el('button', { type: 'button', 'aria-pressed': String(mode === 'choice'), text: 'Multiple choice', onclick: function () { setMode('choice'); } }),
      el('button', { type: 'button', 'aria-pressed': String(mode === 'host'), text: 'Host checks answer', onclick: function () { setMode('host'); } })
    ]));
    main.appendChild(el('div', { className: 'sound' }, [
      el('span', { className: 'sound-label', text: 'Cheers and buzzer sounds' }),
      el('button', { type: 'button', 'aria-pressed': String(soundOn), 'aria-label': 'Sounds', text: soundOn ? 'On' : 'Off', onclick: function () {
        soundOn = !soundOn;
        writeStore(SOUND_KEY, soundOn ? 'on' : 'off');
        if (soundOn && window.TriviaSounds) { try { window.TriviaSounds.ding(); } catch (e) { /* no sound */ } }
        render();
      } })
    ]));
    main.appendChild(el('p', { className: 'lead', text: 'Pick a category to get your question.' }));
    cats.forEach(function (c, ci) {
      main.appendChild(el('button', { type: 'button', className: 'cat', onclick: function () { startCat(ci); } }, [
        el('div', { className: 'letter', text: c.letter }),
        el('div', { className: 'cat-text' }, [
          el('div', { className: 'cat-name', text: c.name }),
          el('div', { className: 'cat-blurb', text: c.blurb }),
          el('div', { className: 'cat-count', text: c.qs.length + ' questions' })
        ])
      ]));
    });
    main.appendChild(el('button', { type: 'button', className: 'small-link', text: 'Lock this device', onclick: function () {
      writeStore(PASSWORD_KEY, null);
      cats = [];
      state.view = 'gate';
      state.error = '';
      render();
    } }));
  }

  function setMode(m) {
    mode = m;
    writeStore(MODE_KEY, m);
    render();
  }

  function renderQuiz() {
    var cat = cats[state.cat];
    var q = cat.qs[state.q];
    setHeader(cat.name, 'Your question', true);
    main.appendChild(el('div', { className: 'question', text: q.t }));
    if (mode === 'choice') renderChoice(q); else renderHost(q);
  }

  function renderChoice(q) {
    q.o.forEach(function (label, idx) {
      var cls = 'option', mark = '';
      if (state.done) {
        if (idx === q.c) { cls += ' right'; mark = 'Correct'; }
        else if (idx === state.picked) { cls += ' wrong'; mark = 'Not quite'; }
      } else if (idx === state.picked) { cls += ' selected'; mark = 'Selected'; }
      main.appendChild(el('button', { type: 'button', className: cls, 'aria-pressed': String(idx === state.picked), onclick: function () {
        if (state.done) return;
        state.picked = idx;
        render();
      } }, [el('span', { text: label }), el('span', { className: 'mark', text: mark })]));
    });
    if (!state.done) {
      main.appendChild(el('button', { type: 'button', className: 'primary', text: 'Submit', disabled: state.picked < 0, onclick: function () {
        if (state.picked < 0) return;
        state.done = true;
        render();
        play(state.picked === q.c);
      } }));
      return;
    }
    var right = state.picked === q.c;
    main.appendChild(el('div', { className: 'result ' + (right ? 'good' : 'bad') }, [
      el('div', { className: 'result-title', text: right ? 'Correct!' : 'Not quite' }),
      el('div', { className: 'result-answer', text: 'Answer: ' + q.a }),
      q.n ? el('div', { className: 'result-note', text: q.n }) : null
    ]));
    main.appendChild(el('button', { type: 'button', className: 'primary', text: 'Next person', onclick: goHome }));
  }

  function renderHost(q) {
    if (!state.done) {
      main.appendChild(el('p', { className: 'hint', text: 'Say your answer out loud. The host will check it.' }));
      main.appendChild(el('button', { type: 'button', className: 'primary', text: 'Show answer', onclick: function () { state.done = true; render(); } }));
      main.appendChild(el('button', { type: 'button', className: 'link', text: 'Give me a different question', onclick: function () { startCat(state.cat); } }));
      return;
    }
    var judged = state.judged;
    main.appendChild(el('div', { className: 'result ' + (judged === 'right' ? 'good' : judged === 'wrong' ? 'bad' : 'reveal') }, [
      judged ? el('div', { className: 'result-title', text: judged === 'right' ? 'Correct!' : 'Not quite' }) : null,
      el('div', { className: 'result-label', text: 'Answer' }),
      el('div', { className: 'result-answer', text: q.a }),
      q.n ? el('div', { className: 'result-note', text: q.n }) : null,
      q.h ? el('div', { className: 'result-note strong', text: 'Host note: ' + q.h }) : null
    ]));
    main.appendChild(el('p', { className: 'judge-label', text: 'Did they get it?' }));
    main.appendChild(el('div', { className: 'judge' }, [
      el('button', { type: 'button', className: 'yes', text: '✓ Right', onclick: function () { judge('right'); } }),
      el('button', { type: 'button', className: 'no', text: '✕ Wrong', onclick: function () { judge('wrong'); } })
    ]));
    main.appendChild(el('button', { type: 'button', className: 'primary', text: 'Next person', onclick: goHome }));
  }

  function judge(result) {
    state.judged = result;
    render();
    play(result === 'right');
  }

  function render() {
    main.textContent = '';
    if (state.view === 'loading') { setHeader('DQ Hub', 'Trivia', false); main.appendChild(el('p', { className: 'lead', text: 'Loading…' })); }
    else if (state.view === 'gate') renderGate();
    else if (state.view === 'home') renderHome();
    else renderQuiz();
  }

  backBtn.addEventListener('click', goHome);

  var saved = readStore(PASSWORD_KEY);
  if (saved) {
    render();
    unlock(saved).then(function (c) { loaded(c, saved); }).catch(function (err) {
      if (err.status === 401) writeStore(PASSWORD_KEY, null);
      state.view = 'gate';
      state.error = err.status === 401 ? 'The password has changed. Enter the new one.' : err.message;
      render();
    });
  } else {
    state.view = 'gate';
    render();
  }
})();
