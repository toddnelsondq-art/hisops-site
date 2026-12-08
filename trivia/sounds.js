// DQ Hub Trivia sound effects, made in the browser (no sound files to load).
// TriviaSounds.win(): bell, clapping and cheering. TriviaSounds.lose(): buzzer.
// TriviaSounds.ding(): one short bell, used when sounds are turned on.
// Browsers only allow sound after a tap, so call these from a button press.
(function () {
  'use strict';

  var ctx = null;
  var out = null;
  var current = null;
  var noiseBuf = null;

  function rand(a, b) { return a + Math.random() * (b - a); }

  function audio() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      // iPhone: play even when the ring/silent switch is on silent.
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) { /* older iOS */ }
      ctx = new AC();
      var comp = ctx.createDynamicsCompressor();
      out = ctx.createGain();
      out.gain.value = 0.9;
      out.connect(comp);
      comp.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }

  // Each effect plays into its own bus so a new one can fade out the last one.
  function newBus() {
    if (current) {
      var old = current;
      old.gain.setTargetAtTime(0, ctx.currentTime, 0.04);
      setTimeout(function () { old.disconnect(); }, 600);
    }
    current = ctx.createGain();
    current.connect(out);
    return current;
  }

  function noise() {
    if (!noiseBuf) {
      var len = ctx.sampleRate * 2;
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    }
    return noiseBuf;
  }

  function bell(bus, t, freq, vol) {
    [[1, 1, 1.6], [2, 0.45, 1.0], [2.76, 0.3, 0.8], [4.07, 0.18, 0.5], [5.4, 0.1, 0.35]].forEach(function (p) {
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = freq * p[0];
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(vol * p[1], t + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, t + p[2]);
      o.connect(g);
      g.connect(bus);
      o.start(t);
      o.stop(t + p[2] + 0.05);
    });
  }

  function clap(bus, t, vol) {
    var s = ctx.createBufferSource();
    var f = ctx.createBiquadFilter();
    var g = ctx.createGain();
    s.buffer = noise();
    f.type = 'bandpass';
    f.frequency.value = rand(800, 2000);
    f.Q.value = rand(0.7, 1.5);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + rand(0.05, 0.1));
    s.connect(f);
    f.connect(g);
    g.connect(bus);
    s.start(t, rand(0, 1.8), 0.12);
  }

  function applause(bus, t, dur) {
    for (var c = 0; c < 16; c++) {
      var period = rand(0.18, 0.3);
      var x = t + rand(0, 0.3);
      var loud = rand(0.25, 0.55);
      while (x < t + dur) {
        var left = (t + dur - x) / dur;
        clap(bus, x, loud * Math.min(1, left * 2.2) * rand(0.6, 1));
        x += period * rand(0.85, 1.15);
      }
    }
  }

  // One cheering voice: a buzzy tone shaped by two "ah/ay" vowel filters.
  function voice(bus, t, dur, vol) {
    var o = ctx.createOscillator();
    var lfo = ctx.createOscillator();
    var depth = ctx.createGain();
    var g = ctx.createGain();
    var base = rand(230, 620);
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(base * 0.8, t);
    o.frequency.linearRampToValueAtTime(base * 1.15, t + rand(0.2, 0.45));
    o.frequency.linearRampToValueAtTime(base * rand(0.85, 1.05), t + dur);
    lfo.frequency.value = rand(5, 8);
    depth.gain.value = base * 0.035;
    lfo.connect(depth);
    depth.connect(o.frequency);
    [rand(600, 850), rand(1100, 1900)].forEach(function (fq, i) {
      var f = ctx.createBiquadFilter();
      f.type = 'bandpass';
      f.frequency.value = fq;
      f.Q.value = 6;
      var fg = ctx.createGain();
      fg.gain.value = i === 0 ? 1 : 0.6;
      o.connect(f);
      f.connect(fg);
      fg.connect(g);
    });
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.1);
    g.gain.setValueAtTime(vol, t + dur * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(bus);
    o.start(t); lfo.start(t);
    o.stop(t + dur + 0.05); lfo.stop(t + dur + 0.05);
  }

  function whistle(bus, t, vol) {
    var o = ctx.createOscillator();
    var g = ctx.createGain();
    var f = rand(1700, 2300);
    o.type = 'sine';
    o.frequency.setValueAtTime(f * 0.7, t);
    o.frequency.exponentialRampToValueAtTime(f * 1.2, t + 0.25);
    o.frequency.exponentialRampToValueAtTime(f, t + 0.6);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.05);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.65);
    o.connect(g);
    g.connect(bus);
    o.start(t);
    o.stop(t + 0.7);
  }

  function crowd(bus, t, dur) {
    var s = ctx.createBufferSource();
    var f = ctx.createBiquadFilter();
    var g = ctx.createGain();
    s.buffer = noise();
    s.loop = true;
    f.type = 'bandpass';
    f.frequency.value = 1100;
    f.Q.value = 0.6;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.12, t + 0.3);
    g.gain.setValueAtTime(0.12, t + dur * 0.55);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(bus);
    s.start(t);
    s.stop(t + dur + 0.05);
    for (var v = 0; v < 10; v++) voice(bus, t + rand(0, 0.35), rand(1.2, dur - 0.3), rand(0.05, 0.1));
    whistle(bus, t + rand(0.2, 0.5), 0.07);
    whistle(bus, t + rand(0.8, 1.3), 0.05);
  }

  function win() {
    if (!audio()) return;
    var bus = newBus();
    var t = ctx.currentTime + 0.03;
    bell(bus, t, 1318.5, 0.32);
    bell(bus, t + 0.16, 1760, 0.32);
    applause(bus, t + 0.25, 3.0);
    crowd(bus, t + 0.2, 2.8);
  }

  function lose() {
    if (!audio()) return;
    var bus = newBus();
    var t = ctx.currentTime + 0.03;
    var dur = 1.1;
    var f = ctx.createBiquadFilter();
    var g = ctx.createGain();
    f.type = 'lowpass';
    f.frequency.value = 2200;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.3, t + 0.02);
    g.gain.setValueAtTime(0.3, t + dur - 0.08);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    [[146, 'sawtooth'], [152, 'square'], [73, 'square']].forEach(function (p) {
      var o = ctx.createOscillator();
      o.type = p[1];
      o.frequency.value = p[0];
      o.connect(f);
      o.start(t);
      o.stop(t + dur + 0.05);
    });
    f.connect(g);
    g.connect(bus);
  }

  function ding() {
    if (!audio()) return;
    bell(newBus(), ctx.currentTime + 0.03, 1760, 0.3);
  }

  window.TriviaSounds = { win: win, lose: lose, ding: ding };
})();
