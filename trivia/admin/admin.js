// DQ Hub Trivia editor: add, change and delete questions and categories.
// Every save sends the whole question set to /.netlify/functions/trivia with
// the admin password; players see the change on their next question.
(function () {
  'use strict';

  var ADMIN_KEY = 'dqTrivia.adminPassword';
  var ENDPOINT = '/.netlify/functions/trivia';

  var main = document.getElementById('main');
  var backBtn = document.getElementById('back');
  var kicker = document.getElementById('kicker');
  var headline = document.getElementById('headline');
  var toast = document.getElementById('toast');

  var adminPassword = '';
  var data = null; // { categories, version }
  var view = { name: 'loading', cat: 0, q: -1, error: '', confirmDelete: false, busy: false };
  var toastTimer = null;

  function readStore(key) { try { return sessionStorage.getItem(key); } catch (e) { return null; } }
  function writeStore(key, value) {
    try { if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, value); } catch (e) { /* ignore */ }
  }

  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'text') node.textContent = v;
      else if (k === 'onclick') node.addEventListener('click', v);
      else if (k === 'className') node.className = v;
      else if (k === 'value') node.value = v;
      else if (k === 'checked') node.checked = !!v;
      else if (v === true) node.setAttribute(k, '');
      else if (v !== false && v != null) node.setAttribute(k, v);
    });
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }

  function call(payload) {
    payload.adminPassword = adminPassword;
    return fetch(ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) })
      .then(function (res) {
        return res.json().catch(function () { return {}; }).then(function (body) {
          if (res.ok) return body;
          var err = new Error(body && body.error ? body.error : 'Something went wrong. Try again.');
          err.status = res.status;
          throw err;
        });
      });
  }

  function showToast(text, bad) {
    toast.textContent = text;
    toast.className = 'toast' + (bad ? ' bad' : '');
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.hidden = true; }, bad ? 7000 : 3500);
  }

  function clone(v) { return JSON.parse(JSON.stringify(v)); }

  // Save a changed copy of the categories. On success the editor moves on.
  function save(categories, okText, then) {
    // Keep what was typed so a failed save can redraw the form without losing it.
    if (view.name === 'question' && view.captureDraft) view.captureDraft();
    view.busy = true;
    view.error = '';
    render();
    call({ action: 'admin-save', version: data.version, categories: categories }).then(function (next) {
      data = next;
      view.busy = false;
      view.draft = null;
      showToast(okText);
      then();
    }).catch(function (err) {
      view.busy = false;
      view.error = err.message;
      if (err.status === 401) { writeStore(ADMIN_KEY, null); view.name = 'gate'; }
      render();
    });
  }

  function setHeader(k, h, showBack) {
    kicker.textContent = k;
    headline.textContent = h;
    backBtn.hidden = !showBack;
  }

  function errorLine() {
    return view.error ? el('p', { className: 'error', role: 'alert', text: view.error }) : null;
  }

  // Show a problem above the form's save button without redrawing (and
  // clearing) what was typed.
  function formError(form, message) {
    var line = form.querySelector('.error');
    if (!line) {
      line = el('p', { className: 'error', role: 'alert' });
      form.insertBefore(line, form.querySelector('button[type=submit]'));
    }
    line.textContent = message;
    line.scrollIntoView({ block: 'center' });
  }

  function go(name, extra) {
    view.name = name;
    view.error = '';
    view.confirmDelete = false;
    view.draft = null;
    view.captureDraft = null;
    if (extra) Object.keys(extra).forEach(function (k) { view[k] = extra[k]; });
    render();
    window.scrollTo(0, 0);
  }

  // ---------- screens ----------

  function renderGate() {
    setHeader('DQ Hub Trivia', 'Editor', false);
    var input = el('input', { type: 'password', id: 'apw', autocomplete: 'current-password', enterkeyhint: 'go' });
    var btn = el('button', { type: 'submit', className: 'primary', text: 'Open editor' });
    var form = el('form', { className: 'gate' }, [
      el('p', { className: 'lead', text: 'Enter the admin password. This is not the password players use.' }),
      el('label', { for: 'apw', text: 'Admin password' }),
      input,
      errorLine(),
      btn
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var pw = input.value.trim();
      if (!pw) return;
      btn.disabled = true;
      btn.textContent = 'Checking…';
      adminPassword = pw;
      call({ action: 'admin-load' }).then(function (d) {
        data = d;
        writeStore(ADMIN_KEY, pw);
        go('list', { cat: 0 });
      }).catch(function (err) { view.error = err.message; render(); });
    });
    main.appendChild(form);
    input.focus();
  }

  function renderList() {
    var cats = data.categories;
    if (view.cat >= cats.length) view.cat = 0;
    var cat = cats[view.cat];
    setHeader('DQ Hub Trivia', 'Editor', false);
    var total = cats.reduce(function (s, c) { return s + c.qs.length; }, 0);
    main.appendChild(el('p', { className: 'lead', text: cats.length + ' categories, ' + total + ' questions. Changes go live as soon as you save.' }));
    var chips = el('div', { className: 'chips', role: 'group', 'aria-label': 'Category' }, cats.map(function (c, ci) {
      return el('button', { type: 'button', className: 'chip', 'aria-pressed': String(ci === view.cat), text: c.name + ' (' + c.qs.length + ')', onclick: function () { go('list', { cat: ci }); } });
    }));
    main.appendChild(chips);
    var picked = chips.children[view.cat];
    if (picked) chips.scrollLeft = picked.offsetLeft - chips.offsetLeft - 20;
    main.appendChild(el('div', { className: 'row' }, [
      el('button', { type: 'button', className: 'primary', text: '+ Add question to ' + cat.name, onclick: function () { go('question', { q: -1 }); } })
    ]));
    main.appendChild(el('div', { className: 'row' }, [
      el('button', { type: 'button', className: 'secondary', text: 'Edit category', onclick: function () { go('category', { editCat: view.cat }); } }),
      el('button', { type: 'button', className: 'secondary', text: '+ New category', onclick: function () { go('category', { editCat: -1 }); } })
    ]));
    main.appendChild(el('h2', { className: 'section-title', text: cat.name + ' questions' }));
    if (!cat.qs.length) main.appendChild(el('p', { className: 'empty', text: 'No questions yet. Players won’t see this category until it has one.' }));
    cat.qs.forEach(function (q, qi) {
      main.appendChild(el('button', { type: 'button', className: 'qitem', onclick: function () { go('question', { q: qi }); } }, [
        el('span', { className: 'qt', text: q.t }),
        el('span', { className: 'qa', text: '✓ ' + q.o[q.c] })
      ]));
    });
    main.appendChild(el('button', { type: 'button', className: 'small-link', text: 'Lock editor', onclick: function () {
      writeStore(ADMIN_KEY, null);
      adminPassword = '';
      data = null;
      go('gate');
    } }));
  }

  function field(id, label, input, help) {
    return el('div', { className: 'field' }, [
      el('label', { for: id, text: label }),
      help ? el('span', { className: 'help', text: help }) : null,
      input
    ]);
  }

  function renderQuestion() {
    var cats = data.categories;
    var isNew = view.q < 0;
    var q = isNew ? { t: '', a: '', n: '', h: '', o: ['', '', ''], c: -1 } : cats[view.cat].qs[view.q];
    setHeader(cats[view.cat].name, isNew ? 'New question' : 'Edit question', true);

    var t = el('textarea', { id: 'qt', value: q.t, maxlength: '600' });
    var choiceInputs = [];
    var radios = [];
    var choices = el('div', { className: 'field' }, [
      el('span', { className: 'label', text: 'Choices' }),
      el('span', { className: 'help', text: 'Tap “Correct” next to the right one. Players see the choices in this order, so vary where the right one goes.' })
    ]);
    q.o.forEach(function (opt, i) {
      var input = el('input', { type: 'text', id: 'qo' + i, value: opt, maxlength: '200', 'aria-label': 'Choice ' + (i + 1) });
      var radio = el('input', { type: 'radio', name: 'correct', id: 'qc' + i, checked: q.c === i });
      choiceInputs.push(input);
      radios.push(radio);
      choices.appendChild(el('div', { className: 'choice' }, [input, el('label', { className: 'correct', for: 'qc' + i }, [radio, document.createTextNode('Correct')])]));
    });
    var a = el('input', { type: 'text', id: 'qa', value: q.a === q.o[q.c] ? '' : q.a, maxlength: '600' });
    var n = el('input', { type: 'text', id: 'qn', value: q.n, maxlength: '600' });
    var h = el('input', { type: 'text', id: 'qh', value: q.h, maxlength: '600' });
    var catSelect = el('select', { id: 'qcat' }, cats.map(function (c, ci) {
      var o = el('option', { value: String(ci), text: c.name });
      if (ci === view.cat) o.selected = true;
      return o;
    }));

    var saveBtn = el('button', { type: 'submit', className: 'primary', text: view.busy ? 'Saving…' : 'Save question', disabled: view.busy });
    var form = el('form', { className: 'card' }, [
      field('qt', 'Question', t),
      choices,
      field('qa', 'Answer to show (optional)', a, 'Leave blank to show the correct choice. Use it for a fuller answer, like “Three: two Sharp American and one White Cheddar”.'),
      field('qn', 'Extra note (optional)', n, 'Shown under the answer.'),
      field('qh', 'Host note (optional)', h, 'Only shown in “Host checks answer” mode, e.g. “They need both parts for full credit.”'),
      field('qcat', 'Category', catSelect),
      errorLine(),
      saveBtn
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var correct = radios.findIndex(function (r) { return r.checked; });
      var next = {
        t: t.value.trim(),
        o: choiceInputs.map(function (i) { return i.value.trim(); }),
        c: correct,
        n: n.value.trim(),
        h: h.value.trim()
      };
      next.a = a.value.trim() || (correct >= 0 ? next.o[correct] : '');
      var problem = !next.t ? 'Type the question.'
        : next.o.some(function (x) { return !x; }) ? 'Fill in all three choices.'
        : correct < 0 ? 'Tap “Correct” next to the right choice.' : '';
      if (problem) { formError(form, problem); return; }
      var target = Number(catSelect.value);
      var copy = clone(cats);
      if (!isNew) copy[view.cat].qs.splice(view.q, 1);
      if (!isNew && target === view.cat) copy[target].qs.splice(view.q, 0, next);
      else copy[target].qs.push(next);
      save(copy, isNew ? 'Question added.' : 'Question saved.', function () { go('list', { cat: target }); });
    });
    // Keep what was typed if a save fails and the screen redraws.
    if (view.draft) {
      t.value = view.draft.t; a.value = view.draft.a; n.value = view.draft.n; h.value = view.draft.h;
      choiceInputs.forEach(function (i, k) { i.value = view.draft.o[k]; });
      radios.forEach(function (r, k) { r.checked = view.draft.c === k; });
      catSelect.value = view.draft.cat;
    }
    view.captureDraft = function () {
      view.draft = { t: t.value, a: a.value, n: n.value, h: h.value, o: choiceInputs.map(function (i) { return i.value; }), c: radios.findIndex(function (r) { return r.checked; }), cat: catSelect.value };
    };
    main.appendChild(form);

    if (!isNew) {
      if (!view.confirmDelete) {
        main.appendChild(el('button', { type: 'button', className: 'danger', text: 'Delete this question', onclick: function () { view.captureDraft(); view.confirmDelete = true; render(); } }));
      } else {
        main.appendChild(el('div', { className: 'confirm' }, [
          el('span', { text: 'Delete this question? Players will stop seeing it right away.' }),
          el('div', { className: 'row' }, [
            el('button', { type: 'button', className: 'danger solid', text: 'Yes, delete', onclick: function () {
              var copy = clone(cats);
              copy[view.cat].qs.splice(view.q, 1);
              save(copy, 'Question deleted.', function () { go('list'); });
            } }),
            el('button', { type: 'button', className: 'secondary', text: 'Cancel', onclick: function () { view.captureDraft(); view.confirmDelete = false; render(); } })
          ])
        ]));
      }
    }
  }

  function renderCategory() {
    var cats = data.categories;
    var isNew = view.editCat < 0;
    var c = isNew ? { name: '', letter: '', blurb: '', qs: [] } : cats[view.editCat];
    setHeader('DQ Hub Trivia', isNew ? 'New category' : 'Edit category', true);
    var name = el('input', { type: 'text', id: 'cn', value: c.name, maxlength: '40' });
    var letter = el('input', { type: 'text', id: 'cl', value: c.letter, maxlength: '2' });
    var blurb = el('input', { type: 'text', id: 'cb', value: c.blurb, maxlength: '120' });
    var form = el('form', { className: 'card' }, [
      field('cn', 'Category name', name),
      field('cl', 'Letter on the button', letter, 'One or two characters. Leave blank to use the first letter of the name.'),
      field('cb', 'Short description', blurb, 'Shown under the name on the home screen.'),
      errorLine(),
      el('button', { type: 'submit', className: 'primary', text: view.busy ? 'Saving…' : 'Save category', disabled: view.busy })
    ]);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var next = { name: name.value.trim(), letter: letter.value.trim().toUpperCase(), blurb: blurb.value.trim() };
      if (!next.name) { formError(form, 'Type a category name.'); return; }
      var copy = clone(cats);
      if (isNew) { next.qs = []; copy.push(next); }
      else { next.qs = copy[view.editCat].qs; copy[view.editCat] = next; }
      var target = isNew ? copy.length - 1 : view.editCat;
      save(copy, isNew ? 'Category added. Now add its questions.' : 'Category saved.', function () { go('list', { cat: target }); });
    });
    main.appendChild(form);
    if (!isNew) {
      if (c.qs.length) {
        main.appendChild(el('p', { className: 'empty', text: 'To delete this category, first delete or move its ' + c.qs.length + ' questions.' }));
      } else if (cats.length > 1) {
        main.appendChild(el('button', { type: 'button', className: 'danger', text: 'Delete this category', onclick: function () {
          var copy = clone(cats);
          copy.splice(view.editCat, 1);
          save(copy, 'Category deleted.', function () { go('list', { cat: 0 }); });
        } }));
      }
    }
  }

  function render() {
    main.textContent = '';
    if (view.name === 'loading') { setHeader('DQ Hub Trivia', 'Editor', false); main.appendChild(el('p', { className: 'lead', text: 'Loading…' })); }
    else if (view.name === 'gate') renderGate();
    else if (view.name === 'list') renderList();
    else if (view.name === 'question') renderQuestion();
    else if (view.name === 'category') renderCategory();
  }

  backBtn.addEventListener('click', function () { go('list'); });

  var saved = readStore(ADMIN_KEY);
  if (saved) {
    adminPassword = saved;
    render();
    call({ action: 'admin-load' }).then(function (d) { data = d; go('list', { cat: 0 }); }).catch(function (err) {
      writeStore(ADMIN_KEY, null);
      view.error = err.status === 401 ? 'The admin password has changed. Enter the new one.' : err.message;
      go('gate', { error: view.error });
    });
  } else {
    view.name = 'gate';
    render();
  }
})();
