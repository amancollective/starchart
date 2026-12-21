/* Starchart's app: your birth chart, a note and a journal question for each day, readings, other
   people's charts and your journal. On GitHub Pages (or with #demo) it runs a demo with a made-up
   person: the same code as the server, on a pretend disk in this browser tab. Nothing is sent anywhere. */
(function () {
  'use strict';
  var E = window.StarchartEngine;
  var C = E.chart;
  if (location.hash.indexOf('#demo') === 0) { try { sessionStorage.setItem('starchart-demo', '1'); } catch (e) { /* private mode */ } history.replaceState(null, '', location.pathname + '#/'); }
  var DEMO = location.hostname.endsWith('github.io') || location.protocol === 'file:' || (function () { try { return sessionStorage.getItem('starchart-demo') === '1'; } catch (e) { return false; } })();
  var S = null;
  var route = { view: 'today', arg: null };
  var ui = { date: null, today: null, busy: '', form: null, entry: '', editing: null, q: '' };
  var $ = function (id) { return document.getElementById(id); };
  var SVG = 'http://www.w3.org/2000/svg';

  /* ------------------------------------------------------------ small helpers */
  function el(tag, attrs, kids) {
    var n = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === undefined || v === null || v === false) return;
      if (k === 'text') n.textContent = v;
      else if (k === 'class') n.className = v;
      else if (k.slice(0, 2) === 'on') n.addEventListener(k.slice(2), v);
      else if (k === 'value') n.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected') n[k] = Boolean(v);
      else n.setAttribute(k, v === true ? '' : v);
    });
    (kids || []).forEach(function (c) { if (c !== null && c !== undefined && c !== false) n.appendChild(typeof c === 'string' || typeof c === 'number' ? document.createTextNode(String(c)) : c); });
    return n;
  }
  function svg(tag, attrs, kids) {
    var n = document.createElementNS(SVG, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (k === 'text') n.textContent = attrs[k]; else n.setAttribute(k, attrs[k]); });
    (kids || []).forEach(function (c) { if (c) n.appendChild(c); });
    return n;
  }
  function toast(text) {
    var t = $('toast');
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(function () { t.hidden = true; }, 4600);
  }
  var pad = function (n) { return String(n).padStart(2, '0'); };
  function localDay(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function today() { return localDay(new Date()); }
  function shift(day, n) { var d = new Date(day + 'T12:00:00'); d.setDate(d.getDate() + n); return localDay(d); }
  function dateText(d, long) { return new Date(d + 'T12:00:00').toLocaleDateString(undefined, { weekday: long ? 'long' : undefined, day: 'numeric', month: long ? 'long' : 'short', year: long && d.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric' }); }
  function head(title, acts) { return el('div', { class: 'head' }, [el('h1', { text: title }), el('div', { class: 'acts' }, acts || [])]); }
  function field(label, input, hint) { return el('label', {}, [label, hint ? el('span', { class: 'hint', text: hint }) : null, input]); }
  var me = function () { return S.people.filter(function (p) { return p.me; })[0] || null; };
  var person = function (id) { return S.people.filter(function (p) { return p.id === id; })[0] || null; };
  var reading = function (kind, ids) { var key = ids.slice().sort().join(':'); return S.readings.filter(function (r) { return r.kind === kind && r.key === key; })[0] || null; };
  var TONE = { conjunction: 'strong', sextile: 'easy', trine: 'easy', square: 'hard', opposition: 'hard' };
  function download(name, text, type) {
    var a = el('a', { href: URL.createObjectURL(new Blob([text], { type: type })), download: name });
    document.body.appendChild(a); a.click(); a.remove();
  }

  /* ------------------------------------------------------------ talking to the server, or the demo */
  async function api(method, path, body) {
    if (DEMO) return demo(method, path, body);
    var res = await fetch(path, { method: method, credentials: 'same-origin', headers: Object.assign({ 'X-Starchart': '1' }, body !== undefined ? { 'Content-Type': 'application/json' } : {}), body: body === undefined ? undefined : JSON.stringify(body) });
    var data = {};
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (res.status === 401) { showLogin(data.passwordSet); throw new Error(data.error || 'Please sign in.'); }
    if (!res.ok) throw new Error(data.error || 'Something went wrong. Try again.');
    if (data.people) S = data;
    return data;
  }
  async function act(method, path, body, done) {
    try { var r = await api(method, path, body); if (done) toast(done); render(); return r; } catch (e) { toast(e.message); render(); return null; }
  }
  async function busy(what, fn) {
    ui.busy = what; render();
    try { return await fn(); } finally { ui.busy = ''; render(); }
  }

  /* ------------------------------------------------------------ the demo */
  var D = null;
  var DEMO_PLACES = [
    { name: 'Lisbon, Lisbon, Portugal', lat: 38.7167, lon: -9.1333, tz: 'Europe/Lisbon' },
    { name: 'London, England, United Kingdom', lat: 51.5085, lon: -0.1257, tz: 'Europe/London' },
    { name: 'Mumbai, Maharashtra, India', lat: 19.0728, lon: 72.8826, tz: 'Asia/Kolkata' },
    { name: 'New York, New York, United States', lat: 40.7143, lon: -74.006, tz: 'America/New_York' },
    { name: 'Lagos, Lagos, Nigeria', lat: 6.4541, lon: 3.3947, tz: 'Africa/Lagos' },
    { name: 'Sydney, New South Wales, Australia', lat: -33.8679, lon: 151.2073, tz: 'Australia/Sydney' },
    { name: 'Mexico City, Mexico City, Mexico', lat: 19.4285, lon: -99.1277, tz: 'America/Mexico_City' },
    { name: 'Tokyo, Tokyo, Japan', lat: 35.6895, lon: 139.6917, tz: 'Asia/Tokyo' },
  ];
  var NOAI = 'In the demo, nothing is sent to an AI, so new readings can\'t be written. With your own key, they take a few seconds.';
  function demoState() { return JSON.parse(JSON.stringify(Object.assign(E.appState(D, { passwordSet: true, demo: true }), { placesOn: true }))); }
  async function demo(method, path, body) {
    var parts = path.split('?');
    var route = parts[0];
    var q = new URLSearchParams(parts[1] || '');
    var data = {};
    if (route === '/api/places') { var t = (q.get('q') || '').toLowerCase(); return { places: DEMO_PLACES.filter(function (p) { return t.length > 1 && p.name.toLowerCase().indexOf(t) >= 0; }) }; }
    if (route === '/api/today/write') {
      var have = D.notes.filter(function (n) { return n.personId === D.me().id && n.date === body.date; })[0];
      if (have && !body.again) return Object.assign(S, { note: D.noteFor(body.date) });
      throw new Error(NOAI);
    }
    if (/\/reading$/.test(route) || /^\/api\/match\//.test(route)) throw new Error(NOAI);
    if (route !== '/api/state') { var r = E.handle(D, method, route, body, q); if (!r) throw new Error('Not found.'); data = r.data; }
    S = Object.assign(demoState(), data);
    return S;
  }
  function demoSeed() {
    D = new E.Store('demo');
    var m = D.addPerson({ me: true, name: 'Maya', date: '1994-03-14', time: '06:40', place: DEMO_PLACES[0] });
    var sam = D.addPerson({ name: 'Sam', date: '1992-08-02', time: '', place: DEMO_PLACES[1], consent: true });
    D.addPerson({ name: 'Priya', date: '1996-11-23', time: '21:15', place: DEMO_PLACES[2], consent: true });
    var t = today();
    D.saveNote(m.id, t, { headline: 'Room to slow down and notice', note: 'With the Moon where it is today, comfort and small routines may feel more important than usual. It could be a good day to notice what helps you feel settled, without needing to fix anything.', prompt: 'What is one small thing that helped you feel at home in your own day?' });
    D.saveReading('overview', [m.id], { summary: 'A chart with a dreamy, feeling-led centre and a quick, independent mind. You may notice a pull between wanting to go deep and wanting to start something new.', sections: [
      { title: 'How you see the world', text: 'With the Sun in Pisces, you may take in a lot through feeling and imagination. Other people\'s moods can reach you easily, which can be a gift and sometimes a lot to carry.' },
      { title: 'What you need to feel safe', text: 'The Moon in Aries suggests you feel most like yourself when you can act, start fresh and say what you feel. Waiting too long may feel harder than doing.' },
      { title: 'How you come across', text: 'Aquarius rising can come across as calm, friendly and a little reserved at first. People may see your independence before they see your softness.' },
      { title: 'How you think and talk', text: 'Mercury in Aquarius, close to your rising sign, points to a mind that likes its own angle on things and enjoys ideas that are a little unusual.' },
    ] });
    D.saveReading('match', [m.id, sam.id], { summary: 'Two charts with plenty to talk about: one led by feeling and fresh starts, one by warmth and steadiness. Sam\'s birth time isn\'t known, so this leaves out rising signs.', easy: ['Your Venus and Sam\'s Sun are in harmony, which can make warmth and appreciation flow easily.', 'You both enjoy ideas and can talk for a long time.'], work: ['You may like to act quickly while Sam likes to settle in first, so pace may be worth talking about.', 'Your Mercury is opposite Sam\'s Venus: you may say things plainly where Sam hopes for gentleness.'] });
    D.addEntry({ date: shift(t, -1), prompt: 'What feeling has been asking for your attention lately?', text: 'Restless, but in a good way. I think I want to start drawing again. Ordered a small sketchbook.' });
    D.addEntry({ date: shift(t, -3), prompt: 'Who made you feel cared for recently?', text: 'Sam made soup when I had a long day and didn\'t make a thing of it. I want to remember that.' });
    D.addEntry({ date: shift(t, -6), prompt: 'What small, steady thing would make tomorrow easier?', text: 'Laying out my clothes and packing lunch the night before. Boring, but it works.' });
  }

  /* ------------------------------------------------------------ the wheel */
  function wheel(chart) {
    var asc = chart.asc ? chart.asc.lon : 0;
    var at = function (lon, r) { var a = (180 + (lon - asc)) * Math.PI / 180; return [r * Math.cos(a), -r * Math.sin(a)]; };
    var kids = [svg('title', { text: 'Birth chart wheel' })];
    var R1 = 190, R2 = 156, R3 = 140, R4 = 96;
    for (var i = 0; i < 12; i++) {
      var a0 = i * 30, a1 = a0 + 30;
      var p0 = at(a0, R1), p1 = at(a1, R1), q0 = at(a0, R2), q1 = at(a1, R2);
      kids.push(svg('path', { class: 'band' + (i % 2 ? ' alt' : ''), d: 'M' + p0 + ' A' + R1 + ' ' + R1 + ' 0 0 0 ' + p1 + ' L' + q1 + ' A' + R2 + ' ' + R2 + ' 0 0 1 ' + q0 + 'Z' }));
      var s = at(a0, R1), e = at(a0, R4);
      kids.push(svg('line', { class: 'spoke', x1: s[0], y1: s[1], x2: e[0], y2: e[1] }));
      var c = at(a0 + 15, (R1 + R2) / 2);
      kids.push(svg('text', { class: 'sign', x: c[0], y: c[1], text: C.SIGNS[i].short }));
      if (chart.asc) {
        var h = ((i - Math.floor(asc / 30) + 12) % 12) + 1, hp = at(a0 + 15, R2 - 9);
        kids.push(svg('text', { class: 'house', x: hp[0], y: hp[1], text: String(h) }));
      }
    }
    [R1, R2, R4].forEach(function (r) { kids.push(svg('circle', { class: 'ring', r: r, cx: 0, cy: 0 })); });
    var pos = {};
    chart.placements.forEach(function (p) { pos[p.key] = p.lon; });
    if (chart.asc) pos.asc = chart.asc.lon;
    chart.aspects.forEach(function (x) {
      if (!(x.a in pos) || !(x.b in pos) || x.type === 'conjunction') return;
      var s1 = at(pos[x.a], R4), s2 = at(pos[x.b], R4);
      kids.push(svg('line', { class: 'asp ' + TONE[x.type], x1: s1[0], y1: s1[1], x2: s2[0], y2: s2[1] }, [svg('title', { text: C.pointName(x.a) + ' ' + C.aspectName(x.type) + ' ' + C.pointName(x.b) })]));
    });
    // Spread planets that sit close together so their labels don't overlap.
    var list = chart.placements.map(function (p) { return { p: p, show: p.lon }; }).sort(function (a, b) { return a.show - b.show; });
    for (var pass = 0; pass < 6; pass++) for (var j = 0; j < list.length; j++) {
      var n = list[(j + 1) % list.length], gap = ((n.show - list[j].show) % 360 + 360) % 360;
      if (gap > 300) gap -= 360; // pushed past its neighbour
      if (list.length > 1 && gap < 10) { list[j].show -= (10 - gap) / 2; n.show += (10 - gap) / 2; }
    }
    list.forEach(function (o) {
      var t1 = at(o.p.lon, R4), t2 = at(o.p.lon, R4 + 7), lp = at(o.show, (R3 + R4) / 2 + 4);
      kids.push(svg('line', { class: 'tick', x1: t1[0], y1: t1[1], x2: t2[0], y2: t2[1] }));
      kids.push(svg('g', { class: 'planet ' + o.p.key }, [svg('title', { text: o.p.name + ' in ' + o.p.signName + ' ' + o.p.degree + '°' }), svg('circle', { cx: lp[0], cy: lp[1], r: 11 }), svg('text', { x: lp[0], y: lp[1], text: o.p.name.slice(0, 2) })]));
    });
    if (chart.asc) {
      var a1p = at(asc, R1 + 6), a2p = at(asc, R4);
      kids.push(svg('line', { class: 'asc', x1: a1p[0], y1: a1p[1], x2: a2p[0], y2: a2p[1] }));
      // The rising sign always sits on the left, so its label goes just inside the inner circle.
      kids.push(svg('text', { class: 'asc-label', x: -R4 + 6, y: -6, text: 'RISING' }));
    }
    return svg('svg', { class: 'wheel', viewBox: '-206 -206 412 412', role: 'img', 'aria-label': 'Birth chart wheel. The list beside it says the same in words.' }, kids);
  }

  /* ------------------------------------------------------------ views */
  function careLine() { return el('p', { class: 'hint', text: S.setup.care }); }

  function viewToday() {
    var p = me();
    if (!p) return viewWelcome();
    var date = ui.date || today();
    var note = ui.today && ui.today.date === date ? ui.today : null;
    if (!note) { loadDay(date); return [head(dateText(date, true)), el('p', { class: 'mute', text: 'Working out the sky…' })]; }
    var touches = (note.touches || []).map(function (x) { return el('li', {}, [el('span', { class: 'dot tone-' + TONE[x.type] }), el('span', { text: 'Today\'s ' + C.pointName(x.a) + ' is ' + C.aspectName(x.type) + ' your ' + C.pointName(x.b) + '.' })]); });
    var text = el('textarea', { rows: '5', value: ui.entry, placeholder: 'Write as much or as little as you like.', 'aria-label': 'Journal entry', oninput: function (ev) { ui.entry = ev.target.value; } });
    var canWrite = S.settings.ai.hasKey;
    return [
      head(dateText(date, true), [
        el('div', { class: 'day' }, [
          el('button', { class: 'btn small', type: 'button', text: '← Day before', onclick: function () { ui.date = shift(date, -1); ui.entry = ''; render(); } }),
          date !== today() ? el('button', { class: 'btn small', type: 'button', text: 'Today', onclick: function () { ui.date = null; ui.entry = ''; render(); } }) : null,
          el('button', { class: 'btn small', type: 'button', text: 'Day after →', onclick: function () { ui.date = shift(date, 1); ui.entry = ''; render(); } }),
        ]),
      ]),
      el('section', { class: 'card note' }, [
        el('p', { class: 'eyebrow' }, [note.by === 'ai' ? el('span', { class: 'badge ai', text: 'Written for you' }) : el('span', { class: 'badge', text: 'Moon in ' + note.moonSign })]),
        el('h2', { text: note.headline }),
        el('p', { class: 'text', text: note.note }),
        el('div', { class: 'acts' }, [
          note.by !== 'ai' ? el('button', { class: 'btn' + (canWrite ? ' primary' : ''), type: 'button', disabled: Boolean(ui.busy), onclick: function () { if (!canWrite && !DEMO) { location.hash = '#/settings'; return; } writeDay(date, false); } }, [ui.busy === 'day' ? el('span', { class: 'spin' }) : null, canWrite || DEMO ? 'Write a fuller note' : 'Add an AI key for fuller notes']) : el('button', { class: 'btn small', type: 'button', disabled: Boolean(ui.busy), text: ui.busy === 'day' ? 'Writing…' : 'Write it again', onclick: function () { writeDay(date, true); } }),
        ]),
        el('div', { class: 'prompt' }, [
          el('p', { class: 'eyebrow', text: 'A question for your journal' }),
          el('q', { text: note.prompt }),
          text,
          el('div', { class: 'acts' }, [el('button', { class: 'btn primary', type: 'button', text: 'Save to journal', onclick: async function () {
            var r = await act('POST', '/api/journal', { date: date, prompt: note.prompt, text: ui.entry }, 'Saved to your journal.');
            if (r) { ui.entry = ''; render(); }
          } })]),
        ]),
      ]),
      touches.length ? el('section', { class: 'card' }, [el('h3', { text: 'How the day\'s sky meets your chart' }), el('ul', { class: 'touches' }, touches), el('p', { class: 'hint', text: 'Green dots tend to feel easy, red ones ask for patience, gold ones turn things up. They describe moods to notice, not things that will happen.' })]) : null,
      careLine(),
    ];
  }
  async function loadDay(date) {
    if (loadDay.pending === date) return;
    loadDay.pending = date;
    try { var r = await api('GET', '/api/today?date=' + date); ui.today = r.note; } catch (e) { toast(e.message); } finally { loadDay.pending = null; }
    render();
  }
  function writeDay(date, again) {
    busy('day', async function () {
      try { var r = await api('POST', '/api/today/write', { date: date, again: again }); ui.today = r.note; } catch (e) { toast(e.message); }
    });
  }

  function viewWelcome() {
    return [
      head('Welcome to Starchart'),
      el('section', { class: 'card' }, [el('p', { text: 'Add your date, time and place of birth. Starchart works out your birth chart from them, explains it in plain words, and gives you a short note and a journal question each day.' }), careLine()]),
      personForm(null, true),
    ];
  }

  /** The form for adding or changing someone's birth details. */
  function personForm(p, isMe) {
    var f = ui.form && ui.form.for === (p ? p.id : isMe ? 'me' : 'new') ? ui.form : (ui.form = { for: p ? p.id : isMe ? 'me' : 'new', name: p ? p.name : '', date: p ? p.date : '', time: p ? p.time : '', noTime: p ? !p.time : false, place: p ? p.place : null, q: '', results: null, manual: !S.placesOn, lat: p ? String(p.place.lat) : '', lon: p ? String(p.place.lon) : '', tz: p ? p.place.tz : (Intl.DateTimeFormat().resolvedOptions().timeZone || ''), consent: p ? p.consent : false });
    var zones = (Intl.supportedValuesOf ? Intl.supportedValuesOf('timeZone') : []);
    var search = el('input', { value: f.q, placeholder: 'Town or city', 'aria-label': 'Place of birth', onkeydown: function (ev) { if (ev.key === 'Enter') { ev.preventDefault(); find(); } }, oninput: function (ev) { f.q = ev.target.value; } });
    async function find() {
      try { var r = await api('GET', '/api/places?q=' + encodeURIComponent(f.q)); f.results = r.places; if (r.off) { f.manual = true; } if (!r.places.length && !r.off) toast('No places found. Try a nearby city, or enter the coordinates.'); } catch (e) { toast(e.message); }
      render();
    }
    var placeBlock = f.manual
      ? el('div', { class: 'three' }, [
        field('Latitude', el('input', { value: f.lat, inputmode: 'decimal', placeholder: '38.72', oninput: function (ev) { f.lat = ev.target.value; } }), 'North is +, south is −'),
        field('Longitude', el('input', { value: f.lon, inputmode: 'decimal', placeholder: '-9.14', oninput: function (ev) { f.lon = ev.target.value; } }), 'East is +, west is −'),
        field('Time zone', zones.length ? el('select', { onchange: function (ev) { f.tz = ev.target.value; } }, zones.map(function (z) { return el('option', { value: z, selected: z === f.tz, text: z.replace(/_/g, ' ') }); })) : el('input', { value: f.tz, placeholder: 'Europe/Lisbon', oninput: function (ev) { f.tz = ev.target.value; } }), 'Where they were born'),
      ])
      : el('div', {}, [
        el('div', { class: 'row' }, [search, el('button', { class: 'btn', type: 'button', text: 'Find', onclick: find })]),
        f.place ? el('p', { class: 'chosen', text: 'Chosen: ' + f.place.name + ' (' + f.place.tz.replace(/_/g, ' ') + ')' }) : null,
        f.results && f.results.length ? el('ul', { class: 'results' }, f.results.map(function (r) { return el('li', {}, [el('button', { type: 'button', 'aria-pressed': f.place && f.place.lat === r.lat && f.place.lon === r.lon ? 'true' : 'false', text: r.name, onclick: function () { f.place = r; f.lat = String(r.lat); f.lon = String(r.lon); f.tz = r.tz; f.results = null; render(); } })]); })) : null,
      ]);
    var timeInput = el('input', { type: 'time', value: f.time, disabled: f.noTime, oninput: function (ev) { f.time = ev.target.value; } });
    return el('section', { class: 'card form' }, [
      el('h2', { text: p ? 'Birth details' : isMe ? 'Your birth details' : 'Add someone' }),
      el('div', { class: 'two' }, [
        field('Name', el('input', { value: f.name, maxlength: '60', placeholder: isMe ? 'Your first name' : 'Their name', oninput: function (ev) { f.name = ev.target.value; } })),
        field('Date of birth', el('input', { type: 'date', value: f.date, min: '1800-01-01', max: today(), onchange: function (ev) { f.date = ev.target.value; } })),
      ]),
      el('div', { class: 'two' }, [
        field('Time of birth', timeInput, 'From a birth certificate if you can. It sets the rising sign.'),
        el('label', { class: 'check' }, [el('input', { type: 'checkbox', checked: f.noTime, onchange: function (ev) { f.noTime = ev.target.checked; if (f.noTime) f.time = ''; render(); } }), el('span', {}, ['I don\'t know the time', el('span', { class: 'hint', text: ' Starchart then leaves out the rising sign and houses, and says if the Moon\'s sign is uncertain.' })])]),
      ]),
      el('label', {}, ['Place of birth', placeBlock]),
      S.placesOn ? el('button', { class: 'link', type: 'button', text: f.manual ? 'Search for the place instead' : 'Enter coordinates instead', onclick: function () { f.manual = !f.manual; render(); } }) : el('p', { class: 'hint', text: 'Place lookup is turned off on this server, so enter the coordinates.' }),
      !isMe && !(p && p.me) ? el('label', { class: 'check' }, [el('input', { type: 'checkbox', checked: f.consent, onchange: function (ev) { f.consent = ev.target.checked; } }), el('span', { text: 'This person chose to share their birth details with me.' })]) : null,
      el('div', { class: 'acts' }, [
        el('button', { class: 'btn primary', type: 'button', text: p ? 'Save' : isMe ? 'Work out my chart' : 'Add', onclick: async function () {
          var place = f.manual ? { name: '', lat: Number(f.lat), lon: Number(f.lon), tz: f.tz } : f.place;
          if (!f.manual && !place) { toast('Find the place of birth and choose it from the list.'); return; }
          if (!f.noTime && !f.time) { toast('Add the time of birth, or tick "I don\'t know the time".'); return; }
          var b = { name: f.name, date: f.date, time: f.noTime ? '' : f.time, place: place };
          if (!p) { b.me = Boolean(isMe); b.consent = Boolean(isMe) || f.consent; }
          var r = await act(p ? 'PUT' : 'POST', p ? '/api/people/' + p.id : '/api/people', b, p ? 'Saved.' : null);
          if (r) { ui.form = null; ui.editing = null; ui.today = null; location.hash = isMe ? '#/chart' : p ? '#/p/' + p.id : '#/p/' + r.id; render(); }
        } }),
        p || !isMe ? el('button', { class: 'btn', type: 'button', text: 'Cancel', onclick: function () { ui.form = null; ui.editing = null; location.hash = p ? (p.me ? '#/chart' : '#/p/' + p.id) : '#/people'; render(); } }) : null,
      ]),
    ]);
  }

  function viewChart(p) {
    if (!p) return viewWelcome();
    if (ui.editing === p.id) return [head(p.me ? 'Your details' : p.name), personForm(p, p.me)];
    var c = p.chart, my = me();
    var sun = c.placements[0], moon = c.placements[1];
    var three = [['Sun', sun.signName, 'how you tend to see the world'], ['Moon', moon.signName + (moon.uncertain ? '?' : ''), 'what you need'], ['Rising', c.asc ? c.asc.signName : 'Unknown', c.asc ? 'how you come across' : 'needs a birth time']];
    var total = 7, els = ['fire', 'earth', 'air', 'water'];
    var ov = reading('overview', [p.id]);
    var match = !p.me && my ? reading('match', [my.id, p.id]) : null;
    return [
      head(p.me ? 'Your chart' : p.name + '\'s chart', [
        el('button', { class: 'btn small', type: 'button', text: 'Edit details', onclick: function () { ui.editing = p.id; ui.form = null; render(); } }),
        !p.me ? el('button', { class: 'btn small danger', type: 'button', text: 'Remove', onclick: function () { if (confirm('Remove ' + p.name + ' and what Starchart wrote about them?')) act('DELETE', '/api/people/' + p.id, undefined, 'Removed.').then(function (r) { if (r) location.hash = '#/people'; }); } }) : null,
      ]),
      el('p', { class: 'mute', text: 'Born ' + dateText(p.date) + (p.time ? ' at ' + p.time : ', time unknown') + ' in ' + p.place.name + '.' }),
      el('div', { class: 'big3' }, three.map(function (t) { return el('div', {}, [el('span', { class: 'eyebrow', text: t[0] }), el('b', { text: t[1] }), el('span', { class: 'hint', text: t[2] })]); })),
      el('div', { class: 'chart-grid' }, [
        el('section', { class: 'card' }, [wheel(c),
          el('div', { class: 'elements', 'aria-hidden': 'true' }, els.map(function (k) { var s = el('span', { class: 'el-' + k }); s.style.width = (c.elements[k] / total * 100) + '%'; return s; })),
          el('div', { class: 'legend' }, els.map(function (k) { return el('span', {}, [el('i', { class: 'el-' + k }), k[0].toUpperCase() + k.slice(1) + ' ' + c.elements[k]]); })),
          el('p', { class: 'hint', text: 'The balance of the elements counts the Sun, Moon and the five nearest planets.' }),
        ]),
        el('section', { class: 'card' }, [
          el('h2', { text: 'In plain words' }),
          el('ul', { class: 'places' }, c.placements.map(function (pl) {
            return el('li', {}, [el('div', { class: 'where' }, [pl.name, el('span', { text: pl.degree + '° ' + pl.signName })]), el('div', {}, [
              el('p', { text: C.meaning(pl) }),
              pl.house ? el('p', { class: 'hint', text: C.houseMeaning(pl.house) }) : null,
              pl.uncertain ? el('p', { class: 'uncertain', text: 'The Moon changed sign that day, so without a birth time it may be in the next sign.' }) : null,
            ])]);
          }).concat(c.asc ? [el('li', {}, [el('div', { class: 'where' }, ['Rising', el('span', { text: c.asc.degree + '° ' + c.asc.signName })]), el('p', { text: C.meaning({ key: 'asc', sign: c.asc.sign }) })])] : [])),
        ]),
      ]),
      c.aspects.length ? el('section', { class: 'card' }, [el('h2', { text: 'How the planets talk to each other' }), el('ul', { class: 'touches' }, c.aspects.slice(0, 10).map(function (x) { return el('li', {}, [el('span', { class: 'dot tone-' + TONE[x.type] }), el('span', { text: C.pointName(x.a) + ' ' + C.aspectName(x.type) + ' ' + C.pointName(x.b) }), el('span', { class: 'hint num', text: x.orb + '°' })]); }))]) : null,
      el('section', { class: 'card reading' }, ov ? [
        el('div', { class: 'head' }, [el('h2', { text: 'A reading' }), el('button', { class: 'btn small', type: 'button', disabled: Boolean(ui.busy), text: ui.busy === 'overview' ? 'Writing…' : 'Write it again', onclick: function () { overview(p); } })]),
        el('p', { text: ov.summary }),
      ].concat(ov.sections.reduce(function (a, s) { return a.concat([el('h3', { text: s.title }), el('p', { text: s.text })]); }, [])) : [
        el('h2', { text: 'A reading' }),
        el('p', { class: 'mute', text: 'With your own AI key, Starchart can write a longer reading of this chart in plain words.' }),
        el('button', { class: 'btn primary', type: 'button', disabled: Boolean(ui.busy), onclick: function () { overview(p); } }, [ui.busy === 'overview' ? el('span', { class: 'spin' }) : null, 'Write a reading']),
      ]),
      !p.me && my ? el('section', { class: 'card reading' }, match ? [
        el('div', { class: 'head' }, [el('h2', { text: 'How you and ' + p.name + ' meet' }), el('button', { class: 'btn small', type: 'button', disabled: Boolean(ui.busy), text: ui.busy === 'match' ? 'Writing…' : 'Write it again', onclick: function () { compat(p); } })]),
        el('p', { text: match.summary }),
        el('div', { class: 'lists' }, [el('div', {}, [el('h3', { text: 'What may come easily' }), el('ul', {}, match.easy.map(function (t) { return el('li', { text: t }); }))]), el('div', {}, [el('h3', { text: 'What may be worth talking about' }), el('ul', {}, match.work.map(function (t) { return el('li', { text: t }); }))])]),
        el('p', { class: 'hint', text: 'This is a way into a conversation, not a score. Starchart never rates a relationship.' }),
      ] : [
        el('h2', { text: 'How you and ' + p.name + ' meet' }),
        el('p', { class: 'mute', text: 'Starchart can compare your two charts and suggest what may come easily and what may be worth talking about.' }),
        el('button', { class: 'btn primary', type: 'button', disabled: Boolean(ui.busy), onclick: function () { compat(p); } }, [ui.busy === 'match' ? el('span', { class: 'spin' }) : null, 'Compare our charts']),
      ]) : null,
      careLine(),
    ];
  }
  function overview(p) { busy('overview', function () { return act('POST', '/api/people/' + p.id + '/reading', undefined, 'Your reading is ready.'); }); }
  function compat(p) { busy('match', function () { return act('POST', '/api/match/' + p.id, undefined, 'Done.'); }); }

  function viewPeople() {
    var my = me();
    if (!my) return viewWelcome();
    var others = S.people.filter(function (p) { return !p.me; });
    return [
      head('People', [el('a', { class: 'btn primary small', href: '#/people/new', text: 'Add someone' })]),
      el('p', { class: 'mute', text: 'Add friends, family or a partner who chose to share their birth details with you, to see their chart and how your charts meet.' }),
      el('div', { class: 'plist' }, [my].concat(others).map(function (p) {
        var c = p.chart;
        return el('a', { class: 'prow', href: p.me ? '#/chart' : '#/p/' + p.id }, [el('div', {}, [el('b', { text: p.name + (p.me ? ' (you)' : '') }), el('span', { class: 'hint', text: 'Sun in ' + c.placements[0].signName + ', Moon in ' + c.placements[1].signName + (c.asc ? ', ' + c.asc.signName + ' rising' : '') })]), el('span', { class: 'hint', text: dateText(p.date) })]);
      })),
    ];
  }

  function viewJournal() {
    var q = ui.q.trim().toLowerCase();
    var list = S.journal.filter(function (e) { return !q || (e.text + ' ' + e.prompt).toLowerCase().indexOf(q) >= 0; });
    var search = el('input', { type: 'search', value: ui.q, placeholder: 'Search your journal', 'aria-label': 'Search your journal', oninput: function (ev) { ui.q = ev.target.value; render(); var s = document.querySelector('input[type=search]'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); } } });
    return [
      head('Journal', [el('a', { class: 'btn small', href: '#/', text: 'Today\'s question' })]),
      S.journal.length ? search : null,
      !S.journal.length ? el('section', { class: 'card empty' }, [el('p', { text: 'Your journal is empty. Each day has a question on the Today page. Answer it there and it\'s kept here.' })]) : null,
      el('div', { class: 'entries' }, list.map(function (e) {
        if (ui.editing === e.id) {
          var t = el('textarea', { rows: '6', value: e.text, 'aria-label': 'Entry' });
          return el('section', { class: 'card entry' }, [el('p', { class: 'when', text: dateText(e.date, true) }), t, el('div', { class: 'acts' }, [el('button', { class: 'btn primary small', type: 'button', text: 'Save', onclick: function () { ui.editing = null; act('PUT', '/api/journal/' + e.id, { text: t.value }, 'Saved.'); } }), el('button', { class: 'btn small', type: 'button', text: 'Cancel', onclick: function () { ui.editing = null; render(); } })])]);
        }
        return el('section', { class: 'card entry' }, [
          el('p', { class: 'when', text: dateText(e.date, true) }),
          e.prompt ? el('p', { class: 'q', text: e.prompt }) : null,
          el('p', { class: 'body', text: e.text }),
          el('div', { class: 'acts' }, [el('button', { class: 'link', type: 'button', text: 'Edit', onclick: function () { ui.editing = e.id; render(); } }), el('button', { class: 'link', type: 'button', text: 'Delete', onclick: function () { if (confirm('Delete this entry?')) act('DELETE', '/api/journal/' + e.id, undefined, 'Deleted.'); } })]),
        ]);
      })),
      q && !list.length ? el('p', { class: 'mute', text: 'Nothing matches that.' }) : null,
    ];
  }

  function viewSettings() {
    var s = S.settings;
    var provider = el('select', { disabled: s.ai.keyFromServer }, [el('option', { value: 'anthropic', selected: s.ai.provider === 'anthropic', text: 'Claude (Anthropic)' }), el('option', { value: 'openai', selected: s.ai.provider === 'openai', text: 'OpenAI' })]);
    var key = el('input', { type: 'password', autocomplete: 'off', placeholder: s.ai.hasKey ? 'A key is saved. Type a new one to replace it.' : 'Paste your API key', disabled: s.ai.keyFromServer });
    var model = el('input', { value: s.ai.model, maxlength: '80', placeholder: 'Leave it empty for the default' });
    var file = el('input', { type: 'file', accept: '.json,application/json', class: 'visually-hidden', id: 'restore', onchange: async function (ev) {
      var f = ev.target.files[0];
      if (!f) return;
      if (!confirm('Replace everything here with this backup?')) return;
      try { await act('POST', '/api/restore', JSON.parse(await f.text()), 'Restored.'); } catch (e) { toast('That file isn\'t a Starchart backup.'); }
    } });
    return [
      head('Settings'),
      el('section', { class: 'card form' }, [el('h2', { text: 'Written readings' }),
        el('p', { class: 'mute', text: 'Starchart works out charts and a short daily note on its own. With your own Claude or OpenAI key it can also write fuller daily notes, chart readings and comparisons.' }),
        s.ai.keyFromServer ? el('p', { class: 'mute', text: 'This key is set on the server, so it can\'t be changed here.' }) : null,
        field('Service', provider), field('Key', key, 'Kept on your server. It never comes back to this page.'), field('Model', model, 'Optional.'),
        el('p', { class: 'hint', text: 'When you ask for a reading, the chart\'s placements and the first name you gave go to this service. Birth places and your journal don\'t.' }),
        el('div', { class: 'acts' }, [el('button', { class: 'btn primary', type: 'button', text: 'Save', onclick: function () { var b = { ai: { model: model.value } }; if (!s.ai.keyFromServer) { b.ai.provider = provider.value; if (key.value) b.ai.key = key.value; } act('PUT', '/api/settings', b, 'Saved.'); } })])]),
      el('section', { class: 'card form' }, [el('h2', { text: 'Backup' }),
        el('p', { class: 'mute', text: 'Download everything (people, journal, notes and readings) as one file, or restore it on another Starchart.' }),
        el('div', { class: 'acts' }, [
          el('button', { class: 'btn', type: 'button', text: 'Download a backup', onclick: async function () { if (DEMO) { var r = await api('GET', '/api/backup'); download('starchart-' + today() + '.json', JSON.stringify(r.backup, null, 1), 'application/json'); } else location.href = '/api/backup.json'; } }),
          file, el('label', { class: 'btn', for: 'restore', text: 'Restore a backup' }),
        ])]),
      el('section', { class: 'card' }, [el('h2', { text: 'About' }), el('p', { text: S.setup.care }), el('p', { class: 'hint', text: 'Positions are worked out on your server with published formulas, accurate to a fraction of a degree for births between 1800 and 2100. Houses are whole-sign houses.' })]),
      DEMO ? null : el('section', { class: 'card' }, [el('h2', { text: 'Sign out' }), el('button', { class: 'btn', type: 'button', text: 'Sign out', onclick: async function () { await fetch('/api/logout', { method: 'POST', headers: { 'X-Starchart': '1' } }); location.reload(); } })]),
    ];
  }

  /* ------------------------------------------------------------ sign-in and routing */
  function showLogin(passwordSet) {
    $('shell').hidden = true;
    $('login').hidden = false;
    $('login-error').textContent = passwordSet === false ? 'Starchart only opens on the computer it runs on until you set STARCHART_PASSWORD.' : '';
    $('login-password').focus();
  }
  $('login-form').addEventListener('submit', async function (ev) {
    ev.preventDefault();
    var res = await fetch('/api/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Starchart': '1' }, body: JSON.stringify({ password: $('login-password').value }) });
    var data = {};
    try { data = await res.json(); } catch (e) { /* not JSON */ }
    if (!res.ok) { $('login-error').textContent = data.error || 'That didn\'t work.'; return; }
    boot();
  });
  function readRoute() {
    var parts = location.hash.replace(/^#\/?/, '').split('/');
    if (parts[0] === 'p' && /^[a-f0-9]{12}$/.test(parts[1] || '')) route = { view: 'p', arg: parts[1] };
    else if (parts[0] === 'people' && parts[1] === 'new') route = { view: 'add', arg: null };
    else route = { view: ['chart', 'people', 'journal', 'settings'].indexOf(parts[0]) >= 0 ? parts[0] : 'today', arg: null };
    ui.editing = null;
  }
  function render() {
    if (!S) return;
    var main = $('main');
    var f = document.activeElement;
    var keep = f && f.matches && f.matches('textarea') && main.contains(f) ? f.getAttribute('aria-label') : null;
    var views = route.view === 'p' ? viewChart(person(route.arg)) : route.view === 'chart' ? viewChart(me()) : route.view === 'people' ? viewPeople() : route.view === 'add' ? (me() ? [head('Add someone'), personForm(null, false)] : viewWelcome()) : route.view === 'journal' ? viewJournal() : route.view === 'settings' ? viewSettings() : viewToday();
    main.replaceChildren.apply(main, views.filter(Boolean));
    if (keep) { var t = main.querySelector('textarea[aria-label="' + keep + '"]'); if (t) { t.focus(); t.setSelectionRange(t.value.length, t.value.length); } }
    var nav = route.view === 'p' || route.view === 'add' ? 'people' : route.view;
    document.querySelectorAll('[data-nav]').forEach(function (a) { if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('care').textContent = S.setup.care;
  }
  window.addEventListener('hashchange', function () { readRoute(); if (route.view !== 'add' && route.view !== 'today') ui.form = null; render(); window.scrollTo(0, 0); $('main').focus({ preventScroll: true }); });

  async function boot() {
    if (DEMO) { $('demo-bar').hidden = false; demoSeed(); S = demoState(); }
    else await api('GET', '/api/state');
    $('login').hidden = true;
    $('shell').hidden = false;
    readRoute();
    render();
  }
  boot().catch(function (e) { if (!$('login').hidden) return; document.body.appendChild(el('p', { class: 'error pad', text: e.message })); });
})();
