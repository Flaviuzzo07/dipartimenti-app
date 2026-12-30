(function () {
  'use strict';

  // ---------- utilità ----------
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const ts = (iso) => new Date(iso).getTime();
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const monthKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
  const monthTitle = (mk) => new Date(+mk.slice(0, 4), +mk.slice(5) - 1, 1)
    .toLocaleDateString('it-IT', { month: 'long', year: 'numeric' });
  const shiftMonth = (mk, delta) => monthKey(new Date(+mk.slice(0, 4), +mk.slice(5) - 1 + delta, 1));
  const fmtDT = (iso) => new Date(iso).toLocaleString('it-IT',
    { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  const fmtD = (iso) => new Date(iso).toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' });
  const fmtT = (iso) => new Date(iso).toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
  const dayLabel = (s) => new Date(s + 'T12:00:00').toLocaleDateString('it-IT',
    { weekday: 'long', day: 'numeric', month: 'long' });
  const toLocalInput = (iso) => {
    const d = new Date(iso);
    d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
    return d.toISOString().slice(0, 16);
  };
  // Tutti i giorni del mese con quel giorno della settimana (0 = domenica, 6 = sabato)
  const sundaysOf = (y, m, dow = 0) => {
    const out = [], d = new Date(y, m, 1);
    while (d.getMonth() === m) { if (d.getDay() === dow) out.push(ymd(d)); d.setDate(d.getDate() + 1); }
    return out;
  };
  const nextSundays = (n, dow = 0) => {
    const d = new Date(); d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() + ((dow + 7 - d.getDay()) % 7));
    const out = [];
    for (let i = 0; i < n; i++) { out.push(ymd(d)); d.setDate(d.getDate() + 7); }
    return out;
  };
  const newId = () => (window.crypto && crypto.randomUUID) ? crypto.randomUUID()
    : 'id-' + Math.random().toString(36).slice(2, 12);
  const STATUS = { pending: 'in attesa', confirmed: 'confermato', declined: 'non può' };
  const KIND_ICON = { church: '📣', shift: '🗓️', event: '📅', dept: '👥', warning: '⚠️', news: '📰', info: '🔔', approval: '🙋' };

  // Nome e cognome con prime lettere maiuscole: "mario rossi" -> "Mario Rossi"
  const capName = (s) => String(s || '').trim().replace(/\s+/g, ' ')
    .toLowerCase().replace(/(^|[\s'’-])(\p{L})/gu, (m, p, c) => p + c.toUpperCase());
  // Niente zoom con le dita: la pagina resta fissa come una vera app
  ['gesturestart','gesturechange','gestureend'].forEach((ev)=>document.addEventListener(ev,(e)=>e.preventDefault(),{passive:false}));
  document.addEventListener('touchmove',(e)=>{ if(e.touches && e.touches.length>1) e.preventDefault(); },{passive:false});
  // ---------- stile / tema colore (scelta personale, salvata sul telefono) ----------
  const THEMES = [
    { id: 'avorio', name: 'Avorio e oro', desc: 'Predefinito', dots: ['#f6f0e4', '#10233f', '#bd8626'] },
    { id: 'notte', name: 'Notte e oro', desc: 'Scuro e oro', dots: ['#0d1220', '#161d31', '#d9a94f'] },
    { id: 'oliva', name: 'Oliva e crema', desc: 'Verde salvia', dots: ['#f3f1e4', '#5c6e3c', '#c46a45'] },
    { id: 'bordeaux', name: 'Bordeaux e sabbia', desc: 'Elegante', dots: ['#f8f0e9', '#7a2436', '#c99a5b'] }
  ];
  const currentTheme = () => {
    const t = document.documentElement.dataset.theme;
    return THEMES.some((x) => x.id === t) ? t : 'avorio';
  };
  function themePicker() {
    const cur = currentTheme();
    return `<div class="themes">${THEMES.map((t) => `
      <button type="button" class="theme-btn ${t.id === cur ? 'on' : ''}" data-act="setTheme" data-id="${t.id}" aria-pressed="${t.id === cur}">
        <span class="dots">${t.dots.map((c) => `<i style="background:${c}"></i>`).join('')}</span>
        <span>${t.name}<small>${t.id === cur ? '✓ Attivo' : t.desc}</small></span>
      </button>`).join('')}</div>`;
  }
  function themeCard() {
    return `<div class="card"><h3>🎨 Stile dell'app</h3>
      <p class="meta">Scegli i colori che preferisci: restano salvati su questo telefono e non cambiano niente per gli altri.</p>
      ${themePicker()}</div>`;
  }

  const getHash = () => location.hash;
  const setHash = (h) => { location.hash = h; };

  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 3800);
  }

  const errText = (e) => {
    const m = (e && e.message) || '';
    return /permission denied/i.test(m)
      ? `Permessi mancanti nel database (${m}). Esegui supabase-permessi.sql in Supabase.`
      : (m || 'Qualcosa è andato storto');
  };

  async function run(p) {
    const r = await p;
    if (r && r.error) throw r.error;
    return r;
  }

  // ---------- stato ----------
  const S = {
    user: null, me: null, profiles: [], depts: [], roles: [], members: [], events: [], shifts: [],
    assigns: [], news: [], avail: [], notifs: [], responses: [], rules: [], readStats: [],
    ui: { month: monthKey(new Date()), q: '', popDone: false }
  };

  async function load() {
    const q = (t) => db.from(t).select('*');
    const res = await Promise.all([
      q('profiles'), q('departments').order('name'), q('department_roles').order('sort_order'),
      q('department_members'), q('events').order('starts_at'), q('shifts').order('starts_at'),
      q('shift_assignments'), q('announcements').order('created_at', { ascending: false }),
      q('availability'), db.from('notifications').select('*').eq('user_id', S.user.id).order('created_at', { ascending: false }).limit(60),
      // la tabella delle risposte agli eventi è nuova: se manca ancora, l'app funziona lo stesso
      q('event_responses').then((r) => (r && r.error ? { data: [] } : r), () => ({ data: [] })),
      // i promemoria li vedono solo pastore e responsabili; se la tabella manca l'app funziona lo stesso
      q('reminder_rules').order('created_at').then((r) => (r && r.error ? { data: [] } : r), () => ({ data: [] }))
    ]);
    const bad = res.slice(0, 10).find((r) => r.error);
    if (bad) throw bad.error;
    S.profiles = res[0].data; S.depts = res[1].data; S.roles = res[2].data; S.members = res[3].data;
    S.events = res[4].data; S.shifts = res[5].data; S.assigns = res[6].data; S.news = res[7].data;
    S.avail = res[8].data; S.notifs = res[9].data; S.responses = (res[10] && res[10].data) || []; S.rules = (res[11] && res[11].data) || [];
    S.me = S.profiles.find((p) => p.id === S.user.id) || null;
    if (typeof pushReconcile === 'function') pushReconcile();
    S.readStats = [];
    if (S.me && S.me.role === 'pastor') {
      try { const rr = await db.rpc('announcement_reads', {}); S.readStats = (rr && rr.data) || []; } catch (e) { /* niente */ }
    }
    // Bozze del mese: le vedono solo Pastore e responsabili del dipartimento
    // (in demo il database non filtra, quindi filtriamo qui; online lo fa anche RLS)
    if (S.me && S.me.role !== 'pastor') {
      const iAmLeader = S.members.some((m) => m.user_id === S.me.id && m.role === 'leader');
      S.news = S.news.filter((n) => !n.leaders_only
        || (iAmLeader && (!(n.recipient_ids || []).length || n.recipient_ids.indexOf(S.me.id) >= 0)));
      const leadDepts = new Set(S.members.filter((m) => m.user_id === S.me.id && m.role === 'leader').map((m) => m.department_id));
      S.shifts = S.shifts.filter((x) => x.published !== false || leadDepts.has(x.department_id));
      const vis = new Set(S.shifts.map((x) => x.id));
      S.assigns = S.assigns.filter((a) => vis.has(a.shift_id));
    }
  }

  async function refresh() { await load(); render(); }

  // ---------- permessi e helper ----------
  const isPastor = () => !!S.me && S.me.role === 'pastor';
  const myMem = (d) => S.members.find((m) => m.department_id === d && m.user_id === S.me.id);
  const isMember = (d) => isPastor() || !!myMem(d);
  const isLeader = (d) => isPastor() || (!!myMem(d) && myMem(d).role === 'leader');
  const canSee = (d) => d == null || isMember(d);
  const nameOf = (id, fb) => {
    const p = S.profiles.find((x) => x.id === id);
    return (p && (p.full_name || p.email)) || (fb == null ? 'Membro' : fb);
  };
  const deptName = (id) => { const d = S.depts.find((x) => x.id === id); return d ? d.name : 'Chiesa'; };
  const myDeptIds = () => S.members.filter((m) => m.user_id === S.me.id).map((m) => m.department_id);
  const hasAvail = (u, day) => S.avail.some((a) => a.user_id === u && a.day === day);
  // Giorno di incontro di ogni dipartimento (di solito domenica, ma può essere un altro giorno)
  const DOW = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const DOW_PL = ['domeniche', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabati'];
  const deptDow = (d) => (d && d.meeting_day != null ? +d.meeting_day : 0);
  const deptById = (id) => S.depts.find((x) => x.id === id);
  const usesShifts = (id) => { const d = deptById(id); return !d || d.uses_shifts !== false; };
  const myShiftDeptIds = () => myDeptIds().filter(usesShifts);
  const myDows = () => {
    const s = new Set(myShiftDeptIds().map((id) => deptDow(deptById(id))));
    if (!s.size) s.add(0);
    return [...s].sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
  };
  const myDays = (y, m) => myDows().flatMap((dw) => sundaysOf(y, m, dw)).sort();
  const myNext = (n) => myDows().flatMap((dw) => nextSundays(n, dw)).sort();
  const daysWord = () => myDows().map((dw) => DOW_PL[dw]).join(' e ');
  const rolesOf = (d) => S.roles.filter((r) => r.department_id === d);
  const roleById = (id) => S.roles.find((r) => r.id === id);
  const deptPeople = (d) => S.members.filter((m) => m.department_id === d).map((m) => m.user_id);
  const leadersOf = (d) => S.members.filter((m) => m.department_id === d && m.role === 'leader').map((m) => m.user_id);
  const memRoles = (m) => ((m && m.roles) || []).filter((id) => !!roleById(id));
  const shiftDay = (s) => ymd(new Date(s.starts_at));
  const isPublished = (s) => !!s && s.published !== false;
  const unread = () => S.notifs.filter((n) => !n.read).length;
  const needText = (r) => r.max_count > r.needed ? `${r.needed}–${r.max_count}` : String(r.needed);

  // Chi manca in un turno: elenco di ruoli ancora da coprire
  function gaps(s) {
    const as = S.assigns.filter((a) => a.shift_id === s.id && a.status !== 'declined');
    return rolesOf(s.department_id).map((r) => {
      const miss = r.needed - as.filter((a) => a.role_id === r.id).length;
      return miss > 0 ? (miss > 1 ? `${miss}× ${r.name}` : r.name) : null;
    }).filter(Boolean);
  }

  // ---------- notifiche ----------
  async function notify(ids, n) {
    const pastors = S.profiles.filter((p) => p.role === 'pastor').map((p) => p.id);
    // Il Pastore non riceve notifiche, con una sola eccezione: le iscrizioni da approvare
    const list = [...new Set(ids)].filter((u) => u && u !== S.me.id && (n.kind === 'approval' || pastors.indexOf(u) < 0));
    if (!list.length) return;
    try {
      await run(db.from('notifications').insert(list.map((u) => ({
        user_id: u, kind: n.kind || 'info', title: n.title, body: n.body || '', link: n.link || '',
        announcement_id: n.announcement_id || null
      }))));
    } catch (e) { /* una notifica non riuscita non deve bloccare l'azione */ }
  }
  const everyone = () => S.profiles.filter((p) => p.role !== 'pastor' && p.approved !== false).map((p) => p.id);

  async function markRead(ids) {
    S.notifs.forEach((n) => { if (ids.indexOf(n.id) >= 0) n.read = true; });
    try { await Promise.all(ids.map((id) => run(db.from('notifications').update({ read: true }).eq('id', id)))); }
    catch (e) { /* ignora */ }
  }

  // ---------- form generico ----------
  function fieldHtml(f, v) {
    const req = f.required ? 'required' : '';
    if (f.type === 'checks') {
      const sel = Array.isArray(v) ? v : [];
      return `<div class="field"><div class="flabel">${esc(f.label)}</div><div class="checks">${f.options.map((o) =>
        `<label class="check"><input type="checkbox" name="${f.name}" value="${esc(o.v)}" ${sel.indexOf(o.v) >= 0 ? 'checked' : ''}><span>${esc(o.l)}</span></label>`).join('')}</div></div>`;
    }
    let inp;
    if (f.type === 'textarea') {
      inp = `<textarea name="${f.name}" rows="4" ${req}>${esc(v)}</textarea>`;
    } else if (f.type === 'select') {
      inp = `<select name="${f.name}" ${req}>${f.options.map((o) =>
        `<option value="${esc(o.v)}" ${o.v === v ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select>`;
    } else {
      inp = `<input name="${f.name}" type="${f.type || 'text'}" value="${esc(v)}" ${req}
        ${f.min != null ? `min="${f.min}"` : ''} ${f.placeholder ? `placeholder="${esc(f.placeholder)}"` : ''}>`;
    }
    return `<label>${esc(f.label)}${inp}${f.hint ? `<span class="hint">${esc(f.hint)}</span>` : ''}</label>`;
  }

  function openForm(o) {
    const dlg = $('#dlg');
    const vals = o.values || {};
    dlg.innerHTML = `<form><h3>${esc(o.title)}</h3>${o.intro ? `<p class="meta" style="margin:-6px 0 12px">${esc(o.intro)}</p>` : ''}
      ${o.fields.map((f) => fieldHtml(f, vals[f.name] == null ? '' : vals[f.name])).join('')}
      <div class="row"><button type="button" class="ghost" data-close>Annulla</button>
      <button type="submit">${esc(o.submit || 'Salva')}</button></div></form>`;
    const form = dlg.querySelector('form');
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    form.onsubmit = async (e) => {
      e.preventDefault();
      const btn = form.querySelector('[type=submit]');
      btn.disabled = true;
      try {
        const fd = new FormData(form);
        const data = Object.fromEntries(fd);
        o.fields.forEach((f) => { if (f.type === 'checks') data[f.name] = fd.getAll(f.name); });
        await o.onSubmit(data);
        dlg.close();
      } catch (err) {
        toast(errText(err));
      }
      btn.disabled = false;
    };
    dlg.showModal();
  }

  function showInfo(title, html, btn) {
    const dlg = $('#dlg');
    dlg.innerHTML = `<h3>${esc(title)}</h3>${html}<div class="row"><button data-close>${esc(btn || 'Ok')}</button></div>`;
    dlg.querySelector('[data-close]').onclick = () => dlg.close();
    dlg.showModal();
    return dlg;
  }

  // ---------- componenti ----------
  function newsCard(n) {
    const can = n.department_id ? isLeader(n.department_id) : isPastor();
    const who = nameOf(n.author_id, '');
    return `<div class="card"><div class="row"><h3 class="grow">${esc(n.title)}</h3>
      ${can ? `<button class="danger small" data-act="delNews" data-id="${n.id}">✕</button>` : ''}</div>
      <div class="meta">${esc(n.department_id ? deptName(n.department_id) : 'Tutta la chiesa')}
      ${who ? ' · ' + esc(who) : ''} · ${fmtD(n.created_at)}</div>
      ${n.body ? `<p>${esc(n.body)}</p>` : ''}</div>`;
  }

  function pastorCard(n) {
    const st = isPastor() ? S.readStats.find((x) => x.announcement_id === n.id) : null;
    const stats = !isPastor() ? ''
      : st && st.total > 0
      ? `<div class="meta" style="margin-top:8px">👁 Letto da <b>${st.read_count} su ${st.total}</b>${st.read_count < st.total
          ? ` · <a data-act="readWho" data-id="${n.id}">chi manca?</a>` : ' · tutti ✅'}</div>`
      : '<div class="meta" style="margin-top:8px">👁 Nessun destinatario ancora</div>';
    const rec = n.recipient_ids || [];
    const who = !n.leaders_only ? '' : rec.length
      ? (isPastor() ? ' · solo per ' + rec.map((u) => nameOf(u)).join(', ')
        : (rec.length === 1 && rec[0] === S.me.id ? ' · solo per te' : ' · per alcuni responsabili'))
      : ' · solo responsabili';
    return `<div class="pastor-card"><div class="pastor-tag">📣 Dal Pastore${who} · ${fmtD(n.created_at)}</div>
      <h3>${esc(n.title)}</h3>${n.body ? `<p>${esc(n.body)}</p>` : ''}${stats}
      ${isPastor() ? `<div class="row end" style="margin-top:8px">${rec.length ? '' : `<button class="danger small" data-act="resendNews" data-id="${n.id}">↗ Rimanda ai nuovi</button>`}<button class="danger small" data-act="delNews" data-id="${n.id}">Rimuovi</button></div>` : ''}</div>`;
  }

  const audience = (e) => (e.department_id ? deptPeople(e.department_id) : everyone());
  const myResp = (e) => S.responses.find((r) => r.event_id === e.id && r.user_id === S.me.id);
  const needsAnswer = (e) => e.requires_presence && ts(e.starts_at) >= Date.now() && !myResp(e)
    && !isPastor() && audience(e).indexOf(S.me.id) >= 0 && canSee(e.department_id);

  function presenceBlock(e) {
    if (!e.requires_presence) return '';
    const past = ts(e.starts_at) < Date.now();
    const aud = audience(e).filter((u) => { const p = S.profiles.find((x) => x.id === u); return !(p && p.role === 'pastor'); });
    const resp = S.responses.filter((r) => r.event_id === e.id);
    const mine = myResp(e);
    let h = '<div class="presence"><div class="meta"><b>🙋 Presenza richiesta</b></div>';
    if (aud.indexOf(S.me.id) >= 0 && !past && !isPastor()) {
      h += `<div style="margin:6px 0"><span class="chip ${mine ? mine.status : 'pending'}">${mine ? (mine.status === 'confirmed' ? 'ci sono' : 'non posso') : 'devi rispondere'}</span></div>
        <div class="row"><button class="small ${mine && mine.status === 'confirmed' ? 'ok' : 'ghost'}" data-act="evRsvp" data-id="${e.id}" data-status="confirmed">Ci sono</button>
        <button class="small ${mine && mine.status === 'declined' ? 'danger' : 'ghost'}" data-act="evRsvp" data-id="${e.id}" data-status="declined">Non posso</button></div>`;
    }
    const can = e.department_id ? isLeader(e.department_id) : isPastor();
    if (can) {
      const yes = resp.filter((r) => r.status === 'confirmed').map((r) => r.user_id);
      const no = resp.filter((r) => r.status === 'declined').map((r) => r.user_id);
      const wait = aud.filter((u) => yes.indexOf(u) < 0 && no.indexOf(u) < 0);
      const list = (a) => a.map((u) => `<span class="chip">${u === S.me.id ? 'Tu' : esc(nameOf(u))}</span>`).join('') || '<span class="meta">nessuno</span>';
      h += `<div class="meta" style="margin-top:8px">Ci sono (${yes.length}): </div>${list(yes)}
        <div class="meta" style="margin-top:6px">Non possono (${no.length}): </div>${list(no)}
        <div class="meta" style="margin-top:6px">Non hanno risposto (${wait.length}): </div>${list(wait)}`;
    }
    return h + '</div>';
  }

  function eventCard(e, withDept) {
    const can = e.department_id ? isLeader(e.department_id) : isPastor();
    return `<div class="card"><div class="row"><h3 class="grow">${esc(e.title)}</h3></div>
      <div class="meta">📅 ${fmtDT(e.starts_at)}${e.location ? ' · 📍 ' + esc(e.location) : ''}
      ${withDept ? ' · ' + esc(e.department_id ? deptName(e.department_id) : 'Tutta la chiesa') : ''}</div>
      ${e.description ? `<p>${esc(e.description)}</p>` : ''}${presenceBlock(e)}
      <div class="row" style="margin-top:10px">${calBtn('calEvent', e.id)}</div>
      ${can ? `<div class="row" style="margin-top:10px">
        <button class="ghost small" data-act="editEvent" data-id="${e.id}">Modifica</button>
        <button class="danger small" data-act="delEvent" data-id="${e.id}">Elimina</button></div>` : ''}</div>`;
  }

  // Avviso se sei stato inserito in un giorno che non avevi segnato come libero
  function noAvailWarn(a, s) {
    if (a.status !== 'pending' || hasAvail(a.user_id, shiftDay(s))) return '';
    return '<div class="meta" style="color:var(--warn);margin-top:6px">⚠ Non avevi segnato questo giorno come libero. Se non puoi, premi "Non posso": il responsabile viene avvisato.</div>';
  }

  function rsvpButtons(a) {
    return `<div class="row" style="margin-top:10px">
      <button class="ok small" data-act="rsvp" data-id="${a.id}" data-status="confirmed">Ci sono</button>
      <button class="danger small" data-act="rsvp" data-id="${a.id}" data-status="declined">Non posso · cerca sostituto</button></div>
      <div class="meta" style="margin-top:6px">Se premi “Non posso”, l'app avvisa subito il responsabile e chi può sostituirti: chi preme “Mi offro” prende il tuo posto.</div>`;
  }

  // Un membro può offrirsi per un posto scoperto se sa fare quel ruolo e non è già nel turno
  function canOffer(s, roleId) {
    if (!roleId || isPastor() || !isPublished(s) || ts(s.starts_at) < Date.now()) return false;
    const m = myMem(s.department_id);
    if (!m || memRoles(m).indexOf(roleId) < 0) return false;
    return !S.assigns.some((a) => a.shift_id === s.id && a.user_id === S.me.id && a.status !== 'declined');
  }

  // Una domenica di turno: una riga per ruolo, con gli spazi ancora vuoti ben visibili
  function shiftCard(s) {
    const roles = rolesOf(s.department_id);
    const as = S.assigns.filter((a) => a.shift_id === s.id);
    const lead = isLeader(s.department_id);
    const mine = as.find((a) => a.user_id === S.me.id);
    const past = ts(s.starts_at) < Date.now() - 6 * 3600e3;
    const person = (a) => `<span class="chip ${a.status} ${a.user_id === S.me.id ? 'me' : ''}">${a.user_id === S.me.id ? 'Tu' : esc(nameOf(a.user_id))}
      <small>${a.user_id === S.me.id && a.status === 'declined' ? 'non puoi' : a.user_id === S.me.id && a.status === 'confirmed' ? 'hai confermato' : STATUS[a.status]}</small>${lead ? ` <a data-act="unassign" data-id="${a.id}" title="Rimuovi">✕</a>` : ''}</span>`;
    const slotBtn = (roleId, label, cls) => lead
      ? `<button class="slot ${cls}" data-act="assignSlot" data-shift="${s.id}" data-role="${roleId || ''}">${label}</button>`
      : (cls === 'empty' ? (canOffer(s, roleId) ? `<button class="slot empty" data-act="volunteer" data-shift="${s.id}" data-role="${roleId || ''}">🙋 Mi offro</button>` : '<span class="slot gap">Da coprire</span>') : '');

    let rows = '', need = 0, filled = 0;
    roles.forEach((r) => {
      const list = as.filter((a) => a.role_id === r.id);
      const active = list.filter((a) => a.status !== 'declined');
      const miss = Math.max(0, r.needed - active.length);
      need += r.needed; filled += Math.min(active.length, r.needed);
      let slots = list.map(person).join('');
      for (let i = 0; i < miss; i++) slots += slotBtn(r.id, '+ Assegna', 'empty');
      if (miss === 0 && active.length < r.max_count) slots += slotBtn(r.id, '+', 'add');
      rows += `<div class="slot-row"><div class="slot-role">${esc(r.name)}${r.call_time ? `<small>arrivo ${esc(r.call_time)}</small>` : ''}</div>
        <div class="slot-people">${slots}</div></div>`;
    });
    const orphan = as.filter((a) => !a.role_id || !roles.some((r) => r.id === a.role_id));
    if (orphan.length || !roles.length) {
      rows += `<div class="slot-row"><div class="slot-role">${roles.length ? 'Altro' : 'Presenti'}</div>
        <div class="slot-people">${orphan.map(person).join('')}${slotBtn(null, '+ Aggiungi', 'add')}</div></div>`;
    }
    const cover = roles.length
      ? `<span class="chip ${filled >= need ? 'confirmed' : filled === 0 ? 'declined' : 'pending'}">${filled}/${need}</span>` : '';
    const myRole = mine && roleById(mine.role_id);

    const draft = !isPublished(s);
    return `<div class="card shift ${past ? 'past' : ''}"><div class="row"><div class="grow">
        <h3>${esc(dayLabel(shiftDay(s)))}${draft ? ' <span class="chip pending">bozza · non pubblicata</span>' : ''}</h3>
        <div class="meta">${esc(s.title)} · ore ${fmtT(s.starts_at)}</div></div>${cover}</div>
      ${s.notes ? `<p>${esc(s.notes)}</p>` : ''}
      <div class="slots">${rows}</div>
      ${mine && !past && !draft ? `<div class="mine"><b>Tocca a te${myRole ? ': ' + esc(myRole.name) : ''}</b>${myRole && myRole.call_time ? ` · arrivo ore ${esc(myRole.call_time)}` : ''}${noAvailWarn(mine, s)}${rsvpButtons(mine)}</div>` : ''}
      ${mine && !draft && !past ? `<div class="row" style="margin-top:10px">${calBtn('calShift', s.id)}</div>` : ''}
      ${lead ? `<div class="row" style="margin-top:10px">
        <button class="ghost small" data-act="editShift" data-id="${s.id}">Modifica</button>
        <button class="danger small" data-act="delShift" data-id="${s.id}">Elimina</button></div>` : ''}</div>`;
  }

  // ---------- viste ----------
  function shell(content, tab) {
    const t = (id, ico, lbl) => `<a href="#/${id}" class="${tab === id ? 'on' : ''}"><span>${ico}</span>${lbl}</a>`;
    const n = unread();
    const initials=(S.me.full_name||S.me.email||'?').split(' ').map(w=>w[0]).slice(0,2).join('').toUpperCase();
    const roleLbl=isPastor()?'Pastore':(S.depts.some(d=>isLeader(d.id))?'Responsabile':'Membro');
    return `<header class="top"><a class="brand" href="#/home" aria-label="Vai alla Home"><span class="seal">🕊️</span><span class="brand-txt">ADM Sabaoth<small>Area dipartimenti</small></span></a>
        <span class="top-right"><a class="bell" href="#/notifs" aria-label="Notifiche">🔔${n ? `<b>${n > 9 ? '9+' : n}</b>` : ''}</a><span class="user-chip"><i>${esc(initials)}</i>${esc((S.me.full_name||'').split(' ')[0])} · ${roleLbl}</span></span></header>
      <main>${DEMO ? '<div class="banner">Modalità demo: i dati sono solo in questo browser.</div>' : ''}${content}</main>
      <nav class="tabs">${t('home', '🏠', 'Home')}${t('dept', '⛪', 'Dipartimenti')}${isPastor() ? t('church', '🗓️', 'Chiesa') : t('avail', '🗓️', 'Calendario')}${t('events', '📅', 'Eventi')}${t('me', '👤', 'Profilo')}</nav>`;
  }

  function availNudge() {
    if (!myShiftDeptIds().length) return '';
    if (myNext(4).some((s) => hasAvail(S.me.id, s))) return '';
    return `<a class="card linkcard nudge" href="#/avail"><h3>🗓️ Dicci quando sei libero</h3>
      <p>Segna i giorni in cui puoi servire (${esc(daysWord())}): il calendario dei turni si compone da qui.</p></a>`;
  }

  function viewHome() {
    const now = Date.now();
    const first = (S.me.full_name || S.me.email || '').split(' ')[0];
    const pastorNews = S.news.filter((n) => !n.department_id && ts(n.created_at) > now - 14 * 86400e3).slice(0, 3);
    const mine = S.assigns.filter((a) => a.user_id === S.me.id)
      .map((a) => ({ a, s: S.shifts.find((s) => s.id === a.shift_id) }))
      .filter((x) => x.s && isPublished(x.s) && ts(x.s.starts_at) >= now - 3 * 3600e3)
      .sort((x, y) => ts(x.s.starts_at) - ts(y.s.starts_at));
    const deptNews = S.news.filter((n) => n.department_id && canSee(n.department_id)).slice(0, 4);
    const toAnswer = S.events.filter(needsAnswer);
    const evs = S.events.filter((e) => canSee(e.department_id) && ts(e.starts_at) >= now && toAnswer.indexOf(e) < 0).slice(0, 5);
    const noDept = !isPastor() && myDeptIds().length === 0;

    const lead = S.depts.filter((d) => isLeader(d.id));
    const alerts = [];
    lead.filter((d) => usesShifts(d.id)).forEach((d) => S.shifts.filter((s) => s.department_id === d.id && isPublished(s) && ts(s.starts_at) >= now && ts(s.starts_at) < now + 28 * 86400e3)
      .forEach((s) => { const g = gaps(s); if (g.length) alerts.push({ d, s, g }); }));
    alerts.sort((x, y) => ts(x.s.starts_at) - ts(y.s.starts_at));

    return `${pastorTodo()}${pastorNews.length ? pastorNews.map(pastorCard).join('') : ''}
      ${(isPastor() || lead.length) ? '<button class="full" data-act="addNewsAny">📣 Nuovo avviso</button>' : ''}
      <div class="hello"><div class="hello-date">${esc(new Date().toLocaleDateString('it-IT',{weekday:'long',day:'numeric',month:'long'}))}</div><h1>Ciao${first ? ', ' + esc(first) : ''} 👋</h1>
      <p>${isPastor() ? 'Vista pastore: vedi e gestisci tutti i dipartimenti.' : 'Ecco cosa c\'è in programma per te.'}</p></div>
      ${noDept ? `<div class="card"><h3>Non sei ancora in un dipartimento</h3>
        <p>Chiedi al responsabile di aggiungerti usando questa email: <b>${esc(S.me.email)}</b></p></div>` : ''}
      ${availNudge()}
      ${toAnswer.length ? `<h2>Ti serve una risposta</h2>${toAnswer.map((e) => eventCard(e, true)).join('')}` : ''}
      ${!isPastor() && (myShiftDeptIds().length || mine.length) ? `<h2>I miei turni</h2>` : ''}
      ${mine.length ? mine.map((x) => {
        const r = roleById(x.a.role_id);
        const sd=new Date(x.s.starts_at);
        return `<div class="card shift-card"><span class="date-badge"><b>${sd.getDate()}</b><small>${esc(sd.toLocaleDateString('it-IT',{month:'short'}).replace('.','').toUpperCase())}</small></span><div class="shift-main"><h3>${esc(dayLabel(shiftDay(x.s)))}</h3>
        <div class="meta">${esc(deptName(x.s.department_id))}${r ? ' · <b>' + esc(r.name) + '</b>' : ''} · ore ${fmtT(x.s.starts_at)}${r && r.call_time ? ' · arrivo ore ' + esc(r.call_time) : ''}</div>
        <div style="margin-top:6px"><span class="chip ${x.a.status}">${STATUS[x.a.status]}</span></div>${noAvailWarn(x.a, x.s)}
        ${x.s.notes ? `<p>${esc(x.s.notes)}</p>` : ''}${rsvpButtons(x.a)}<div class="row" style="margin-top:8px">${calBtn('calShift', x.s.id)}</div></div></div>`;
      }).join('') : (!isPastor() && myShiftDeptIds().length ? '<div class="empty">Nessun turno in programma.</div>' : '')}
      ${alerts.length ? `<h2>Da sistemare</h2>${alerts.slice(0, 6).map((x) => `<a class="card linkcard warn" href="#/dept/${x.d.id}/turni">
        <h3>${esc(x.d.name)} · ${esc(dayLabel(shiftDay(x.s)))}</h3><div class="meta">Mancano: ${esc(x.g.join(', '))}</div></a>`).join('')}` : ''}
      ${deptNews.length ? `<h2>Avvisi dei dipartimenti</h2>${deptNews.map(newsCard).join('')}` : ''}
      <h2>Prossimi eventi</h2>
      ${evs.length ? evs.map((e) => eventCard(e, true)).join('') : '<div class="empty">Nessun evento in programma.</div>'}`;
  }

  function viewDepts() {
    const card = (d) => {
      const n = S.members.filter((m) => m.department_id === d.id).length;
      const m = myMem(d.id);
      return `<a class="card linkcard" href="#/dept/${d.id}/turni"><div class="row"><h3 class="grow">${esc(d.name)}</h3>
        ${m ? `<span class="chip ${m.role === 'leader' ? 'leader' : ''}">${m.role === 'leader' ? 'Responsabile' : 'Ne faccio parte'}</span>` : ''}</div>
        ${d.description ? `<p>${esc(d.description)}</p>` : ''}
        ${isMember(d.id) ? `<div class="meta">${n} ${n === 1 ? 'persona' : 'persone'}</div>` : ''}</a>`;
    };
    const mine = isPastor() ? [] : S.depts.filter((d) => isLeader(d.id));
    const member = isPastor() ? [] : S.depts.filter((d) => !isLeader(d.id) && isMember(d.id));
    const others = isPastor() ? S.depts : S.depts.filter((d) => !isMember(d.id));
    const section = (title, list) => list.length ? `<h2 class="dept-section">${title}</h2>${list.map(card).join('')}` : '';
    return `<h2>Dipartimenti ${isPastor() ? '<span><button class="add" data-act="goPeople">👥 Persone</button> <button class="add" data-act="addDept">+ Nuovo</button></span>' : ''}</h2>
      ${S.depts.length ? section('⭐ I miei dipartimenti da responsabile', mine)
        + section('I miei dipartimenti', member)
        + section((mine.length || member.length) ? 'Altri dipartimenti' : 'Tutti i dipartimenti', others)
        : '<div class="empty">Nessun dipartimento ancora creato.</div>'}`;
  }

  function viewDept(id, tab) {
    const d = S.depts.find((x) => x.id === id);
    if (!d) return '<a class="back" href="#/dept">← Dipartimenti</a><div class="empty">Dipartimento non trovato.</div>';
    const head = `<a class="back" href="#/dept">← Dipartimenti</a>
      <div class="hello"><h1>${esc(d.name)}</h1>${d.description ? `<p>${esc(d.description)}</p>` : ''}</div>`;
    if (!isMember(id)) {
      return head + '<div class="card"><p>Per far parte di questo dipartimento contatta un responsabile o i pastori.</p></div>';
    }
    const lead = isLeader(id);
    const sh = usesShifts(id);
    const tabs = [['turni', sh ? 'Turni' : 'Incontro'], ['persone', 'Persone'], ['avvisi', 'Avvisi'], ['eventi', 'Eventi']]
      .concat(lead ? (sh ? [['disp', 'Disponibilità'], ['ruoli', 'Orari e ruoli']] : [['ruoli', 'Orari']]).concat([['promemoria', 'Promemoria']]) : []);
    if (!tabs.some((t) => t[0] === tab)) tab = 'turni';
    const seg = `<nav class="seg">${tabs.map((t) => `<a href="#/dept/${id}/${t[0]}" class="${t[0] === tab ? 'on' : ''}">${t[1]}</a>`).join('')}</nav>`;
    const admin = isPastor() ? `<div class="row" style="margin:0 0 6px"><button class="ghost small" data-act="editDept" data-id="${id}">Modifica dipartimento</button>
      <button class="danger small" data-act="delDept" data-id="${id}">Elimina</button></div>` : '';
    const body = { turni: deptTurni, persone: deptPersone, avvisi: deptAvvisi, eventi: deptEventi, disp: deptDisp, ruoli: deptRuoli, promemoria: deptPromemoria }[tab](id, lead);
    return head + admin + seg + body;
  }

  function deptIncontro(id, lead) {
    const dep = deptById(id) || {};
    const evs = S.events.filter((e) => e.department_id === id && e.requires_presence && ts(e.starts_at) >= Date.now());
    return `<div class="card"><h3>${esc(dep.meeting_title || 'Riunione')}</h3>
      <div class="meta">Ogni ${esc(DOW[deptDow(dep)])} · ore ${esc(dep.meeting_time || '18:00')}</div>
      <p>Qui non ci sono turni: è una riunione aperta a tutto il gruppo. Quando serve la presenza di tutti, il responsabile crea un evento con "Presenza richiesta" e ognuno risponde.</p></div>
      <h2>Eventi con presenza richiesta ${lead ? `<button class="add" data-act="addEvent" data-dept="${id}">+ Evento</button>` : ''}</h2>
      ${evs.length ? evs.map((e) => eventCard(e, false)).join('') : '<div class="empty">Nessun evento che richiede la presenza.</div>'}`;
  }

  function deptTurni(id, lead) {
    if (!usesShifts(id)) return deptIncontro(id, lead);
    const mk = S.ui.month;
    const list = S.shifts.filter((s) => s.department_id === id && monthKey(new Date(s.starts_at)) === mk)
      .sort((a, b) => ts(a.starts_at) - ts(b.starts_at));
    const drafts = list.filter((x) => !isPublished(x));
    return `<div class="cal-head"><button class="ghost small" data-act="setMonth" data-delta="-1">‹</button>
        <h1>${esc(monthTitle(mk))}</h1><button class="ghost small" data-act="setMonth" data-delta="1">›</button></div>
      ${lead && drafts.length ? `<div class="banner">📝 <b>Bozza del mese</b>: ${drafts.length} ${drafts.length === 1 ? 'turno non è ancora visibile' : 'turni non sono ancora visibili'} ai membri e nessuno ha ricevuto notifiche. Correggi i nomi qui sotto, poi pubblica.
        <div class="row" style="margin-top:10px"><button class="grow" data-act="publishDraft" data-dept="${id}" data-month="${mk}">✅ Pubblica il mese</button>
        <button class="danger" data-act="deleteDraft" data-dept="${id}" data-month="${mk}">Elimina bozza</button></div></div>` : ''}
      ${lead ? `<div class="row" style="margin-bottom:12px"><button class="grow" data-act="genMonth" data-dept="${id}">✨ Genera il mese (bozza)</button>
        <button class="ghost" data-act="addShift" data-dept="${id}">+ Turno extra</button>
        <button class="ghost" data-act="exportCsv" data-dept="${id}" title="Scarica il mese in Excel">⬇</button></div>` : ''}
      ${list.length ? list.map(shiftCard).join('')
        : `<div class="empty">Nessun turno in questo mese.${lead ? ' Premi "Genera il mese" per comporlo in automatico dalle disponibilità.' : ''}</div>`}`;
  }

  function deptPersone(id, lead) {
    const rs = rolesOf(id);
    const mm = S.members.filter((m) => m.department_id === id).sort((a, b) =>
      (b.role === 'leader') - (a.role === 'leader') || nameOf(a.user_id).localeCompare(nameOf(b.user_id)));
    return `<h2>Persone <span class="count">${mm.length}</span>
        ${lead ? `<button class="add" data-act="addMember" data-dept="${id}">+ Aggiungi</button>` : ''}</h2>
      ${mm.map((m) => {
        const p = S.profiles.find((x) => x.id === m.user_id);
        const phone = p && p.phone ? `<div class="meta"><a href="tel:${esc(p.phone.replace(/\s+/g, ''))}">${esc(p.phone)}</a></div>` : '';
        const mr = memRoles(m).map((r) => `<span class="chip">${esc(roleById(r).name)}</span>`).join('');
        return `<div class="card"><div class="row"><div class="grow"><h3>${m.user_id === S.me.id ? 'Tu' : esc(nameOf(m.user_id))}
          ${m.role === 'leader' ? '<span class="chip leader">Responsabile</span>' : ''}</h3>${phone}</div></div>
          ${rs.length ? `<div style="margin-top:6px">${mr || (lead ? '<span class="meta">Nessun ruolo assegnato</span>' : '')}</div>` : ''}
          ${lead ? `<div class="row" style="margin-top:10px">
            ${rs.length ? `<button class="ghost small" data-act="memberRoles" data-dept="${id}" data-user="${m.user_id}">Ruoli</button>` : ''}
            <button class="ghost small" data-act="toggleLeader" data-dept="${id}" data-user="${m.user_id}" data-role="${m.role}">
            ${m.role === 'leader' ? 'Rendi membro' : 'Rendi responsabile'}</button>
            <button class="danger small" data-act="rmMember" data-dept="${id}" data-user="${m.user_id}">Rimuovi</button></div>` : ''}</div>`;
      }).join('')}`;
  }

  function deptAvvisi(id, lead) {
    const news = S.news.filter((n) => n.department_id === id);
    return `<h2>Avvisi ${lead ? `<button class="add" data-act="addNews" data-dept="${id}">+ Avviso</button>` : ''}</h2>
      ${news.length ? news.map(newsCard).join('') : '<div class="empty">Nessun avviso.</div>'}`;
  }

  function deptEventi(id, lead) {
    const evs = S.events.filter((e) => e.department_id === id && ts(e.starts_at) >= Date.now());
    return `<h2>Eventi del dipartimento ${lead ? `<button class="add" data-act="addEvent" data-dept="${id}">+ Evento</button>` : ''}</h2>
      <p class="meta" style="margin:0 0 10px">Riunioni e serate in più rispetto all'incontro di ogni settimana. Gli eventi di tutta la chiesa li crea il pastore.</p>
      ${evs.length ? evs.map((e) => eventCard(e, false)).join('') : '<div class="empty">Nessun evento in programma.</div>'}`;
  }

  function deptDisp(id) {
    const mem = S.members.filter((m) => m.department_id === id);
    const rs = rolesOf(id);
    const dw = deptDow(deptById(id));
    return `<h2>Chi è libero nei prossimi ${esc(DOW_PL[dw])}</h2>` + nextSundays(5, dw).map((s) => {
      const free = mem.filter((m) => hasAvail(m.user_id, s));
      const warns = rs.map((r) => {
        const n = free.filter((m) => (m.roles || []).indexOf(r.id) >= 0).length;
        return n < r.needed ? `<div class="meta" style="color:var(--warn)">⚠ ${esc(r.name)}: ${n === 0 ? 'nessuno libero' : n + ' libero/i su ' + r.needed}</div>` : '';
      }).join('');
      return `<div class="card"><div class="row"><h3 class="grow">${esc(dayLabel(s))}</h3>
        <span class="chip ${free.length ? 'confirmed' : 'declined'}">${free.length}/${mem.length}</span></div>
        <div style="margin-top:6px">${free.length ? free.map((m) => `<span class="chip">${m.user_id === S.me.id ? 'Tu' : esc(nameOf(m.user_id))}</span>`).join('')
          : `<span class="meta">Nessuno ha segnato ${dw === 0 ? 'questa' : 'questo'} ${esc(DOW[dw])}</span>`}</div>${warns}</div>`;
    }).join('');
  }

  function deptRuoli(id) {
    const rs = rolesOf(id);
    const dep = deptById(id) || {};
    const noShift = !usesShifts(id);
    return `<h2>Quando ci si trova</h2>
      <div class="card"><h3>${esc(dep.meeting_title || 'Culto domenicale')}</h3>
        <div class="meta">Ogni ${esc(DOW[deptDow(dep)])} · ore ${esc(dep.meeting_time || '10:30')} · ${noShift ? 'senza turni' : dep.monthly_limit === 0 ? 'senza limite di turni al mese' : 'una volta al mese a persona (due solo se manca gente)'}</div>
        <p>${noShift ? 'Questo gruppo si ritrova senza turni a rotazione.' : 'Il calendario del mese viene generato su questo giorno e le persone segnano la disponibilità per questo giorno.'}</p>
        <div class="row" style="margin-top:10px"><button class="ghost small" data-act="editMeeting" data-dept="${id}">Modifica giorno e orario</button></div></div>
      ${noShift ? '' : `<h2>Ruoli del dipartimento <button class="add" data-act="addRole" data-dept="${id}">+ Ruolo</button></h2>
      <p class="meta" style="margin:0 0 10px">Indica cosa serve a ogni incontro. Il calendario automatico riempie questi posti usando le persone libere che hanno quel ruolo (lo assegni dalla scheda Persone).</p>
      ${rs.length ? rs.map((r) => `<div class="card"><div class="row"><div class="grow"><h3>${esc(r.name)}</h3>
        <div class="meta">Serve ${needText(r)} ${r.max_count > 1 || r.needed > 1 ? 'persone' : 'persona'} a ogni incontro${r.call_time ? ' · arrivo ore ' + esc(r.call_time) : ''}</div></div></div>
        <div class="row" style="margin-top:10px"><button class="ghost small" data-act="editRole" data-id="${r.id}">Modifica</button>
        <button class="danger small" data-act="delRole" data-id="${r.id}">Elimina</button></div></div>`).join('')
        : '<div class="empty">Nessun ruolo. Senza ruoli il calendario assegna un numero di persone a ogni incontro, senza distinguere i compiti.</div>'}`}`;
  }


  // ---------- promemoria scelti da pastore e responsabili ----------
  const hhmm = (t) => String(t || '18:00').slice(0, 5);
  const RULE_KIND = { shift: 'Turni (a chi è in turno)', event: 'Eventi', meeting: 'Riunione (a tutto il gruppo)',
    availability: 'Disponibilità del mese prossimo (a chi non l\'ha segnata)' };
  const RULE_DAYS = [[0, 'Lo stesso giorno'], [1, '1 giorno prima'], [2, '2 giorni prima'], [3, '3 giorni prima'], [4, '4 giorni prima'],
    [5, '5 giorni prima'], [6, '6 giorni prima'], [7, '1 settimana prima'], [10, '10 giorni prima'], [14, '2 settimane prima']];
  const daysTxt = (n) => (RULE_DAYS.find((x) => x[0] === n) || [n, n + ' giorni prima'])[1].toLowerCase();
  const rulesOf = (deptId) => S.rules.filter((r) => (r.department_id || null) === (deptId || null));

  function ruleCard(r) {
    const kind = r.department_id || r.kind !== 'event' ? RULE_KIND[r.kind] : 'Eventi di tutta la chiesa';
    const extra = [r.kind === 'event' && r.only_unanswered ? 'solo a chi non ha ancora risposto' : '', r.message ? `“${r.message}”` : ''].filter(Boolean).join(' · ');
    return `<div class="card" style="${r.enabled ? '' : 'opacity:.6'}"><h3>${esc(kind)}</h3>
      <div class="meta">${r.kind === 'availability' ? `${r.days_before} giorni prima di fine mese` : esc(daysTxt(r.days_before))} · alle ${esc(hhmm(r.at_time))}${r.enabled ? '' : ' · <b>in pausa</b>'}</div>
      ${extra ? `<p>${esc(extra)}</p>` : ''}
      <div class="row" style="margin-top:8px"><button class="ghost small" data-act="toggleRule" data-id="${r.id}">${r.enabled ? 'Metti in pausa' : 'Riattiva'}</button>
      <button class="ghost small" data-act="editRule" data-id="${r.id}">Modifica</button>
      <button class="danger small" data-act="delRule" data-id="${r.id}">Elimina</button></div></div>`;
  }

  function remindersPanel(deptId) {
    const rs = rulesOf(deptId);
    return `<h2>Promemoria <button class="add" data-act="addRule" data-dept="${deptId || ''}">+ Promemoria</button></h2>
      <p class="meta" style="margin:0 0 8px">${deptId ? 'Nessun promemoria parte da solo: li scegli tu. ' : ''}Decidi cosa ricordare, quanti giorni prima e a che ora. Le notifiche arrivano anche sul telefono a chi le ha attivate (entro 15 minuti dall'ora scelta, ora italiana).${DEMO ? ' <b>Nella demo i promemoria non vengono inviati.</b>' : ''}</p>
      ${rs.length ? rs.map(ruleCard).join('') : '<div class="empty">Nessun promemoria: per ora nessuno riceverà avvisi automatici.</div>'}`;
  }

  function deptPromemoria(id) {
    return remindersPanel(id);
  }

  function ruleForm(deptId, r) {
    const dep = deptId ? deptById(deptId) : null;
    const kinds = !deptId ? [['event', 'Eventi di tutta la chiesa'], ['availability', RULE_KIND.availability + ' · tutta la chiesa']]
      : [].concat(usesShifts(deptId) ? [['shift', RULE_KIND.shift], ['availability', RULE_KIND.availability]] : [], [['event', 'Eventi del dipartimento']], [['meeting', RULE_KIND.meeting]]);
    const times = [];
    for (let h = 6; h <= 22; h++) { times.push(`${String(h).padStart(2, '0')}:00`); if (h < 22) times.push(`${String(h).padStart(2, '0')}:30`); }
    openForm({
      title: r ? 'Modifica promemoria' : `Nuovo promemoria${dep ? ' · ' + dep.name : ' · tutta la chiesa'}`,
      intro: 'Scegli cosa ricordare e quando. Puoi crearne quanti ne vuoi. Per la disponibilità del mese prossimo, “Quando” indica quanti giorni prima della fine del mese ricordare a chi non l\'ha ancora segnata (es. 10 giorni prima = circa il 20 del mese).',
      fields: [
        { name: 'kind', label: 'Cosa ricordare', type: 'select', required: true, options: kinds.map((k) => ({ v: k[0], l: k[1] })) },
        { name: 'days_before', label: 'Quando', type: 'select', required: true, options: RULE_DAYS.map((x) => ({ v: String(x[0]), l: x[1] })) },
        { name: 'at_time', label: 'A che ora', type: 'select', required: true, options: times.map((t) => ({ v: t, l: t })) },
        { name: 'only_unanswered', label: 'Per gli eventi con presenza richiesta', type: 'select', required: true,
          options: [{ v: 'no', l: 'Ricordalo a tutti' }, { v: 'yes', l: 'Solo a chi non ha ancora risposto' }] },
        { name: 'message', label: 'Messaggio in più (facoltativo)', type: 'textarea', hint: 'Per esempio: "Porta la divisa" o "Arrivo alle 8:45".' }
      ],
      values: r ? { kind: r.kind, days_before: String(r.days_before), at_time: hhmm(r.at_time), only_unanswered: r.only_unanswered ? 'yes' : 'no', message: r.message || '' }
        : { kind: kinds[0][0], days_before: '1', at_time: '18:00', only_unanswered: 'no', message: '' },
      onSubmit: async (f) => {
        const row = { kind: f.kind, days_before: parseInt(f.days_before, 10), at_time: f.at_time,
          only_unanswered: f.only_unanswered === 'yes', message: (f.message || '').trim() };
        if (r) await run(db.from('reminder_rules').update(row).eq('id', r.id));
        else await run(db.from('reminder_rules').insert(Object.assign({ department_id: deptId || null, enabled: true }, row)));
        await refresh();
        toast('Promemoria salvato.');
      }
    });
  }

  // Vista del pastore: tutto il mese della chiesa in un colpo d'occhio
  function viewChurch() {
    const mk = S.ui.month, days = {};
    const add = (day, o) => (days[day] = days[day] || []).push(o);
    S.events.filter((e) => monthKey(new Date(e.starts_at)) === mk).forEach((e) => add(ymd(new Date(e.starts_at)), {
      t: ts(e.starts_at), h: `<a class="card linkcard" href="#/events"><h3>📅 ${esc(e.title)}</h3><div class="meta">${fmtT(e.starts_at)} · ${esc(e.department_id ? deptName(e.department_id) : 'Tutta la chiesa')}${e.requires_presence ? ' · presenza richiesta' : ''}</div></a>` }));
    S.shifts.filter((x) => monthKey(new Date(x.starts_at)) === mk).forEach((x) => { const draft = !isPublished(x);
      const need = rolesOf(x.department_id).reduce((n, r) => n + r.needed, 0);
      const as = S.assigns.filter((a) => a.shift_id === x.id && a.status !== 'declined');
      const g = gaps(x);
      add(shiftDay(x), { t: ts(x.starts_at), h: `<a class="card linkcard ${g.length ? 'warn' : ''}" href="#/dept/${x.department_id}/turni"><h3>⛪ ${esc(deptName(x.department_id))}${draft ? ' <span class="chip pending">bozza</span>' : ''}</h3>
        <div class="meta">${fmtT(x.starts_at)} · ${need ? `${Math.min(as.length, need)}/${need} posti coperti` : `${as.length} persone`}${g.length ? ' · mancano: ' + esc(g.join(', ')) : ''}</div></a>` });
    });
    S.depts.filter((d) => d.uses_shifts === false).forEach((d) => {
      const dw = deptDow(d), [y, m] = [+mk.slice(0, 4), +mk.slice(5) - 1];
      sundaysOf(y, m, dw).forEach((day) => add(day, { t: 0, h: `<a class="card linkcard" href="#/dept/${d.id}/turni"><h3>👥 ${esc(d.meeting_title || 'Riunione')}</h3><div class="meta">${esc(d.name)} · ore ${esc(d.meeting_time || '')}</div></a>` }));
    });
    const keys = Object.keys(days).sort();
    return `<div class="cal-head"><button class="ghost small" data-act="setMonth" data-delta="-1">‹</button>
        <h1>${esc(monthTitle(mk))}</h1><button class="ghost small" data-act="setMonth" data-delta="1">›</button></div>
      ${keys.length ? keys.map((k) => `<h2 style="font-size:.95rem;color:var(--muted)">${esc(dayLabel(k))}</h2>${days[k].sort((a, b) => a.t - b.t).map((o) => o.h).join('')}`).join('')
        : '<div class="empty">Niente in programma in questo mese.</div>'}
      <h2 style="margin-top:24px">Promemoria della chiesa</h2>
      <p class="meta" style="margin:-4px 0 8px">Qui scegli i promemoria per gli eventi di tutta la chiesa. Per turni, eventi e riunioni di un dipartimento apri il dipartimento → Promemoria.</p>
      ${remindersPanel(null)}`;
  }

  function viewEvents() {
    const now = Date.now();
    const evs = S.events.filter((e) => canSee(e.department_id) && ts(e.starts_at) >= now);
    const led = S.depts.filter((d) => isLeader(d.id));
    return `<h2>Prossimi eventi ${led.length ? '<button class="add" data-act="addEventAny">+ Evento</button>' : ''}</h2>
      ${evs.length ? evs.map((e) => eventCard(e, true)).join('') : '<div class="empty">Nessun evento in programma.</div>'}`;
  }

  function viewNotifs() {
    const n = unread(), now = Date.now();
    const card = (x) => `<div class="card notif ${x.read ? '' : 'unread'}" data-act="openNotif" data-id="${x.id}" data-link="${esc(x.link)}">
        <div class="row"><span class="nico">${KIND_ICON[x.kind] || '🔔'}</span><div class="grow"><h3>${esc(x.title)}</h3>
        <div class="meta">${fmtDT(x.created_at)}</div></div><button class="ghost small" data-act="delNotif" data-id="${x.id}" aria-label="Cancella">✕</button></div>${x.body ? `<p>${esc(x.body)}</p>` : ''}</div>`;
    const groups = [['Nuove', S.notifs.filter((x) => !x.read)],
      ['Questa settimana', S.notifs.filter((x) => x.read && ts(x.created_at) >= now - 7 * 86400e3)],
      ['Più vecchie', S.notifs.filter((x) => x.read && ts(x.created_at) < now - 7 * 86400e3)]];
    const hasRead = S.notifs.some((x) => x.read);
    return `<h2>Notifiche</h2>
      <div class="row" style="margin-bottom:6px">${n ? '<button class="ghost small" data-act="readAll">Segna tutte lette</button>' : ''}
      ${hasRead ? '<button class="ghost small" data-act="clearRead">Cancella le lette</button>' : ''}</div>
      <p class="meta" style="margin:0 0 6px">Le notifiche lette si cancellano da sole dopo 14 giorni.</p>
      ${S.notifs.length ? groups.filter((g) => g[1].length).map((g) => `<h2 style="font-size:.95rem;color:var(--muted)">${g[0]}</h2>${g[1].map(card).join('')}`).join('')
        : '<div class="empty">Nessuna notifica.</div>'}`;
  }

  function peopleListHtml() {
    const q = S.ui.q.trim().toLowerCase();
    const fd = S.ui.pd || '';
    const list = S.profiles.filter((p) => !q || (p.full_name + ' ' + p.email).toLowerCase().indexOf(q) >= 0)
      .filter((p) => !fd || (fd === '_none' ? !S.members.some((m) => m.user_id === p.id)
        : fd === '_lead' ? S.members.some((m) => m.user_id === p.id && m.role === 'leader')
        : S.members.some((m) => m.user_id === p.id && m.department_id === fd)))
      .sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email));
    if (!list.length) return '<div class="empty">Nessuna persona trovata.</div>';
    return list.map((p) => {
      const ms = S.members.filter((m) => m.user_id === p.id);
      return `<div class="card"><div class="row"><div class="grow"><h3>${esc(p.full_name || p.email)}
        ${p.role === 'pastor' ? '<span class="chip leader">Pastore</span>' : ''}</h3>
        <div class="meta">${esc(p.email)}${p.phone ? ' · <a href="tel:' + esc(p.phone.replace(/\s+/g, '')) + '">' + esc(p.phone) + '</a>' : ''}</div></div></div>
        <div style="margin-top:6px">${ms.length ? ms.map((m) => `<span class="chip ${m.role === 'leader' ? 'leader' : ''}">${esc(deptName(m.department_id))}${memRoles(m).length ? ' · ' + esc(memRoles(m).map((r) => roleById(r).name).join(', ')) : ''}</span>`).join('')
          : '<span class="meta">In nessun dipartimento</span>'}</div>
        <div class="row" style="margin-top:10px"><button class="ghost small" data-act="personAddDept" data-user="${p.id}">+ Dipartimento</button>
        ${p.role !== 'pastor' ? `<button class="ghost small" data-act="makeLeader" data-user="${p.id}">Rendi responsabile</button>` : ''}</div></div>`;
    }).join('');
  }

  function viewPeople() {
    if (!isPastor()) return '<div class="empty">Questa pagina è per i pastori.</div>';
    const pend = S.profiles.filter((p) => p.approved === false && p.role !== 'pastor');
    return `<a class="back" href="#/dept">← Dipartimenti</a>
      ${pend.length ? `<h2>Da approvare <span class="count">${pend.length}</span></h2>
        <p class="meta" style="margin:0 0 6px">Si sono iscritte da poco. Finché non le approvi non vedono nulla.</p>
        ${pend.map((p) => `<div class="card"><h3>${esc(p.full_name || p.email)}</h3><div class="meta">${esc(p.email)}</div>
          <div class="row" style="margin-top:8px"><button class="small" data-act="approve" data-user="${p.id}">Approva</button></div></div>`).join('')}` : ''}
      <h2>Tutte le persone <span class="count">${S.profiles.length}</span></h2>
      <label>Cerca<input id="peopleQ" type="search" value="${esc(S.ui.q)}" placeholder="Nome o email"></label>
      <label>Mostra<select id="peopleD"><option value="">Tutte le persone</option>
        <option value="_lead"${S.ui.pd === '_lead' ? ' selected' : ''}>Solo responsabili</option>
        <option value="_none"${S.ui.pd === '_none' ? ' selected' : ''}>Senza dipartimento</option>
        ${S.depts.map((d) => `<option value="${d.id}"${S.ui.pd === d.id ? ' selected' : ''}>${esc(d.name)}</option>`).join('')}</select></label>
      <div id="peopleList">${peopleListHtml()}</div>
      <h2 style="margin-top:24px">Copia di sicurezza</h2>
      <p class="meta" style="margin:0 0 8px">Scarica i dati della chiesa (persone, dipartimenti, turni, eventi, avvisi) e conservali in un posto sicuro: contengono dati personali. Fallo una volta al mese.${lastBackupTxt()}</p>
      <div class="row"><button class="ghost" data-act="backupAll">⬇ Copia completa</button>
      <button class="ghost" data-act="exportPeople">⬇ Elenco persone (Excel)</button></div>`;
  }

  const lastBackup = () => { try { return parseInt(localStorage.getItem('adm_last_backup') || '0', 10); } catch (e) { return 0; } };
  const lastBackupTxt = () => (lastBackup() ? ` Ultima copia scaricata da questo dispositivo: ${new Date(lastBackup()).toLocaleDateString('it-IT')}.` : '');
  const backupDue = () => Date.now() - lastBackup() > 30 * 86400e3;

  function saveFile(name, text, type) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  // Aggiungi al calendario del telefono: file .ics (funziona su Android e iPhone)
  function downloadIcs(o) {
    const fmt = (d) => d.toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const escI = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const start = new Date(o.start), end = new Date(start.getTime() + (o.minutes || 120) * 60000);
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//ADM Sabaoth//Dipartimenti//IT', 'BEGIN:VEVENT',
      'UID:' + o.uid + '@adm-sabaoth', 'DTSTAMP:' + fmt(new Date()), 'DTSTART:' + fmt(start), 'DTEND:' + fmt(end),
      'SUMMARY:' + escI(o.title), o.desc ? 'DESCRIPTION:' + escI(o.desc) : '', o.location ? 'LOCATION:' + escI(o.location) : '',
      'END:VEVENT', 'END:VCALENDAR'].filter(Boolean).join('\r\n');
    saveFile((o.file || 'evento-adm') + '.ics', ics, 'text/calendar;charset=utf-8');
    toast('Apri il file scaricato per aggiungerlo al calendario 📅');
  }
  const calBtn = (act, id) => `<button class="ghost small" data-act="${act}" data-id="${id}">📅 Calendario</button>`;
  const csvLine = (r) => r.map((c) => '"' + String(c == null ? '' : c).replace(/"/g, '""') + '"').join(';');

  function newPasswordForm() {
    openForm({
      title: 'Scegli una nuova password', intro: 'Almeno 6 caratteri.',
      fields: [{ name: 'password', label: 'Nuova password', type: 'password', required: true }],
      onSubmit: async (f) => {
        if ((f.password || '').length < 6) throw new Error('La password deve avere almeno 6 caratteri.');
        const r = await db.auth.updateUser({ password: f.password });
        if (r.error) throw r.error;
        toast('Password cambiata.');
      }
    });
  }

  // Avviso per il pastore in Home: iscritti da approvare e copia di sicurezza
  function pastorTodo() {
    if (!isPastor()) return '';
    const pend = S.profiles.filter((p) => p.approved === false && p.role !== 'pastor').length;
    let h = '';
    if (pend) h += `<a class="card linkcard" href="#/people" style="border-color:var(--accent)"><h3>🆕 ${pend} ${pend === 1 ? 'persona aspetta' : 'persone aspettano'} la tua approvazione</h3><div class="meta">Tocca per approvare</div></a>`;
    if (backupDue()) h += `<a class="card linkcard" href="#/people"><h3>💾 Copia di sicurezza</h3><div class="meta">${lastBackup() ? 'Sono passati più di 30 giorni dall\'ultima copia scaricata da qui.' : 'Non hai ancora scaricato nessuna copia dei dati.'} Tocca per scaricarla.</div></a>`;
    return h;
  }

  // ---------- notifiche sul telefono (push) ----------
  const VAPID = (window.APP_CONFIG && window.APP_CONFIG.VAPID_PUBLIC_KEY) || '';
  const pushOk = () => !DEMO && !!VAPID && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = () => (window.matchMedia && matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

  function pushCard() {
    if (DEMO || !VAPID) return '';
    let body;
    if (!pushOk()) {
      body = isIOS() && !standalone()
        ? '<p>Su iPhone le notifiche arrivano solo se installi l\'app: tocca <b>Condividi</b> in Safari → <b>Aggiungi a schermata Home</b>, poi aprila da lì e torna qui.</p>'
        : '<p>Questo telefono o browser non supporta le notifiche sul telefono.</p>';
    } else if (typeof Notification !== 'undefined' && Notification.permission === 'denied') {
      body = '<p>Hai bloccato le notifiche per questo sito. Riattivale dalle impostazioni del browser o del telefono, poi torna qui.</p>';
    } else {
      body = `<p>${isPastor() ? 'Ricevi sul telefono l\'avviso quando qualcuno si registra e aspetta la tua approvazione.' : 'Ricevi turni, avvisi e promemoria sul telefono anche con l\'app chiusa.'}</p>
        <div class="row" id="pushRow"><button class="small" data-act="pushOn">Attiva su questo telefono</button>
        <button class="ghost small" data-act="pushTest" hidden>Invia una prova</button>
        <button class="ghost small" data-act="pushOff" hidden>Disattiva</button></div>
        <div class="meta" id="pushState"></div>
        ${pushHelp()}`;
      setTimeout(pushRefreshUi, 0);
    }
    return `<div class="card"><h3>🔔 Notifiche sul telefono</h3>${body}</div>`;
  }

  async function pushSub() {
    const reg = await navigator.serviceWorker.getRegistration();
    return reg ? reg.pushManager.getSubscription() : null;
  }
  // Se su questo telefono le notifiche erano attive per un ALTRO account, staccale:
  // altrimenti continuano ad arrivare le sue anche dopo il cambio account.
  async function pushReconcile() {
    try {
      if (!S.me || !('serviceWorker' in navigator)) return;
      const sub = await pushSub();
      if (!sub) return;
      const r = await db.from('push_subscriptions').select('endpoint').eq('endpoint', sub.endpoint);
      if (r && r.data && r.data.length) return; // è già di questo account
      try { await db.rpc('delete_push', { e: sub.endpoint }); } catch (e) {}
      await sub.unsubscribe();
    } catch (e) { /* ignora */ }
  }
  async function pushRefreshUi() {
    const st = $('#pushState'); if (!st) return;
    let on = false;
    try { on = !!(await pushSub()) && Notification.permission === 'granted'; } catch (e) { /* ignora */ }
    const [bOn, bOff, bTest] = [$('[data-act=pushOn]'), $('[data-act=pushOff]'), $('[data-act=pushTest]')];
    if (bOn) bOn.hidden = on; if (bOff) bOff.hidden = !on; if (bTest) bTest.hidden = !on;
    st.textContent = on ? '✅ Attive su questo telefono.' : '';
  }
  const b64ToBytes = (b) => {
    const p = (b + '='.repeat((4 - b.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(p), (c) => c.charCodeAt(0));
  };

  // Guida per far comparire la notifica come popup sullo schermo, telefono per telefono
  function pushHelp() {
    const li = (arr) => '<ol class="helplist">' + arr.map((x) => `<li>${x}</li>`).join('') + '</ol>';
    const box = (t, body, open) => `<details class="helpbox"${open ? ' open' : ''}><summary>${t}</summary>${body}</details>`;
    return `<div class="helpwrap"><h3 style="margin:12px 0 4px">Non vedo il popup sullo schermo</h3>
      <p class="meta">La notifica arriva, ma il telefono decide se mostrarla come popup. Scegli il tuo telefono:</p>
      ${box('📱 Samsung (Galaxy, tablet Tab)', li([
        'Tieni premuta l\'icona dell\'app sulla schermata Home.',
        'Tocca <b>Impostazioni sito → Notifiche → Categorie di notifiche → Generali</b>.',
        'Attiva <b>Mostra come pop-up</b> e <b>Vibrazione</b>: così la notifica compare sullo schermo come quelle delle altre app.',
        'Se non trovi queste voci: <b>Impostazioni → Notifiche → Impostazioni avanzate</b> e attiva <b>Gestisci categorie di notifiche per ogni app</b>, poi ripeti.',
        'Controlla anche che <b>Non disturbare</b> sia spento.']))}
      ${box('📱 Xiaomi / Redmi / POCO (HyperOS, MIUI)', li([
        'Apri <b>Impostazioni → Notifiche e barra di stato → Notifiche delle app</b> e scegli l\'app installata (o <b>Chrome</b>, se la usi dal browser).',
        'Nelle impostazioni dell\'app scorri in basso fino a <b>Categorie di notifiche</b> e tocca <b>Generali</b>.',
        'Attiva <b>Notifiche a comparsa</b> e <b>Vibrazione</b> (e, se c\'è, anche <b>Schermata di blocco</b> e <b>Suono</b>).',
        'Apri <b>Impostazioni → App → Gestisci app → Chrome → Risparmio batteria</b> e scegli <b>Nessuna restrizione</b>.',
        'Attiva <b>Avvio automatico</b> (<b>Impostazioni → App → Autorizzazioni → Avvio automatico</b>) per Chrome e per l\'app.',
        'Nelle app recenti tieni premuta la scheda e tocca il <b>lucchetto</b>, così il telefono non la chiude.']))}
      ${box('📱 Google Pixel, Motorola, Nokia e Android quasi puro', li([
        'Tieni premuta la notifica ricevuta e tocca <b>Impostazioni</b> (o l\'icona ⚙️), oppure vai in <b>Impostazioni → Notifiche → Notifiche delle app</b> e scegli l\'app.',
        'Tocca la categoria del sito.',
        'Scegli <b>Avviso</b> (non "Silenzioso") e attiva <b>Mostra sullo schermo</b> / <b>Popup sullo schermo</b>.',
        'Controlla che <b>Non disturbare</b> sia spento.']))}
      ${box('📱 OPPO, Realme, OnePlus (ColorOS, OxygenOS)', li([
        'Apri <b>Impostazioni → Notifiche e centro di controllo → Gestione notifiche</b> (il nome cambia: puoi cercare "notifiche" nella barra di ricerca di Impostazioni) e scegli l\'app.',
        'Attiva <b>Consenti notifiche</b>, <b>Banner</b> (o "Popup") e <b>Schermata di blocco</b>.',
        'Apri <b>Impostazioni → Batteria → Altre impostazioni batteria → Ottimizza uso batteria</b> (o "Consumo batteria app") → scegli Chrome e l\'app → <b>Non ottimizzare</b> / <b>Consenti attività in background</b>.',
        'Controlla l\'<b>Avvio automatico</b> dell\'app, se presente.']))}
      ${box('📱 iPhone', li([
        'L\'app deve essere aggiunta alla schermata Home (Safari → Condividi → <b>Aggiungi a schermata Home</b>) e aperta da lì.',
        'Apri <b>Impostazioni → Notifiche</b> e scegli l\'app.',
        'Attiva <b>Consenti notifiche</b> e spunta <b>Schermata di blocco</b>, <b>Centro notifiche</b> e <b>Banner</b>.',
        'Come stile banner scegli <b>Persistente</b>, così resta sullo schermo finché la tocchi.',
        'Controlla che le <b>Modalità di concentrazione</b> / <b>Non disturbare</b> siano spente.']))}
      ${box('📱 Huawei / Honor senza servizi Google', '<p class="meta">Su questi telefoni le notifiche push del sito possono non arrivare affatto, perché dipendono dai servizi Google. In quel caso le notifiche restano visibili aprendo l\'app.</p>')}
      <p class="meta">I nomi dei menu cambiano un po\' da modello a modello: se non trovi una voce, cerca "notifiche" nella barra di ricerca di Impostazioni.</p></div>`;
  }

  function viewMe() {
    const m = S.members.filter((x) => x.user_id === S.me.id);
    const role = isPastor() ? 'Pastore' : (m.some((x) => x.role === 'leader') ? 'Responsabile' : 'Membro');
    return `<div class="hello"><h1>${esc(S.me.full_name || 'Il mio profilo')}</h1><p>${esc(S.me.email)}</p></div>
      <div class="card"><div class="meta">Ruolo</div><h3>${role}</h3>
        <div class="meta" style="margin-top:10px">Telefono</div><h3>${esc(S.me.phone || '—')}</h3>
        <div class="row" style="margin-top:12px"><button class="ghost small" data-act="editProfile">Modifica dati</button>
        <button class="ghost small" data-act="changePw">Cambia password</button></div></div>
      ${themeCard()}
      ${pushCard()}
      <h2>I miei dipartimenti</h2>
      ${m.length ? m.map((x) => `<a class="card linkcard" href="#/dept/${x.department_id}/turni"><div class="row">
        <h3 class="grow">${esc(deptName(x.department_id))}</h3>
        <span class="chip ${x.role === 'leader' ? 'leader' : ''}">${x.role === 'leader' ? 'Responsabile' : 'Membro'}</span></div>
        ${memRoles(x).length ? `<div class="meta">${esc(memRoles(x).map((r) => roleById(r).name).join(', '))}</div>` : ''}</a>`).join('')
        : '<div class="empty">Non fai ancora parte di nessun dipartimento.</div>'}
      <div class="row" style="margin-top:20px"><button class="ghost" data-act="logout">Esci</button>
      ${DEMO ? '<button class="ghost" data-act="demoReset">Ripristina dati demo</button>' : ''}</div>`;
  }

  // ---------- disponibilità e calendario ----------
  function viewAvail(param) {
    if (!myShiftDeptIds().length) {
      return `<h2>Calendario</h2><div class="card"><p>I dipartimenti di cui fai parte non hanno turni, quindi non serve segnare la disponibilità. Se c'è un evento che richiede la presenza, ti comparirà nella Home e potrai rispondere "Ci sono / Non posso".</p></div>`;
    }
    const now = new Date();
    let y = now.getFullYear(), m = now.getMonth();
    if (param && /^\d{4}-\d{2}$/.test(param)) { y = +param.slice(0, 4); m = +param.slice(5) - 1; }
    const first = new Date(y, m, 1);
    const mk = monthKey(first), today = ymd(now);

    const duty = {};
    S.assigns.filter((a) => a.user_id === S.me.id && a.status !== 'declined').forEach((a) => {
      const s = S.shifts.find((x) => x.id === a.shift_id);
      if (s && isPublished(s)) (duty[shiftDay(s)] = duty[shiftDay(s)] || []).push({ s, a });
    });

    let cells = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'].map((d) => `<div class="dow">${d}</div>`).join('');
    cells += '<div></div>'.repeat((first.getDay() + 6) % 7);
    const nDays = new Date(y, m + 1, 0).getDate();
    for (let d = 1; d <= nDays; d++) {
      const dt = new Date(y, m, d), s = ymd(dt);
      if (myDows().indexOf(dt.getDay()) < 0) { cells += `<div class="cal-day">${d}</div>`; continue; }
      const cls = ['cal-day', 'sun', hasAvail(S.me.id, s) ? 'free' : '', duty[s] ? 'duty' : ''].join(' ');
      cells += `<button class="${cls}" data-act="toggleAvail" data-day="${s}" ${s < today ? 'disabled' : ''}
        aria-pressed="${hasAvail(S.me.id, s)}" title="${esc(dayLabel(s))}">${d}</button>`;
    }
    const suns = myDays(y, m);
    const freeN = suns.filter((s) => hasAvail(S.me.id, s)).length;
    const myDuty = Object.keys(duty).filter((k) => k.startsWith(mk)).sort();

    return `<div class="cal-head"><a href="#/avail/${shiftMonth(mk, -1)}">‹</a><h1>${esc(monthTitle(mk))}</h1>
        <a href="#/avail/${shiftMonth(mk, 1)}">›</a></div>
      <p class="meta" style="margin:0 0 12px">Tocca i giorni evidenziati (${esc(daysWord())}) in cui sei libero per servire. Si salvano subito.</p>
      <div class="cal">${cells}</div>
      <div class="legend"><span><i style="background:var(--accent)"></i>Libero</span>
        <span><i style="background:var(--card);border:1px solid var(--line)"></i>Non indicato</span>
        <span><i style="background:var(--ok);border-radius:50%"></i>Hai un turno</span></div>
      <div class="row"><span class="meta grow">${freeN} su ${suns.length} giorni segnati</span>
        <button class="ghost small" data-act="markMonth" data-month="${mk}">Tutte libere</button>
        <button class="ghost small" data-act="clearMonth" data-month="${mk}">Svuota</button></div>
      <h2>I miei turni del mese</h2>
      ${myDuty.length ? myDuty.map((k) => duty[k].map((x) => {
        const r = roleById(x.a.role_id);
        return `<div class="card"><h3>${esc(dayLabel(k))}</h3>
        <div class="meta">${esc(deptName(x.s.department_id))}${r ? ' · <b>' + esc(r.name) + '</b>' : ''} · ore ${fmtT(x.s.starts_at)}${r && r.call_time ? ' · arrivo ' + esc(r.call_time) : ''}</div>
        <div class="row" style="margin-top:8px">${calBtn('calShift', x.s.id)}</div></div>`;
      }).join('')).join('') : '<div class="empty">Nessun turno assegnato in questo mese.</div>'}`;
  }

  // Compone le domeniche del mese: per ogni ruolo sceglie chi è libero e ha quel ruolo,
  // bilancia il carico e non mette mai la stessa persona in due turni lo stesso giorno
  // (anche in altri dipartimenti).
  async function generateMonth(deptId, f) {
    const [y, mo] = f.month.split('-').map(Number);
    const today = ymd(new Date());
    const dow = deptDow(deptById(deptId));
    const sundays = sundaysOf(y, mo - 1, dow).filter((s) => s >= today);
    if (!sundays.length) throw new Error(`Questo mese non ha più ${DOW_PL[dow]} da pianificare.`);

    // Ordine casuale a ogni generazione: a parità di turni fatti, la scelta cambia ogni volta
    const shuffle = (a) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const mems = shuffle(S.members.filter((x) => x.department_id === deptId));
    const roles = rolesOf(deptId);
    let slots;
    if (roles.length) {
      if (!mems.some((m) => memRoles(m).length)) throw new Error('Prima assegna i ruoli alle persone (scheda Persone).');
      slots = roles.map((r) => ({ id: r.id, name: r.name, min: r.needed, max: Math.max(r.max_count || 1, r.needed) }));
    } else {
      const n = parseInt(f.count, 10);
      // numero indicato: quel numero di persone; vuoto o 0: tutte le persone libere quel giorno
      slots = n > 0 ? [{ id: null, name: 'Presenti', min: n, max: n }] : [{ id: null, name: 'Presenti', min: 0, max: 999 }];
    }
    const useMax = f.fill === 'max' || !roles.length;
    // Limite mensile per persona nel dipartimento: 1 volta (2 solo se manca gente); 0 = nessun limite
    const depL = deptById(deptId) || {};
    const L = depL.monthly_limit == null ? 1 : parseInt(depL.monthly_limit, 10);
    const cap = L > 0 ? L : Infinity, hard = L > 0 ? L + 1 : Infinity;
    const can = (m, r) => !r.id || (m.roles || []).indexOf(r.id) >= 0;

    const load = {}, total = {};
    mems.forEach((m) => { load[m.user_id] = 0; total[m.user_id] = 0; });
    S.assigns.forEach((a) => {
      const s = S.shifts.find((x) => x.id === a.shift_id);
      if (!s || s.department_id !== deptId || total[a.user_id] == null || a.status === 'declined') return;
      total[a.user_id]++;
      if (monthKey(new Date(s.starts_at)) === f.month) load[a.user_id]++;
    });

    const newShifts = [], newAssigns = [], report = [], perUser = {};
    for (const day of sundays) {
      if (S.shifts.some((s) => s.department_id === deptId && shiftDay(s) === day)) { report.push({ day, skip: true }); continue; }
      const r = await run(db.rpc('busy_users', { d: day }));
      const busy = new Set((r.data || []).map((x) => x.user_id));
      const used = new Set(), got = {};
      slots.forEach((sl) => { got[sl.id] = []; });
      const pool = (sl, lim) => mems.filter((m) => can(m, sl) && hasAvail(m.user_id, day) && !busy.has(m.user_id)
        && !used.has(m.user_id) && load[m.user_id] < lim);
      const pick = (sl, n, lim) => {
        const c = shuffle(pool(sl, lim)).sort((a, b) => load[a.user_id] - load[b.user_id] || total[a.user_id] - total[b.user_id]).slice(0, n);
        c.forEach((m) => { used.add(m.user_id); got[sl.id].push(m.user_id); load[m.user_id]++; total[m.user_id]++; });
      };
      // 1) ognuno al massimo 'cap' volte nel mese, 2) se manca gente fino a 'hard' volte, 3) i posti extra solo entro 'cap'
      shuffle(slots.slice()).sort((a, b) => pool(a, cap).length - pool(b, cap).length).forEach((sl) => pick(sl, sl.min, cap));
      slots.forEach((sl) => { const miss = sl.min - got[sl.id].length; if (miss > 0) pick(sl, miss, hard); });
      if (useMax) slots.forEach((sl) => { if (sl.max > sl.min) pick(sl, sl.max - got[sl.id].length, cap); });

      const id = newId();
      newShifts.push({ id, department_id: deptId, title: f.title.trim() || 'Turno', notes: '', published: false,
        starts_at: new Date(`${day}T${f.time || '10:30'}`).toISOString() });
      slots.forEach((sl) => got[sl.id].forEach((u) => {
        newAssigns.push({ shift_id: id, user_id: u, role_id: sl.id, status: 'pending' });
        (perUser[u] = perUser[u] || []).push(`${dayLabel(day)} · ${sl.name}`);
      }));
      report.push({ day, rows: slots.map((sl) => ({ name: sl.name, names: got[sl.id].map((u) => nameOf(u)), missing: sl.min - got[sl.id].length })) });
    }
    if (newShifts.length) {
      await run(db.from('shifts').insert(newShifts));
      if (newAssigns.length) await run(db.from('shift_assignments').insert(newAssigns));
    }
    // Bozza: nessuna notifica parte ora. Le notifiche partono solo con "Pubblica il mese".
    report.draft = true;
    report.noAvail = mems.filter((m) => !sundays.some((day) => hasAvail(m.user_id, day))).map((m) => nameOf(m.user_id));
    report.twice = L > 0 ? mems.filter((m) => load[m.user_id] > L).map((m) => nameOf(m.user_id)) : [];
    await refresh();
    return report;
  }

  function reportHtml(report) {
    const missing = report.reduce((n, r) => n + (r.rows ? r.rows.reduce((k, x) => k + Math.max(0, x.missing), 0) : 0), 0);
    return (missing ? `<div class="banner">Ci sono ${missing} posti scoperti: li trovi evidenziati nei turni e in "Da sistemare" in Home.</div>`
      : '<div class="banner ok">Tutti i posti sono coperti.</div>')
      + report.map((r) => r.skip
        ? `<div class="card"><h3>${esc(dayLabel(r.day))}</h3><div class="meta">Turno già presente: non modificato.</div></div>`
        : `<div class="card"><h3>${esc(dayLabel(r.day))}</h3>${r.rows.map((x) => `<div class="rep-row"><b>${esc(x.name)}</b>
          <span>${x.names.map((n) => `<span class="chip">${esc(n)}</span>`).join('')}${x.missing > 0 || !x.names.length
            ? `<span class="chip declined">${x.names.length ? 'manca ' + x.missing : (x.missing > 0 ? 'scoperto' : 'nessuno disponibile')}</span>` : ''}</span></div>`).join('')}</div>`).join('')
      + (report.twice && report.twice.length
        ? `<div class="banner">Hanno più di un turno nel mese (perché mancava gente): ${esc(report.twice.join(', '))}.</div>` : '')
      + (report.noAvail && report.noAvail.length
        ? `<div class="banner">Non hanno segnato nessuna disponibilità in questo mese: ${esc(report.noAvail.join(', '))}. Potresti ricordarglielo prima di pubblicare.</div>` : '')
      + '<p class="meta">Questa è una <b>bozza</b>: i membri non la vedono e nessuno ha ricevuto notifiche. Correggi i nomi nella scheda Turni, poi premi <b>“Pubblica il mese”</b>: solo allora ogni persona riceve una sola notifica con i suoi turni.</p>';
  }

  const isPending = () => !!S.me && S.me.approved === false && S.me.role !== 'pastor';

  function renderPending() {
    $('#app').innerHTML = `<div class="auth"><h1>ADM Sabaoth</h1><p class="sub">Iscrizione ricevuta ✅</p>
      <p>Ciao ${esc((S.me.full_name || '').split(' ')[0])}! Un pastore deve confermare la tua iscrizione prima che tu possa entrare. Appena succede, riapri l'app e premi il pulsante qui sotto.</p>
      <button class="full" data-act="recheck">Ho già l'approvazione, entra</button>
      <button class="full ghost" data-act="logout" style="margin-top:8px">Esci</button></div>`;
  }

  function render() {
    if (!S.me) return;
    if (isPending()) return renderPending();
    const parts = getHash().split('/');
    const page = parts[1] || 'home', id = parts[2];
    let html, tab;
    if (page === 'dept' && id) { html = viewDept(id, parts[3]); tab = 'dept'; }
    else if (page === 'dept') { html = viewDepts(); tab = 'dept'; }
    else if (page === 'people') { html = viewPeople(); tab = 'dept'; }
    else if (page === 'church' && isPastor()) { html = viewChurch(); tab = 'church'; }
    else if (page === 'avail' && !isPastor()) { html = viewAvail(id); tab = 'avail'; }
    else if (page === 'events') { html = viewEvents(); tab = 'events'; }
    else if (page === 'notifs') { html = viewNotifs(); tab = ''; }
    else if (page === 'me') { html = viewMe(); tab = 'me'; }
    else { html = viewHome(); tab = 'home'; }
    $('#app').innerHTML = shell(html, tab);
  }

  // Avvisi del pastore non ancora letti: compaiono all'ingresso UNO ALLA VOLTA.
  // Solo dopo aver spuntato "Ho letto" su uno compare il successivo.
  function popPastor() {
    if (S.ui.popDone) return;
    S.ui.popDone = true;
    if (isPastor()) return;
    const list = S.notifs.filter((n) => !n.read && n.kind === 'church')
      .sort((a, b) => ts(a.created_at) - ts(b.created_at));
    if (!list.length) return;
    const dlg = $('#dlg');
    const show = (i) => {
      const n = list[i];
      dlg.innerHTML = `<div class="pastor-tag">📣 Dal Pastore${list.length > 1 ? ` · avviso ${i + 1} di ${list.length}` : ''}</div>
        <h3 style="margin-top:10px">${esc(n.title)}</h3>${n.body ? `<p class="popbody">${esc(n.body)}</p>` : ''}
        <div class="row" style="margin-top:14px"><button data-close>Ho letto</button></div>`;
      dlg.querySelector('[data-close]').onclick = async () => {
        dlg.close();
        await markRead([n.id]);
        if (i + 1 < list.length) setTimeout(() => show(i + 1), 250);
        else render();
      };
      dlg.showModal();
    };
    show(0);
  }

  // ---------- autenticazione ----------
  function renderAuth(mode) {
    mode = mode || 'login';
    S.ui.authMode = mode;
    const reg = mode === 'register';
    $('#app').innerHTML = `<div class="auth"><h1>ADM Sabaoth</h1><p class="sub">Area dipartimenti${reg ? ' · crea il tuo account' : ''}</p>
      <form id="authForm">
        ${reg ? '<label>Nome e cognome<input name="name" required autocomplete="name"></label>' : ''}
        <label>Email<input name="email" type="email" required autocomplete="email"></label>
        <label>Password<input name="password" type="password" required minlength="6" autocomplete="${reg ? 'new-password' : 'current-password'}"></label>
        <button class="full">${reg ? 'Crea account' : 'Accedi'}</button>
      </form>
      ${reg ? '' : '<div class="switch"><a data-act="forgot">Password dimenticata?</a></div>'}
      <div class="switch">${reg ? 'Hai già un account? <a data-act="authmode" data-mode="login">Accedi</a>'
        : 'Prima volta? <a data-act="authmode" data-mode="register">Registrati</a>'}</div>
      <div style="margin-top:26px"><div class="meta">🎨 Stile dell'app — scegli i tuoi colori</div>${themePicker()}</div>
      ${DEMO ? `<div class="demo"><p><b>Demo</b> · entra con un account di prova:</p><div class="row">
        <button class="ghost small" data-act="demoLogin" data-email="pastore@demo.it">Pastore</button>
        <button class="ghost small" data-act="demoLogin" data-email="responsabile@demo.it">Responsabile Worship</button>
        <button class="ghost small" data-act="demoLogin" data-email="membro@demo.it">Membro</button></div></div>` : ''}</div>`;
    $('#authForm').onsubmit = async (e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.target));
      const btn = e.target.querySelector('button');
      btn.disabled = true;
      const r = reg
        ? await db.auth.signUp({ email: f.email, password: f.password, options: { data: { full_name: capName(f.name) } } })
        : await db.auth.signInWithPassword({ email: f.email, password: f.password });
      btn.disabled = false;
      if (r.error) return toast(r.error.message);
      if (reg && r.data && r.data.session) toast('Iscrizione ricevuta: un pastore deve approvarla.');
      if (reg && !(r.data && r.data.session)) {
        toast('Controlla la tua email per confermare l\'account, poi accedi.');
        return renderAuth('login');
      }
      boot();
    };
  }

  // ---------- azioni ----------
  const ACT = {
    setTheme: (d) => {
      if (!THEMES.some((t) => t.id === d.id)) return;
      document.documentElement.dataset.theme = d.id;
      try { localStorage.setItem('adm_theme', d.id); } catch (e) { /* ignora */ }
      const meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute('content', { avorio: '#10233f', notte: '#0a0f1c', oliva: '#2e3a24', bordeaux: '#3d1f26' }[d.id]);
      if (S.me) render(); else renderAuth(S.ui.authMode);
      toast('Stile salvato su questo telefono 🎨');
    },
    authmode: (d) => renderAuth(d.mode),
    recheck: () => boot(),
    changePw: () => newPasswordForm(),
    forgot: () => openForm({
      title: 'Recupera la password', intro: 'Ti mandiamo una email con il link per sceglierne una nuova.',
      fields: [{ name: 'email', label: 'La tua email', type: 'email', required: true }], submit: 'Invia link',
      onSubmit: async (f) => {
        const r = await db.auth.resetPasswordForEmail(f.email.trim(), { redirectTo: location.origin + location.pathname });
        if (r && r.error) throw r.error;
        toast(DEMO ? 'In demo non si inviano email.' : 'Se l\'email è registrata, ti abbiamo mandato il link. Controlla anche lo spam.');
      }
    }),
    approve: async (d) => {
      await run(db.from('profiles').update({ approved: true }).eq('id', d.user));
      await notify([d.user], { kind: 'info', title: 'Iscrizione approvata ✅', body: 'Benvenuto! Un responsabile ti aggiungerà al tuo dipartimento.', link: '#/home' });
      await refresh();
      toast('Approvato.');
    },
    backupAll: () => {
      const data = { esportato_il: new Date().toISOString(), profili: S.profiles, dipartimenti: S.depts, ruoli: S.roles, membri: S.members,
        eventi: S.events, turni: S.shifts, assegnazioni: S.assigns, avvisi: S.news, disponibilita: S.avail, risposte_eventi: S.responses, promemoria: S.rules };
      saveFile(`backup-adm-${ymd(new Date())}.json`, JSON.stringify(data, null, 1), 'application/json');
      try { localStorage.setItem('adm_last_backup', String(Date.now())); } catch (e) { /* ignora */ }
      toast('Copia scaricata. Conservala in un posto sicuro.'); render();
    },
    exportPeople: () => {
      const rows = [['Nome', 'Email', 'Telefono', 'Ruolo', 'Dipartimenti']];
      S.profiles.slice().sort((a, b) => (a.full_name || '').localeCompare(b.full_name || '')).forEach((p) => {
        const ms = S.members.filter((m) => m.user_id === p.id).map((m) => deptName(m.department_id) + (m.role === 'leader' ? ' (resp.)' : ''));
        rows.push([p.full_name, p.email, p.phone, p.role === 'pastor' ? 'Pastore' : '', ms.join(', ')]);
      });
      saveFile(`persone-adm-${ymd(new Date())}.csv`, '\ufeff' + rows.map(csvLine).join('\r\n'), 'text/csv;charset=utf-8');
      toast('File scaricato (si apre con Excel).');
    },
    demoLogin: async (d) => { await db.auth.signInWithPassword({ email: d.email, password: 'demo' }); S.ui.popDone = false; setHash('#/home'); boot(); },
    logout: async () => {
      // Uscendo, questo telefono smette di ricevere le notifiche di questo account
      try { const sub = await pushSub();
        if (sub) { try { await db.from('push_subscriptions').delete().eq('endpoint', sub.endpoint); } catch (e) {}
          await sub.unsubscribe(); } } catch (e) {}
      await db.auth.signOut(); S.me = null; S.user = null; S.ui.popDone = false; setHash(''); renderAuth();
    },
    demoReset: async () => { if (confirm('Ripristinare i dati demo?')) { db.demoReset(); setHash(''); S.me = null; S.ui.popDone = false; boot(); } },
    goPeople: () => setHash('#/people'),
    setMonth: (d) => { S.ui.month = shiftMonth(S.ui.month, +d.delta); render(); },

    // dipartimenti
    addDept: () => deptForm(null),
    editDept: (d) => deptForm(S.depts.find((x) => x.id === d.id)),
    delDept: async (d) => {
      if (!confirm('Eliminare il dipartimento con tutti i suoi turni, eventi e avvisi?')) return;
      await run(db.from('departments').delete().eq('id', d.id));
      setHash('#/dept'); await refresh();
    },

    // avvisi
    addNews: (d) => openForm({
      title: d.dept ? `Avviso · ${deptName(d.dept)}` : 'Avviso per tutta la chiesa',
      intro: d.dept ? 'Lo riceveranno tutte le persone del dipartimento.' : 'Comparirà subito in evidenza a tutti appena entrano nell\'app.',
      fields: [{ name: 'title', label: 'Titolo', required: true }, { name: 'body', label: 'Messaggio', type: 'textarea' }],
      submit: 'Pubblica',
      onSubmit: async (f) => {
        await postNews(d.dept || null, f);
        await refresh();
      }
    }),
    addNewsAny: () => {
      const opts = (isPastor() ? [
          { v: '_all', l: 'Tutta la chiesa (arriva a tutti, in evidenza)' },
          { v: '_leaders', l: 'Solo responsabili (di tutti i dipartimenti)' }
        ] : [])
        .concat(S.depts.filter((x) => isLeader(x.id)).map((x) => ({ v: x.id, l: x.name })));
      const leaderPeople = [...new Map(S.members.filter((m) => m.role === 'leader')
        .map((m) => [m.user_id, m])).values()]
        .map((m) => ({ v: m.user_id, l: `${nameOf(m.user_id)} · ${S.members
          .filter((x) => x.user_id === m.user_id && x.role === 'leader')
          .map((x) => deptName(x.department_id)).join(', ')}` }))
        .sort((a, b) => a.l.localeCompare(b.l, 'it'));
      openForm({
        title: 'Nuovo avviso', submit: 'Pubblica',
        intro: 'Scegli a chi arriva: tutta la chiesa, tutti i responsabili, alcuni responsabili scelti da te, oppure uno o più dipartimenti.',
        fields: [
          { name: 'to', label: 'A chi', type: 'checks', options: opts },
          ...(isPastor() && leaderPeople.length
            ? [{ name: 'leaders', label: 'Oppure scegli i responsabili (uno o più)', type: 'checks', options: leaderPeople }]
            : []),
          { name: 'title', label: 'Titolo', required: true },
          { name: 'body', label: 'Messaggio', type: 'textarea' }
        ],
        values: { to: [], leaders: [] },
        onSubmit: async (f) => {
          const chosen = f.leaders || [];
          if (!f.to.length && !chosen.length) throw new Error('Scegli almeno un destinatario.');
          if (f.to.indexOf('_all') >= 0) {
            await postNews(null, f, false);
          } else {
            if (chosen.length) await postNews(null, f, true, chosen);
            else if (f.to.indexOf('_leaders') >= 0) await postNews(null, f, true);
            for (const t of f.to.filter((x) => x !== '_leaders')) await postNews(t, f, false);
          }
          await refresh();
          toast(chosen.length
            ? `Avviso inviato a ${chosen.length} ${chosen.length === 1 ? 'responsabile' : 'responsabili'}.`
            : (f.to.indexOf('_leaders') >= 0 && f.to.length === 1
              ? 'Avviso pubblicato per i responsabili.' : 'Avviso pubblicato.'));
        }
      });
    },
    delNews: async (d) => { if (!confirm('Eliminare questo avviso?')) return; await run(db.from('announcements').delete().eq('id', d.id)); await refresh(); },
    readWho: (d) => {
      const st = S.readStats.find((x) => x.announcement_id === d.id);
      const missing = (st && st.missing) || [];
      showInfo('Non l\'hanno ancora letto', missing.length
        ? `<p>${missing.map((x) => esc(x)).join('<br>')}</p><p class="meta">Letto da ${st.read_count} su ${st.total}.</p>`
        : '<p>Tutti l\'hanno letto ✅</p>');
    },
    resendNews: async (d) => {
      const n = S.news.find((x) => x.id === d.id);
      if (!n) return;
      const r = await db.rpc('announcement_recipient_ids', { ann: n.id });
      const already = new Set(((r && r.data) || []).map((u) => u.user_id || u));
      const leaders = (n.recipient_ids && n.recipient_ids.length) ? n.recipient_ids
        : [...new Set(S.members.filter((m) => m.role === 'leader').map((m) => m.user_id))];
      const audience = n.leaders_only ? leaders : (n.department_id ? deptPeople(n.department_id) : everyone());
      const fresh = audience.filter((u) => !already.has(u));
      if (!fresh.length) return toast('Nessuna persona nuova: tutti lo hanno già ricevuto.');
      if (!confirm(`Rimandare questo avviso a ${fresh.length} ${fresh.length === 1 ? 'persona nuova' : 'persone nuove'}?`)) return;
      await notify(fresh, { kind: n.department_id ? 'news' : 'church',
        title: (n.department_id ? `📣 ${deptName(n.department_id)}: ` : '📣 Dal Pastore: ') + n.title,
        body: (n.body || '').slice(0, 280), link: n.department_id ? `#/dept/${n.department_id}/avvisi` : '#/home',
        announcement_id: n.id });
      await refresh();
      toast(`Avviso rimandato a ${fresh.length} ${fresh.length === 1 ? 'persona' : 'persone'} ✅`);
    },

    // eventi
    addEvent: (d) => eventForm(d.dept || null, null),
    addEventAny: () => {
      const opts = (isPastor() ? [{ v: '_all', l: 'Tutta la chiesa' }] : [])
        .concat(S.depts.filter((x) => isLeader(x.id)).map((x) => ({ v: x.id, l: x.name })));
      openForm({
        title: 'Per chi è l\'evento?', submit: 'Continua',
        fields: [{ name: 'dept', label: 'Evento di', type: 'select', options: opts, required: true }],
        values: { dept: opts[0].v },
        onSubmit: async (f) => { setTimeout(() => eventForm(f.dept === '_all' ? null : f.dept, null), 60); }
      });
    },
    editEvent: (d) => { const e = S.events.find((x) => x.id === d.id); eventForm(e.department_id, e); },
    delEvent: async (d) => {
      if (!confirm('Eliminare questo evento?')) return;
      const e = S.events.find((x) => x.id === d.id);
      await notify(e.department_id ? deptPeople(e.department_id) : everyone(),
        { kind: 'event', title: `Evento annullato: ${e.title}`, body: fmtDT(e.starts_at), link: '#/events' });
      await run(db.from('events').delete().eq('id', d.id)); await refresh();
    },

    // turni
    addShift: (d) => shiftForm(d.dept, null),
    editShift: (d) => { const s = S.shifts.find((x) => x.id === d.id); shiftForm(s.department_id, s); },
    delShift: async (d) => {
      if (!confirm('Eliminare questo turno?')) return;
      const s = S.shifts.find((x) => x.id === d.id);
      if (isPublished(s)) await notify(S.assigns.filter((a) => a.shift_id === s.id).map((a) => a.user_id),
        { kind: 'shift', title: `Turno annullato · ${deptName(s.department_id)}`, body: dayLabel(shiftDay(s)), link: '#/home' });
      await run(db.from('shifts').delete().eq('id', d.id)); await refresh();
    },
    assignSlot: async (d) => {
      const s = S.shifts.find((x) => x.id === d.shift);
      const role = d.role ? roleById(d.role) : null;
      const day = shiftDay(s);
      const taken = S.assigns.filter((a) => a.shift_id === s.id).map((a) => a.user_id);
      const br = await db.rpc('busy_users', { d: day });
      const busy = new Set(((br && br.data) || []).map((x) => x.user_id));
      const abl = (m) => !role || (m.roles || []).indexOf(role.id) >= 0;
      const rank = (m) => busy.has(m.user_id) ? 3 : !abl(m) ? 2 : hasAvail(m.user_id, day) ? 0 : 1;
      // Quante volte è già di turno in questo dipartimento nello stesso mese
      const monthCount = (u) => S.assigns.filter((a) => a.user_id === u && a.status !== 'declined').filter((a) => {
        const x = S.shifts.find((y) => y.id === a.shift_id);
        return x && x.department_id === s.department_id && monthKey(new Date(x.starts_at)) === monthKey(new Date(s.starts_at));
      }).length;
      const mems = S.members.filter((m) => m.department_id === s.department_id && taken.indexOf(m.user_id) < 0 && abl(m) && !busy.has(m.user_id))
        .sort((a, b) => rank(a) - rank(b) || monthCount(a.user_id) - monthCount(b.user_id) || nameOf(a.user_id).localeCompare(nameOf(b.user_id)));
      if (!mems.length) return toast(role ? `Nessuno disponibile per ${role.name}: chi sa farlo è già in questo turno o impegnato quel giorno in un altro dipartimento.` : 'Tutte le persone del dipartimento sono già in questo turno.');
      const lbl = ['disponibile', 'non ha indicato questo giorno', 'non ha questo ruolo', 'già impegnato quel giorno'];
      openForm({
        title: role ? `Chi fa ${role.name}?` : 'Chi aggiungi al turno?', submit: 'Assegna',
        intro: dayLabel(day),
        fields: [{ name: 'user', label: 'Persona', type: 'select', required: true,
          options: mems.map((m) => ({ v: m.user_id, l: `${m.user_id === S.me.id ? 'Tu' : nameOf(m.user_id)} · ${lbl[rank(m)]}${monthCount(m.user_id) ? ` · già ${monthCount(m.user_id)} ${monthCount(m.user_id) === 1 ? 'turno' : 'turni'} nel mese` : ''}` })) }],
        onSubmit: async (f) => {
          await run(db.from('shift_assignments').insert({ shift_id: s.id, user_id: f.user, role_id: role ? role.id : null, status: 'pending' }));
          if (isPublished(s)) await notify([f.user], { kind: 'shift', title: `Sei di turno · ${deptName(s.department_id)}`,
            body: `${dayLabel(day)}${role ? ' · ' + role.name : ''}${role && role.call_time ? ' · arrivo ore ' + role.call_time : ''}`, link: '#/home' });
          await refresh();
        }
      });
    },
    unassign: async (d) => {
      const a = S.assigns.find((x) => x.id === d.id), s = S.shifts.find((x) => x.id === a.shift_id);
      if (isPublished(s)) await notify([a.user_id], { kind: 'shift', title: `Turno rimosso · ${deptName(s.department_id)}`, body: dayLabel(shiftDay(s)), link: '#/home' });
      await run(db.from('shift_assignments').delete().eq('id', d.id)); await refresh();
    },
    rsvp: async (d) => {
      const a = S.assigns.find((x) => x.id === d.id), s = S.shifts.find((x) => x.id === a.shift_id);
      await run(db.from('shift_assignments').update({ status: d.status }).eq('id', d.id));
      // Il calendario personale resta coerente: "Non posso" = giorno non libero, "Ci sono" = giorno libero
      try {
        const day = shiftDay(s);
        if (d.status === 'declined' && hasAvail(S.me.id, day)) {
          await run(db.from('availability').delete().eq('user_id', S.me.id).eq('day', day));
        } else if (d.status === 'confirmed' && !hasAvail(S.me.id, day)) {
          await run(db.from('availability').insert({ user_id: S.me.id, day }));
        }
      } catch (e) { /* il calendario si aggiorna comunque al prossimo caricamento */ }
      if (d.status === 'declined') {
        const r = roleById(a.role_id);
        await notify(leadersOf(s.department_id), { kind: 'warning', title: `${nameOf(S.me.id)} non può servire`,
          body: `${deptName(s.department_id)}${r ? ' · ' + r.name : ''} · ${dayLabel(shiftDay(s))}`, link: `#/dept/${s.department_id}/turni` });
        // Chi sa fare lo stesso ruolo ed è libero quel giorno viene avvisato: può offrirsi
        if (r) {
          try {
            const br = await db.rpc('busy_users', { d: shiftDay(s) });
            const busy = new Set(((br && br.data) || []).map((x) => x.user_id));
            const subs = S.members.filter((m) => m.department_id === s.department_id && m.user_id !== S.me.id && !busy.has(m.user_id)
              && (m.roles || []).indexOf(r.id) >= 0).map((m) => m.user_id);
            await notify(subs, { kind: 'warning', title: `Serve un sostituto · ${deptName(s.department_id)}`,
              body: `${r.name} · ${dayLabel(shiftDay(s))}. Se puoi, apri il turno e premi "Mi offro".`, link: `#/dept/${s.department_id}/turni` });
          } catch (e) { /* facoltativo */ }
        }
      }
      await refresh();
      toast(d.status === 'confirmed' ? 'Confermato, grazie!' : 'Segnato: non puoi. Il responsabile è stato avvisato.');
    },
    addRule: (d) => ruleForm(d.dept || null, null),
    editRule: (d) => { const r = S.rules.find((x) => x.id === d.id); if (r) ruleForm(r.department_id || null, r); },
    toggleRule: async (d) => {
      const r = S.rules.find((x) => x.id === d.id); if (!r) return;
      await run(db.from('reminder_rules').update({ enabled: !r.enabled }).eq('id', r.id));
      await refresh();
    },
    delRule: async (d) => {
      if (!confirm('Eliminare questo promemoria?')) return;
      await run(db.from('reminder_rules').delete().eq('id', d.id));
      await refresh();
    },
    evRsvp: async (d) => {
      const e = S.events.find((x) => x.id === d.id);
      const had = myResp(e);
      if (had) await run(db.from('event_responses').update({ status: d.status }).eq('event_id', e.id).eq('user_id', S.me.id));
      else await run(db.from('event_responses').insert({ event_id: e.id, user_id: S.me.id, status: d.status }));
      if (d.status === 'declined') {
        await notify((e.department_id ? leadersOf(e.department_id) : S.profiles.filter((p) => p.role === 'pastor').map((p) => p.id)),
          { kind: 'warning', title: `${nameOf(S.me.id)} non può esserci`, body: `${e.title} · ${fmtDT(e.starts_at)}`, link: '#/events' });
      }
      await refresh();
      toast(d.status === 'confirmed' ? 'Presenza confermata, grazie!' : 'Segnato: non puoi esserci. Il responsabile è stato avvisato.');
    },
    volunteer: async (d) => {
      const s = S.shifts.find((x) => x.id === d.shift), role = roleById(d.role), day = shiftDay(s);
      const br = await db.rpc('busy_users', { d: day });
      if (((br && br.data) || []).some((x) => x.user_id === S.me.id)) return toast('Quel giorno hai già un altro turno.');
      const mine = S.assigns.find((a) => a.shift_id === s.id && a.user_id === S.me.id);
      if (mine) await run(db.from('shift_assignments').update({ status: 'confirmed', role_id: role.id }).eq('id', mine.id));
      else await run(db.from('shift_assignments').insert({ shift_id: s.id, user_id: S.me.id, role_id: role.id, status: 'confirmed' }));
      await notify(leadersOf(s.department_id), { kind: 'shift', title: `${nameOf(S.me.id)} copre un posto`,
        body: `${deptName(s.department_id)} · ${role.name} · ${dayLabel(day)}`, link: `#/dept/${s.department_id}/turni` });
      await refresh();
      toast('Grazie! Sei nel turno.');
    },
    exportCsv: (d) => {
      const dep = deptById(d.dept), mk = S.ui.month;
      const rows = [['Data', 'Ora', 'Ruolo', 'Persona', 'Stato']];
      S.shifts.filter((x) => x.department_id === d.dept && monthKey(new Date(x.starts_at)) === mk)
        .sort((a, b) => ts(a.starts_at) - ts(b.starts_at)).forEach((x) => {
          const as = S.assigns.filter((a) => a.shift_id === x.id);
          if (!as.length) rows.push([shiftDay(x), fmtT(x.starts_at), '', '', '']);
          as.forEach((a) => { const r = roleById(a.role_id); rows.push([shiftDay(x), fmtT(x.starts_at), r ? r.name : '', nameOf(a.user_id), STATUS[a.status]]); });
        });
      const csv = '\ufeff' + rows.map((r) => r.map((c) => '"' + String(c).replace(/"/g, '""') + '"').join(';')).join('\r\n');
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const a = document.createElement('a');
      a.href = url; a.download = `turni-${dep.name.replace(/[^a-z0-9]+/gi, '-')}-${mk}.csv`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast(rows.length > 1 ? 'File scaricato (si apre con Excel).' : 'Nessun turno in questo mese.');
    },
    genMonth: (d) => {
      const now = new Date();
      const opts = [0, 1, 2].map((i) => {
        const x = new Date(now.getFullYear(), now.getMonth() + i, 1);
        return { v: monthKey(x), l: monthTitle(monthKey(x)) };
      });
      const has = rolesOf(d.dept).length > 0;
      const dep = deptById(d.dept) || {};
      const dw = deptDow(dep), todayS = ymd(now);
      const startMonth = (opts.find((o) => sundaysOf(+o.v.slice(0, 4), +o.v.slice(5) - 1, dw).some((s) => s >= todayS)) || opts[0]).v;
      openForm({
        title: 'Genera il mese (bozza)', submit: 'Crea bozza',
        intro: (has ? `Per ogni ${DOW[dw]} riempie ogni ruolo con le persone libere che lo sanno fare, senza sovrapporle ad altri turni.`
          : `Per ogni ${DOW[dw]} inserisce le persone che hanno segnato di essere libere.`)
          + ' Crea una bozza visibile solo a responsabili e Pastore: la pubblichi tu quando è a posto.',
        fields: [
          { name: 'month', label: 'Mese', type: 'select', options: opts, required: true },
          { name: 'title', label: 'Nome del turno', required: true },
          { name: 'time', label: 'Orario', type: 'time', required: true }
        ].concat(has
          ? [{ name: 'fill', label: 'Quante persone per ruolo', type: 'select', options: [{ v: 'min', l: 'Il minimo necessario' }, { v: 'max', l: 'Fino al massimo (se ci sono persone libere)' }] }]
          : [{ name: 'count', label: 'Persone per volta', type: 'number', min: 0, hint: '0 o vuoto = tutte le persone libere quel giorno' }]),
        values: { month: startMonth, title: dep.meeting_title || 'Culto domenicale', time: dep.meeting_time || '10:30', count: '0', fill: 'min' },
        onSubmit: async (f) => {
          S.ui.month = f.month;
          const report = await generateMonth(d.dept, f);
          setTimeout(() => showInfo('Bozza del mese pronta', reportHtml(report)), 60);
        }
      });
    },

    publishDraft: async (d) => {
      const drafts = S.shifts.filter((x) => x.department_id === d.dept && !isPublished(x)
        && monthKey(new Date(x.starts_at)) === d.month);
      if (!drafts.length) return toast('Nessuna bozza da pubblicare in questo mese.');
      const gapsN = drafts.reduce((n, x) => n + gaps(x).length, 0);
      if (!confirm(`Pubblicare ${drafts.length} ${drafts.length === 1 ? 'turno' : 'turni'} di ${monthTitle(d.month)}?`
        + (gapsN ? `\n\nAttenzione: ci sono ancora posti scoperti (${gapsN}).` : '')
        + '\n\nI turni diventano visibili ai membri e ogni persona riceve una sola notifica.')) return;
      // Controllo conflitti: nessuno deve risultare in due turni pubblicati lo stesso giorno
      const perUser = {};
      for (const x of drafts) {
        const day = shiftDay(x);
        const br = await db.rpc('busy_users', { d: day });
        const busy = new Set(((br && br.data) || []).map((u) => u.user_id));
        const clash = S.assigns.filter((a) => a.shift_id === x.id && a.status !== 'declined' && busy.has(a.user_id));
        if (clash.length) return toast(`Non pubblicato: ${clash.map((a) => nameOf(a.user_id)).join(', ')} ha già un altro turno il ${dayLabel(day)}. Correggi la bozza e riprova.`);
        S.assigns.filter((a) => a.shift_id === x.id && a.status !== 'declined').forEach((a) => {
          const r = roleById(a.role_id);
          (perUser[a.user_id] = perUser[a.user_id] || []).push(`${dayLabel(day)}${r ? ' · ' + r.name : ''}${r && r.call_time ? ' · arrivo ore ' + r.call_time : ''}`);
        });
      }
      for (const x of drafts) await run(db.from('shifts').update({ published: true }).eq('id', x.id));
      for (const u of Object.keys(perUser)) {
        await notify([u], { kind: 'shift', title: `Nuovi turni · ${deptName(d.dept)}`, body: perUser[u].join('\n'), link: '#/home' });
      }
      await refresh();
      toast('Mese pubblicato ✅ Ogni persona ha ricevuto una sola notifica.');
    },
    deleteDraft: async (d) => {
      const drafts = S.shifts.filter((x) => x.department_id === d.dept && !isPublished(x)
        && monthKey(new Date(x.starts_at)) === d.month);
      if (!drafts.length) return;
      if (!confirm(`Eliminare la bozza di ${monthTitle(d.month)} (${drafts.length} turni)? I turni già pubblicati non vengono toccati.`)) return;
      for (const x of drafts) await run(db.from('shifts').delete().eq('id', x.id));
      await refresh();
      toast('Bozza eliminata.');
    },
    calShift: (d) => {
      const s = S.shifts.find((x) => x.id === d.id); if (!s) return;
      const mine = S.assigns.find((a) => a.shift_id === s.id && a.user_id === S.me.id);
      const r = mine && roleById(mine.role_id);
      const start = r && r.call_time ? new Date(`${shiftDay(s)}T${r.call_time}`) : new Date(s.starts_at);
      downloadIcs({ uid: 'turno-' + s.id, file: 'turno-adm-' + shiftDay(s),
        title: `Turno ${deptName(s.department_id)}${r ? ' · ' + r.name : ''}`,
        desc: `${s.title || ''}${r && r.call_time ? `\nArrivo ore ${r.call_time}` : ''}${s.notes ? '\n' + s.notes : ''}`,
        start, minutes: 150 });
    },
    calEvent: (d) => {
      const e = S.events.find((x) => x.id === d.id); if (!e) return;
      downloadIcs({ uid: 'evento-' + e.id, file: 'evento-adm-' + ymd(new Date(e.starts_at)),
        title: e.title, desc: e.description || '', location: e.location || '',
        start: new Date(e.starts_at), minutes: 120 });
    },

    // persone
    addMember: (d) => {
      if (isPastor()) {
        const have = deptPeople(d.dept);
        const opts = S.profiles.filter((p) => have.indexOf(p.id) < 0)
          .sort((a, b) => (a.full_name || a.email).localeCompare(b.full_name || b.email))
          .map((p) => ({ v: p.id, l: `${p.full_name || p.email}` }));
        if (!opts.length) return toast('Tutte le persone registrate sono già in questo dipartimento.');
        return openForm({
          title: 'Aggiungi al dipartimento', submit: 'Aggiungi',
          fields: [{ name: 'user', label: 'Persona', type: 'select', options: opts, required: true }],
          onSubmit: async (f) => { await addToDept(d.dept, f.user); await refresh(); }
        });
      }
      openForm({
        title: 'Aggiungi al dipartimento', submit: 'Aggiungi',
        fields: [{ name: 'email', label: 'Email della persona (già registrata nell\'app)', type: 'email', required: true }],
        onSubmit: async (f) => {
          const r = await run(db.rpc('find_profile_by_email', { e: f.email }));
          if (!r.data || !r.data.length) throw new Error('Nessuna persona registrata con questa email. Chiedile di registrarsi prima.');
          await addToDept(d.dept, r.data[0].id);
          await refresh();
        }
      });
    },
    memberRoles: (d) => {
      const m = S.members.find((x) => x.department_id === d.dept && x.user_id === d.user);
      openForm({
        title: `Ruoli di ${nameOf(d.user)}`, intro: `Cosa sa fare in ${deptName(d.dept)}. Il calendario automatico userà questi ruoli.`,
        fields: [{ name: 'roles', label: 'Ruoli', type: 'checks', options: rolesOf(d.dept).map((r) => ({ v: r.id, l: r.name })) }],
        values: { roles: memRoles(m) },
        onSubmit: async (f) => {
          await run(db.from('department_members').update({ roles: f.roles }).eq('department_id', d.dept).eq('user_id', d.user));
          await notify([d.user], { kind: 'dept', title: `Ruoli aggiornati · ${deptName(d.dept)}`,
            body: f.roles.length ? f.roles.map((r) => roleById(r).name).join(', ') : 'Nessun ruolo', link: `#/dept/${d.dept}/persone` });
          await refresh();
        }
      });
    },
    toggleLeader: async (d) => {
      const to = d.role === 'leader' ? 'member' : 'leader';
      await run(db.from('department_members').update({ role: to }).eq('department_id', d.dept).eq('user_id', d.user));
      await notify([d.user], { kind: 'dept', title: to === 'leader' ? `Ora sei responsabile · ${deptName(d.dept)}` : `Non sei più responsabile · ${deptName(d.dept)}`,
        body: '', link: `#/dept/${d.dept}/turni` });
      await refresh();
    },
    rmMember: async (d) => {
      if (!confirm('Rimuovere questa persona dal dipartimento? Verrà tolta anche dai turni futuri.')) return;
      await notify([d.user], { kind: 'dept', title: `Sei stato rimosso da ${deptName(d.dept)}`, body: '', link: '#/home' });
      const mine = S.assigns.filter((a) => a.user_id === d.user).filter((a) => {
        const s = S.shifts.find((x) => x.id === a.shift_id);
        return s && s.department_id === d.dept && ts(s.starts_at) >= Date.now();
      });
      await Promise.all(mine.map((a) => run(db.from('shift_assignments').delete().eq('id', a.id))));
      await run(db.from('department_members').delete().eq('department_id', d.dept).eq('user_id', d.user));
      await refresh();
    },
    personAddDept: (d) => {
      const have = S.members.filter((m) => m.user_id === d.user).map((m) => m.department_id);
      const opts = S.depts.filter((x) => have.indexOf(x.id) < 0).map((x) => ({ v: x.id, l: x.name }));
      if (!opts.length) return toast('È già in tutti i dipartimenti.');
      openForm({
        title: `Aggiungi ${nameOf(d.user)}`, submit: 'Aggiungi',
        fields: [{ name: 'dept', label: 'Dipartimento', type: 'select', options: opts, required: true }],
        onSubmit: async (f) => { await addToDept(f.dept, d.user); await refresh(); }
      });
    },
    // Il Pastore non rende nessuno pastore (per ora): puo' rendere una persona
    // responsabile di un dipartimento, scegliendo quale.
    makeLeader: (d) => {
      const opts = S.depts.map((x) => {
        const m = S.members.find((y) => y.department_id === x.id && y.user_id === d.user);
        return { v: x.id, l: x.name + (m ? (m.role === 'leader' ? ' · già responsabile' : ' · già membro') : '') };
      });
      openForm({
        title: `Rendi responsabile ${nameOf(d.user)}`, submit: 'Rendi responsabile',
        intro: 'Scegli il dipartimento di cui sarà responsabile. Se non ne fa ancora parte, verrà aggiunto.',
        fields: [{ name: 'dept', label: 'Dipartimento', type: 'select', options: opts, required: true }],
        onSubmit: async (f) => {
          const m = S.members.find((y) => y.department_id === f.dept && y.user_id === d.user);
          if (m && m.role === 'leader') { toast(`${nameOf(d.user)} è già responsabile di ${deptName(f.dept)}.`); return; }
          if (m) await run(db.from('department_members').update({ role: 'leader' }).eq('department_id', f.dept).eq('user_id', d.user));
          else await run(db.from('department_members').insert({ department_id: f.dept, user_id: d.user, role: 'leader', roles: [] }));
          await notify([d.user], { kind: 'dept', title: `Ora sei responsabile · ${deptName(f.dept)}`, body: '', link: `#/dept/${f.dept}/turni` });
          await refresh();
          toast(`${nameOf(d.user)} è ora responsabile di ${deptName(f.dept)} ✅`);
        }
      });
    },

    // ruoli del dipartimento
    editMeeting: (d) => meetingForm(deptById(d.dept)),
    addRole: (d) => roleForm(d.dept, null),
    editRole: (d) => { const r = roleById(d.id); roleForm(r.department_id, r); },
    delRole: async (d) => {
      if (!confirm('Eliminare questo ruolo? Chi lo ricopre nei turni resta assegnato senza ruolo.')) return;
      await run(db.from('department_roles').delete().eq('id', d.id)); await refresh();
    },

    // disponibilità personale
    toggleAvail: async (d) => {
      const on = hasAvail(S.me.id, d.day);
      S.avail = on ? S.avail.filter((a) => !(a.user_id === S.me.id && a.day === d.day))
        : S.avail.concat([{ user_id: S.me.id, day: d.day }]);
      render();
      try {
        await run(on ? db.from('availability').delete().eq('user_id', S.me.id).eq('day', d.day)
          : db.from('availability').insert({ user_id: S.me.id, day: d.day }));
      } catch (err) { toast(err.message || 'Non salvato'); await refresh(); }
    },
    markMonth: async (d) => {
      const [y, m] = d.month.split('-').map(Number), today = ymd(new Date());
      const add = myDays(y, m - 1).filter((s) => s >= today && !hasAvail(S.me.id, s));
      if (!add.length) return;
      S.avail = S.avail.concat(add.map((s) => ({ user_id: S.me.id, day: s })));
      render();
      try { await run(db.from('availability').insert(add.map((s) => ({ user_id: S.me.id, day: s })))); }
      catch (err) { toast(err.message || 'Non salvato'); await refresh(); }
    },
    clearMonth: async (d) => {
      const [y, m] = d.month.split('-').map(Number), today = ymd(new Date());
      const del = myDays(y, m - 1).filter((s) => s >= today && hasAvail(S.me.id, s));
      if (!del.length) return;
      S.avail = S.avail.filter((a) => !(a.user_id === S.me.id && del.indexOf(a.day) >= 0));
      render();
      try { await Promise.all(del.map((s) => run(db.from('availability').delete().eq('user_id', S.me.id).eq('day', s)))); }
      catch (err) { toast(err.message || 'Non salvato'); await refresh(); }
    },

    // notifiche e profilo
    openNotif: async (d) => {
      await markRead([d.id]);
      if (d.link) setHash(d.link); else render();
    },
    pushOn: async () => {
      if (!pushOk()) return toast('Notifiche non supportate qui.');
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Permesso negato: le notifiche restano solo nell\'app.'); return render(); }
      const reg = await navigator.serviceWorker.register('sw.js');
      await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (sub) { const k = sub.options && sub.options.applicationServerKey;
        const cur = k ? btoa(String.fromCharCode(...new Uint8Array(k))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'') : '';
        if (cur !== VAPID) { await sub.unsubscribe(); sub = null; } }
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(VAPID) });
      const j = sub.toJSON();
      await run(db.rpc('save_push', { e: j.endpoint, k: j.keys.p256dh, a: j.keys.auth }));
      toast('Fatto! Le notifiche arriveranno anche sul telefono.');
      pushRefreshUi();
    },
    pushTest: async () => {
      try {
        await run(db.from('notifications').insert({ user_id: S.me.id, kind: 'info', title: 'Prova notifica 🔔',
          body: 'Se vedi questo messaggio sul telefono, le notifiche funzionano.', link: '#/home' }));
        toast('Prova inviata: arriva tra pochi secondi.');
      } catch (e) { toast('Non sono riuscito a inviare la prova.'); }
    },
    pushOff: async () => {
      const sub = await pushSub();
      if (sub) {
        const ep = sub.endpoint;
        try { await run(db.from('push_subscriptions').delete().eq('endpoint', ep)); } catch (e) { /* ignora */ }
        await sub.unsubscribe();
      }
      toast('Notifiche sul telefono disattivate.');
      pushRefreshUi();
    },
    delNotif: async (d) => {
      S.notifs = S.notifs.filter((x) => x.id !== d.id); render();
      try { await run(db.from('notifications').delete().eq('id', d.id)); } catch (e) { await refresh(); }
    },
    clearRead: async () => {
      const ids = S.notifs.filter((x) => x.read).map((x) => x.id);
      S.notifs = S.notifs.filter((x) => !x.read); render();
      try { await Promise.all(ids.map((id) => run(db.from('notifications').delete().eq('id', id)))); } catch (e) { await refresh(); }
    },
    readAll: async () => { await markRead(S.notifs.filter((n) => !n.read).map((n) => n.id)); render(); },
    editProfile: () => openForm({
      title: 'I miei dati',
      fields: [{ name: 'full_name', label: 'Nome e cognome', required: true }, { name: 'phone', label: 'Telefono', type: 'tel' }],
      values: S.me,
      onSubmit: async (f) => {
        await run(db.rpc('update_my_profile', { n: capName(f.full_name), p: f.phone.trim() }));
        await refresh();
        toast('Dati salvati.');
      }
    })
  };

  // Pubblica un avviso e avvisa le persone interessate.
  // dept = null: tutta la chiesa; leadersOnly: solo i responsabili di tutti i dipartimenti.
  async function postNews(dept, f, leadersOnly, recipients) {
    const annId = newId();
    await run(db.from('announcements').insert({
      id: annId,
      department_id: dept, title: f.title.trim(), body: f.body, author_id: S.me.id,
      leaders_only: !!leadersOnly,
      recipient_ids: (recipients && recipients.length) ? recipients : null
    }));
    const leaders = (recipients && recipients.length) ? recipients
      : [...new Set(S.members.filter((m) => m.role === 'leader').map((m) => m.user_id))];
    await notify(leadersOnly ? leaders : (dept ? deptPeople(dept) : everyone()), {
      kind: dept ? 'news' : 'church',
      title: (dept ? `📣 ${deptName(dept)}: ` : '📣 Dal Pastore: ') + f.title.trim(), body: f.body.slice(0, 280),
      link: dept ? `#/dept/${dept}/avvisi` : '#/home', announcement_id: annId
    });
  }

  async function addToDept(deptId, userId) {
    await run(db.from('department_members').insert({ department_id: deptId, user_id: userId, role: 'member', roles: [] }));
    await notify([userId], { kind: 'dept', title: `Sei stato aggiunto a ${deptName(deptId)}`,
      body: 'Segna nel Calendario i giorni in cui sei libero, così potrai essere inserito nei turni.', link: `#/dept/${deptId}/turni` });
  }

  const meetingFields = () => [
    { name: 'meeting_day', label: 'Giorno dell\'incontro', type: 'select', required: true,
      options: [0, 6, 5, 1, 2, 3, 4].map((i) => ({ v: String(i), l: DOW[i][0].toUpperCase() + DOW[i].slice(1) })) },
    { name: 'meeting_time', label: 'Orario', type: 'time', required: true },
    { name: 'meeting_title', label: 'Nome dell\'incontro (es. Culto domenicale, Riunione)', required: true },
    { name: 'monthly_limit', label: 'Quante volte al mese per persona', type: 'select', required: true,
      options: [{ v: '1', l: 'Una volta (due solo se manca gente)' }, { v: '0', l: 'Senza limite (tutti i liberi ogni volta)' }] },
    { name: 'uses_shifts', label: 'Turni a rotazione', type: 'select', required: true,
      options: [{ v: 'yes', l: 'Sì, il responsabile genera i turni del mese' }, { v: 'no', l: 'No, è solo una riunione (niente turni)' }] }
  ];
  const meetingRow = (f) => ({ meeting_day: parseInt(f.meeting_day, 10), meeting_time: f.meeting_time,
    meeting_title: f.meeting_title.trim(), monthly_limit: parseInt(f.monthly_limit, 10), uses_shifts: f.uses_shifts !== 'no' });
  const meetingValues = (d) => ({
    meeting_day: String(deptDow(d)), meeting_time: (d && d.meeting_time) || '10:30',
    meeting_title: (d && d.meeting_title) || 'Culto domenicale',
    monthly_limit: String(d && d.monthly_limit != null ? d.monthly_limit : 1),
    uses_shifts: d && d.uses_shifts === false ? 'no' : 'yes'
  });

  function deptForm(d) {
    openForm({
      title: d ? 'Modifica dipartimento' : 'Nuovo dipartimento',
      fields: [{ name: 'name', label: 'Nome', required: true }, { name: 'description', label: 'Descrizione', type: 'textarea' }]
        .concat(meetingFields()),
      values: Object.assign({}, d || {}, meetingValues(d)),
      onSubmit: async (f) => {
        const row = Object.assign({ name: f.name.trim(), description: f.description }, meetingRow(f));
        await run(d ? db.from('departments').update(row).eq('id', d.id) : db.from('departments').insert(row));
        await refresh();
        if (!d) toast('Creato. Aggiungi i ruoli dalla scheda Orari e ruoli.');
      }
    });
  }

  function meetingForm(d) {
    openForm({
      title: `Quando ci si trova · ${d.name}`,
      intro: 'Il calendario del mese e le disponibilità useranno questo giorno.',
      fields: meetingFields(), values: meetingValues(d),
      onSubmit: async (f) => {
        await run(db.from('departments').update(meetingRow(f)).eq('id', d.id));
        await refresh();
        toast('Salvato.');
      }
    });
  }

  function roleForm(deptId, r) {
    openForm({
      title: r ? 'Modifica ruolo' : 'Nuovo ruolo',
      fields: [
        { name: 'name', label: 'Nome (es. Batteria, Regia, Cam 2)', required: true },
        { name: 'needed', label: 'Persone minime a ogni incontro', type: 'number', min: 1, required: true },
        { name: 'max_count', label: 'Persone massime a ogni incontro', type: 'number', min: 1, required: true },
        { name: 'call_time', label: 'Orario di arrivo (se prima del culto)', type: 'time', hint: 'Lascia vuoto se arriva all\'ora del culto.' }
      ],
      values: r || { needed: '1', max_count: '1' },
      onSubmit: async (f) => {
        const needed = Math.max(1, parseInt(f.needed, 10) || 1);
        const row = { name: f.name.trim(), needed, max_count: Math.max(needed, parseInt(f.max_count, 10) || needed), call_time: f.call_time || '' };
        await run(r ? db.from('department_roles').update(row).eq('id', r.id)
          : db.from('department_roles').insert(Object.assign({ department_id: deptId, sort_order: rolesOf(deptId).length }, row)));
        await refresh();
      }
    });
  }

  function eventForm(deptId, ev) {
    openForm({
      title: ev ? 'Modifica evento' : 'Nuovo evento',
      intro: deptId ? `Per il dipartimento ${deptName(deptId)}.` : 'Per tutta la chiesa.',
      fields: [
        { name: 'title', label: 'Titolo', required: true },
        { name: 'starts_at', label: 'Data e ora', type: 'datetime-local', required: true },
        { name: 'location', label: 'Luogo' },
        { name: 'description', label: 'Dettagli', type: 'textarea' },
        { name: 'presence', label: 'Presenza richiesta?', type: 'select', required: true,
          options: [{ v: 'no', l: 'No, è solo un\'informazione' }, { v: 'yes', l: 'Sì, ognuno risponde "Ci sono / Non posso"' }] }
      ],
      values: ev ? Object.assign({}, ev, { starts_at: toLocalInput(ev.starts_at), presence: ev.requires_presence ? 'yes' : 'no' }) : { presence: 'no' },
      onSubmit: async (f) => {
        const row = { title: f.title.trim(), starts_at: new Date(f.starts_at).toISOString(), location: f.location, description: f.description };
        if (f.presence === 'yes' || (ev && ev.requires_presence)) row.requires_presence = f.presence === 'yes';
        await run(ev ? db.from('events').update(row).eq('id', ev.id)
          : db.from('events').insert(Object.assign({ department_id: deptId }, row)));
        await notify(deptId ? deptPeople(deptId) : everyone(), {
          kind: 'event', title: `${ev ? 'Evento modificato' : 'Nuovo evento'}: ${row.title}`,
          body: `${f.presence === 'yes' ? 'Presenza richiesta: rispondi dalla Home · ' : ''}${fmtDT(row.starts_at)}${row.location ? ' · ' + row.location : ''}`, link: '#/events'
        });
        await refresh();
      }
    });
  }

  function shiftForm(deptId, sh) {
    openForm({
      title: sh ? 'Modifica turno' : 'Turno extra',
      intro: sh ? '' : 'Per un giorno o un orario diverso dal solito. Poi assegni le persone dai posti vuoti.',
      fields: [
        { name: 'title', label: 'Titolo (es. Culto domenicale)', required: true },
        { name: 'starts_at', label: 'Data e ora', type: 'datetime-local', required: true },
        { name: 'notes', label: 'Note', type: 'textarea' }
      ],
      values: sh ? Object.assign({}, sh, { starts_at: toLocalInput(sh.starts_at) }) : {},
      onSubmit: async (f) => {
        const row = { title: f.title.trim(), starts_at: new Date(f.starts_at).toISOString(), notes: f.notes };
        await run(sh ? db.from('shifts').update(row).eq('id', sh.id)
          : db.from('shifts').insert(Object.assign({ department_id: deptId }, row)));
        if (sh && row.starts_at !== sh.starts_at) {
          await notify(S.assigns.filter((a) => a.shift_id === sh.id).map((a) => a.user_id),
            { kind: 'shift', title: `Turno modificato · ${deptName(deptId)}`, body: fmtDT(row.starts_at), link: '#/home' });
        }
        S.ui.month = monthKey(new Date(row.starts_at));
        await refresh();
      }
    });
  }

  document.addEventListener('click', async (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || !ACT[el.dataset.act]) return;
    e.preventDefault();
    try { await ACT[el.dataset.act](el.dataset); }
    catch (err) { toast(errText(err)); }
  });

  document.addEventListener('change', (e) => {
    if (e.target && e.target.id === 'peopleD') {
      S.ui.pd = e.target.value;
      const box = $('#peopleList');
      if (box) box.innerHTML = peopleListHtml();
    }
  });

  document.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'peopleQ') {
      S.ui.q = e.target.value;
      const box = $('#peopleList');
      if (box) box.innerHTML = peopleListHtml();
    }
  });

  window.addEventListener('hashchange', () => { render(); window.scrollTo(0, 0); });

  // Menu in basso, schede e frecce non riempiono la cronologia: "indietro" non ripassa da tutte le pagine viste
  if (typeof ROUTE === 'undefined') {
    document.addEventListener('click', (e) => {
      const a = e.target.closest('.tabs a, .seg a, .cal-head a, a.back, a.brand');
      if (!a || !a.getAttribute('href') || a.getAttribute('href')[0] !== '#') return;
      e.preventDefault();
      const h = a.getAttribute('href');
      if (h === location.hash) { render(); return; }
      location.replace(h);
    });
  }

  // Se Netlify aggiunge il suo riquadro "Powered by" in basso, alza il menu per non coprirlo
  function badgeGuard() {
    const found = [...document.querySelectorAll('iframe, [id*="netlify" i], [class*="netlify" i]')]
      .some((el) => !el.closest('#app, #dlg') && el.getBoundingClientRect().height > 0);
    document.documentElement.classList.toggle('has-badge', found);
  }
  [800, 2000, 4500].forEach((ms) => setTimeout(badgeGuard, ms));

  // Aggiorna le notifiche quando si torna sull'app
  async function softRefresh() {
    if (!S.me || !S.user || $('#dlg').open) return;
    const a = document.activeElement;
    if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName)) return;
    try { await load(); render(); } catch (e) { /* riprova più tardi */ }
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) softRefresh(); });
  setInterval(softRefresh, 90000);

  // ---------- avvio ----------
  // Registra subito il service worker: serve a Chrome per proporre "Installa app"
  if (!DEMO && 'serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});

  // Ritorno dal link "password dimenticata": chiede subito la nuova password
  if (!DEMO && window.db && db.auth && db.auth.onAuthStateChange) {
    db.auth.onAuthStateChange((ev) => { if (ev === 'PASSWORD_RECOVERY') setTimeout(newPasswordForm, 700); });
  }

  async function boot() {
    const s = await db.auth.getSession();
    S.user = s.data && s.data.session ? s.data.session.user : null;
    if (!S.user) return renderAuth();
    try {
      await load();
    } catch (err) {
      $('#app').innerHTML = `<div class="auth"><h1>Errore</h1><p class="sub">${esc(err.message || 'Impossibile caricare i dati')}.
        Controlla di aver eseguito lo schema SQL e la configurazione in config.js.</p>
        <button class="full" data-act="logout">Esci</button></div>`;
      return;
    }
    if (!S.me) {
      $('#app').innerHTML = `<div class="auth"><h1>Profilo mancante</h1><p class="sub">Il tuo profilo non è stato creato. Esegui lo schema SQL (trigger) e registrati di nuovo.</p>
        <button class="full" data-act="logout">Esci</button></div>`;
      return;
    }
    if (isPending()) return renderPending();
    render();
    popPastor();
    cleanOldNotifs();
  }

  // Ogni persona ripulisce le proprie notifiche vecchie: lette da più di 14 giorni, non lette da più di 60
  async function cleanOldNotifs() {
    const now = Date.now();
    const old = S.notifs.filter((n) => ts(n.created_at) < now - (n.read ? 14 : 60) * 86400e3).map((n) => n.id);
    if (!old.length) return;
    try {
      await Promise.all(old.map((id) => run(db.from('notifications').delete().eq('id', id))));
      S.notifs = S.notifs.filter((n) => old.indexOf(n.id) < 0);
      render();
    } catch (e) { /* riproverà al prossimo accesso */ }
  }

  boot();
})();
