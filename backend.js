// Collega l'app a Supabase se configurato, altrimenti usa un database demo nel browser.
(function () {
  'use strict';
  var c = window.APP_CONFIG || {};
  if (c.SUPABASE_URL && c.SUPABASE_ANON_KEY && window.supabase) {
    window.DEMO = false;
    window.db = window.supabase.createClient(c.SUPABASE_URL, c.SUPABASE_ANON_KEY);
    return;
  }
  window.DEMO = true;
  window.db = makeDemo();

  function makeDemo() {
    var KEY = 'adm_demo_v5', SK = 'adm_demo_session';
    var uid = function () { return 'id-' + Math.random().toString(36).slice(2, 10); };
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
    function iso(days, h, m) {
      var x = new Date(); x.setDate(x.getDate() + days); x.setHours(h, m || 0, 0, 0); return x.toISOString();
    }
    function sundays(n, dow) {
      var d = new Date(), out = [];
      d.setHours(12, 0, 0, 0);
      d.setDate(d.getDate() + (((dow || 0) + 7 - d.getDay()) % 7));
      for (var i = 0; i < n; i++) { out.push(ymd(d)); d.setDate(d.getDate() + 7); }
      return out;
    }

    function seed() {
      var st = {
        profiles: [], departments: [], department_roles: [], department_members: [], events: [],
        shifts: [], shift_assignments: [], announcements: [], availability: [], notifications: [], event_responses: [], reminder_rules: []
      };
      var D = [
        ['d-worship', 'Worship', 'Lode e adorazione durante il culto e le prove del mattino.'],
        ['d-media', 'Media Production', 'Regia e telecamere durante il culto.'],
        ['d-kids', 'Bambini', 'Scuola domenicale: gruppo 3-5 anni e gruppo 6-7 anni.'],
        ['d-mixer', 'Mixer', 'Audio e mixer durante il culto.'],
        ['d-proj', 'Proiezione', 'Testi e proiezioni. Presenza alle prove del mattino.'],
        ['d-pre', 'Preadolescenti', 'Riunione del sabato pomeriggio. I responsabili si organizzano in base al lavoro.'],
        ['d-giov', 'Giovani e Adolescenti', 'Una generazione che fa la differenza. Solo riunione, senza turni.']
      ];
      st.departments = D.map(function (d) {
        var pre = d[0] === 'd-pre', giov = d[0] === 'd-giov', riu = pre || giov;
        return { id: d[0], name: d[1], description: d[2], meeting_day: riu ? 6 : 0,
          meeting_time: pre ? '16:00' : giov ? '18:00' : '10:30',
          meeting_title: pre ? 'Riunione preadolescenti' : giov ? 'Riunione giovani e adolescenti' : 'Culto domenicale',
          monthly_limit: riu ? 0 : 1, uses_shifts: !riu };
      });

      // [id, dipartimento, nome, minimo, massimo, orario di arrivo]
      var R = [
        ['w-dr', 'd-worship', 'Batteria', 1, 1, '08:45'], ['w-ba', 'd-worship', 'Basso', 1, 1, '08:45'],
        ['w-ch', 'd-worship', 'Chitarra', 1, 1, '08:45'], ['w-pi', 'd-worship', 'Piano', 1, 1, '08:45'],
        ['w-vo', 'd-worship', 'Voce', 2, 3, '08:45'],
        ['m-re', 'd-media', 'Regia', 1, 1, ''], ['m-c1', 'd-media', 'Cam 1 · mobile', 1, 1, ''],
        ['m-c2', 'd-media', 'Cam 2', 1, 1, ''], ['m-c3', 'd-media', 'Cam 3', 1, 1, ''],
        ['k-35', 'd-kids', 'Bambini 3-5 anni', 2, 3, ''], ['k-67', 'd-kids', 'Bambini 6-7 anni', 2, 3, ''],
        ['x-mx', 'd-mixer', 'Mixer', 1, 1, ''],
        ['p-pr', 'd-proj', 'Proiezione', 1, 1, '08:45']
      ];
      st.department_roles = R.map(function (r, i) {
        return { id: r[0], department_id: r[1], name: r[2], needed: r[3], max_count: r[4], call_time: r[5], sort_order: i };
      });

      // [id, nome, email, [[dipartimento, [ruoli], responsabile?]]]
      var PE = [
        ['u-pastor', 'Pastore Demo', 'pastore@demo.it', []],
        ['u-leader', 'Giulia Responsabile', 'responsabile@demo.it', [['d-worship', ['w-vo'], 1]]],
        ['u-m1', 'Marco Membro', 'membro@demo.it', [['d-worship', ['w-ch']], ['d-proj', ['p-pr']]]],
        ['u-m2', 'Anna Rossi', 'anna@demo.it', [['d-worship', ['w-vo']], ['d-kids', ['k-67']]]],
        ['p01', 'Luca Bianchi', '', [['d-worship', ['w-dr']]]],
        ['p02', 'Matteo Greco', '', [['d-worship', ['w-dr']]]],
        ['p03', 'Paolo Neri', '', [['d-worship', ['w-ba']]]],
        ['p04', 'Simone Riva', '', [['d-worship', ['w-ba']]]],
        ['p05', 'Davide Moro', '', [['d-worship', ['w-ch']]]],
        ['p06', 'Chiara Fontana', '', [['d-worship', ['w-pi']]]],
        ['p07', 'Elena Serra', '', [['d-worship', ['w-pi']]]],
        ['p08', 'Sara Lombardi', '', [['d-worship', ['w-vo']]]],
        ['p09', 'Marta Esposito', '', [['d-worship', ['w-vo']]]],
        ['p10', 'Francesca Gallo', '', [['d-worship', ['w-vo']]]],
        ['p11', 'Stefano Villa', '', [['d-media', ['m-re']], ['d-mixer', ['x-mx']]]],
        ['p12', 'Roberto Fabbri', '', [['d-media', ['m-re', 'm-c1'], 1]]],
        ['p13', 'Giorgio Testa', '', [['d-media', ['m-c1', 'm-c2', 'm-c3']]]],
        ['p14', 'Nicola Ferri', '', [['d-media', ['m-c2', 'm-c3']]]],
        ['p15', 'Alessio Pace', '', [['d-media', ['m-c1', 'm-c2', 'm-c3']]]],
        ['p16', 'Fabio Sala', '', [['d-media', ['m-c3', 'm-c2']]]],
        ['p17', 'Laura Mancini', '', [['d-kids', ['k-35', 'k-67'], 1]]],
        ['p18', 'Silvia Barbieri', '', [['d-kids', ['k-35']]]],
        ['p19', 'Federica Costa', '', [['d-kids', ['k-35', 'k-67']]]],
        ['p20', 'Valentina Rinaldi', '', [['d-kids', ['k-67']]]],
        ['p21', 'Monica Leone', '', [['d-kids', ['k-35']]]],
        ['p22', 'Paola Marino', '', [['d-kids', ['k-67', 'k-35']]]],
        ['p23', 'Carlo Benedetti', '', [['d-mixer', ['x-mx'], 1]]],
        ['p24', 'Irene Caruso', '', [['d-proj', ['p-pr']]]],
        ['p25', 'Tommaso Guerra', '', [['d-proj', ['p-pr']]]],
        ['p26', 'Samuel Demo', 'samuel@demo.it', [['d-pre', [], 1]]],
        ['p27', 'Aurora Demo', '', [['d-pre', [], 1]]],
        ['p28', 'Timoteo Demo', '', [['d-pre', [], 1]]],
        ['p29', 'Jennifer Demo', '', [['d-pre', [], 1]]],
        ['p30', 'Ester Demo', '', [['d-giov', [], 1]]],
        ['p31', 'Alessandro Demo', '', [['d-giov', [], 1]]],
        ['p32', 'Carlotta Demo', '', [['d-giov', [], 1]]],
        ['p33', 'Gabriele Giovane', '', [['d-giov', []]]],
        ['p34', 'Martina Giovane', '', [['d-giov', []]]]
      ];
      var days = sundays(10), sats = sundays(10, 6);
      PE.forEach(function (p, i) {
        var slug = p[1].toLowerCase().replace(/[^a-z]+/g, '.');
        st.profiles.push({
          id: p[0], email: p[2] || (slug + '@demo.it'), full_name: p[1],
          phone: '333 ' + (1000000 + i * 1137), role: p[0] === 'u-pastor' ? 'pastor' : 'member'
        });
        p[3].forEach(function (m) {
          st.department_members.push({ department_id: m[0], user_id: p[0], role: m[2] ? 'leader' : 'member', roles: m[1].slice() });
        });
        days.forEach(function (day, j) {
          if ((i * 5 + j * 3) % 7 !== 0) st.availability.push({ user_id: p[0], day: day });
        });
        if (p[3].some(function (m) { return m[0] === 'd-pre' && false; })) {
          sats.forEach(function (day, j) {
            if ((i * 3 + j * 2) % 5 !== 0) st.availability.push({ user_id: p[0], day: day });
          });
        }
      });

      // Turni già pronti per le prime due domeniche
      [0, 1].forEach(function (j) {
        var day = days[j], used = {};
        D.forEach(function (d) {
          if (d[0] === 'd-pre' || d[0] === 'd-giov') return;
          var sid = 's-' + d[0] + '-' + j;
          st.shifts.push({ id: sid, department_id: d[0], title: 'Culto domenicale', notes: '',
            starts_at: new Date(day + 'T10:30:00').toISOString() });
          st.department_roles.filter(function (r) { return r.department_id === d[0]; }).forEach(function (r) {
            var n = 0;
            st.department_members.filter(function (m) { return m.department_id === d[0]; }).forEach(function (m) {
              if (n >= r.needed || used[m.user_id] || m.roles.indexOf(r.id) < 0) return;
              if (!st.availability.some(function (a) { return a.user_id === m.user_id && a.day === day; })) return;
              used[m.user_id] = 1; n++;
              st.shift_assignments.push({ id: uid(), shift_id: sid, user_id: m.user_id, role_id: r.id,
                status: st.shift_assignments.length % 3 === 0 ? 'confirmed' : 'pending' });
            });
          });
        });
      });

      st.events = [
        { id: 'e1', department_id: null, title: 'Culto speciale di Natale', description: 'Invita amici e familiari.', location: 'Via Raffadali 16/B', starts_at: iso(21, 18, 0) },
        { id: 'e2', department_id: 'd-worship', title: 'Prova canti extra', description: 'Brani nuovi per Natale.', location: 'Sala principale', starts_at: iso(5, 19, 30) },
        { id: 'e3', department_id: 'd-media', title: 'Riunione team', description: 'Pianificazione dirette di dicembre.', location: 'Sala regia', starts_at: iso(9, 20, 0) },
        { id: 'e4', department_id: 'd-pre', title: 'Uscita di gruppo', description: 'Ritrovo davanti alla chiesa. Serve la presenza di tutti.', location: 'Chiesa', starts_at: iso(12, 15, 0), requires_presence: true },
        { id: 'e5', department_id: 'd-giov', title: 'Serata giovani', description: 'Pizza e testimonianze.', location: 'Sala principale', starts_at: iso(8, 19, 30), requires_presence: true }
      ];
      st.event_responses = [{ event_id: 'e5', user_id: 'p33', status: 'confirmed' }, { event_id: 'e5', user_id: 'p34', status: 'declined' }];
      var body = 'Invitate amici e familiari. Il culto inizia alle 10:30: chi serve arriva all\'orario indicato nel proprio turno.';
      st.announcements = [
        { id: 'n1', department_id: null, title: 'Culto speciale di Natale', body: body, author_id: 'u-pastor', created_at: iso(0, 8, 0) },
        { id: 'n2', department_id: 'd-worship', title: 'Nuovi brani da imparare', body: 'Trovate l\'elenco nel gruppo WhatsApp.', author_id: 'u-leader', created_at: iso(-1, 9, 0) },
        { id: 'n3', department_id: null, title: 'Riunione di preghiera del venerdì', body: 'Ci ritroviamo venerdì alle 20:00 in sala principale. Portate la Bibbia.', author_id: 'u-pastor', created_at: iso(0, 9, 30) }
      ];
      st.profiles.forEach(function (p) {
        if (p.id === 'u-pastor') return;
        st.notifications.push({ id: uid(), user_id: p.id, kind: 'church', title: 'Culto speciale di Natale', body: body, link: '#/home', announcement_id: 'n1', read: false, created_at: iso(0, 8, 0) });
        st.notifications.push({ id: uid(), user_id: p.id, kind: 'church', title: 'Riunione di preghiera del venerdì', body: 'Ci ritroviamo venerdì alle 20:00 in sala principale. Portate la Bibbia.', link: '#/home', announcement_id: 'n3', read: false, created_at: iso(0, 9, 30) });
      });
      return st;
    }

    var state;
    try { state = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { state = null; }
    if (!state) state = seed();
    var base = seed();
    Object.keys(base).forEach(function (k) { if (!state[k]) state[k] = base[k]; });
    var save = function () { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };
    save();

    function Q(t) { this.t = t; this.op = 'select'; this.f = []; this.ord = null; this.p = null; }
    Q.prototype.select = function () { return this; };
    Q.prototype.eq = function (c, v) { this.f.push([c, v]); return this; };
    Q.prototype.order = function (c, o) { this.ord = [c, o && o.ascending === false ? -1 : 1]; return this; };
    Q.prototype.limit = function (n) { this.lim = n; return this; };
    Q.prototype.insert = function (p) { this.op = 'insert'; this.p = p; return this; };
    Q.prototype.update = function (p) { this.op = 'update'; this.p = p; return this; };
    Q.prototype.delete = function () { this.op = 'delete'; return this; };
    Q.prototype.then = function (res, rej) { return Promise.resolve(this.run()).then(res, rej); };
    Q.prototype.run = function () {
      var self = this, rows = state[this.t];
      var match = function (r) { return self.f.every(function (x) { return r[x[0]] === x[1]; }); };
      if (this.op === 'select') {
        var out = rows.filter(match).map(function (r) { return JSON.parse(JSON.stringify(r)); });
        if (this.ord) {
          var c = this.ord[0], d = this.ord[1];
          out.sort(function (a, b) { return (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * d; });
        }
        if (this.lim) out = out.slice(0, this.lim);
        return { data: out, error: null };
      }
      if (this.op === 'insert') {
        var list = Array.isArray(this.p) ? this.p : [this.p];
        for (var i = 0; i < list.length; i++) {
          var r = JSON.parse(JSON.stringify(list[i]));
          if (this.t === 'department_members' && rows.some(function (x) { return x.department_id === r.department_id && x.user_id === r.user_id; }))
            return { data: null, error: { message: 'Questa persona è già nel dipartimento.' } };
          if (this.t === 'shift_assignments' && rows.some(function (x) { return x.shift_id === r.shift_id && x.user_id === r.user_id; }))
            return { data: null, error: { message: 'Persona già assegnata a questo turno.' } };
          if (this.t === 'event_responses' && rows.some(function (x) { return x.event_id === r.event_id && x.user_id === r.user_id; }))
            return { data: null, error: { message: 'Hai già risposto.' } };
          if (this.t === 'availability' && rows.some(function (x) { return x.user_id === r.user_id && x.day === r.day; })) continue;
          var def = { id: uid(), created_at: new Date().toISOString() };
          if (this.t === 'event_responses') def = {};
          if (this.t === 'notifications' && r.read == null) def.read = false;
          if (this.t === 'department_members' && !r.roles) def.roles = [];
          rows.push(Object.assign(def, r));
        }
        save(); return { data: null, error: null };
      }
      if (this.op === 'update') {
        var p = this.p;
        rows.filter(match).forEach(function (r) { Object.assign(r, JSON.parse(JSON.stringify(p))); });
        save(); return { data: null, error: null };
      }
      if (this.op === 'delete') {
        var gone = rows.filter(match).map(function (r) { return r.id; });
        state[this.t] = rows.filter(function (r) { return !match(r); });
        if (this.t === 'departments') {
          var sh = state.shifts.filter(function (x) { return gone.indexOf(x.department_id) >= 0; }).map(function (x) { return x.id; });
          var evg = state.events.filter(function (x) { return gone.indexOf(x.department_id) >= 0; }).map(function (x) { return x.id; });
          state.event_responses = state.event_responses.filter(function (x) { return evg.indexOf(x.event_id) < 0; });
          state.reminder_rules = state.reminder_rules.filter(function (x) { return gone.indexOf(x.department_id) < 0; });
          ['department_members', 'shifts', 'events', 'announcements', 'department_roles'].forEach(function (t) {
            state[t] = state[t].filter(function (x) { return gone.indexOf(x.department_id) < 0; });
          });
          state.shift_assignments = state.shift_assignments.filter(function (x) { return sh.indexOf(x.shift_id) < 0; });
        }
        if (this.t === 'announcements') state.notifications = state.notifications.filter(function (x) { return gone.indexOf(x.announcement_id) < 0; });
        if (this.t === 'events') state.event_responses = state.event_responses.filter(function (x) { return gone.indexOf(x.event_id) < 0; });
        if (this.t === 'shifts') {
          state.shift_assignments = state.shift_assignments.filter(function (x) { return gone.indexOf(x.shift_id) < 0; });
        }
        if (this.t === 'department_roles') {
          state.shift_assignments.forEach(function (a) { if (gone.indexOf(a.role_id) >= 0) a.role_id = null; });
          state.department_members.forEach(function (m) {
            m.roles = (m.roles || []).filter(function (x) { return gone.indexOf(x) < 0; });
          });
        }
        save(); return { data: null, error: null };
      }
    };

    return {
      from: function (t) { return new Q(t); },
      rpc: function (name, args) {
        if (name === 'find_profile_by_email') {
          var e = String(args.e || '').trim().toLowerCase();
          return Promise.resolve({
            data: state.profiles.filter(function (p) { return (p.email || '').toLowerCase() === e; })
              .map(function (p) { return { id: p.id, full_name: p.full_name, email: p.email }; }),
            error: null
          });
        }
        if (name === 'update_my_profile') {
          var me = state.profiles.find(function (p) { return p.id === localStorage.getItem(SK); });
          if (!me) return Promise.resolve({ data: null, error: { message: 'Non sei connesso.' } });
          me.full_name = args.n; me.phone = args.p; save();
          return Promise.resolve({ data: null, error: null });
        }
        if (name === 'announcement_recipient_ids') {
          return Promise.resolve({ data: state.notifications.filter(n => n.announcement_id === (args && args.ann)).map(n => ({ user_id: n.user_id })), error: null });
        }
        if (name === 'announcement_reads') {
          var byAnn = {};
          state.notifications.forEach(function (n) {
            if (!n.announcement_id) return;
            var g = byAnn[n.announcement_id] = byAnn[n.announcement_id] || { announcement_id: n.announcement_id, total: 0, read_count: 0, missing: [] };
            g.total++;
            if (n.read) g.read_count++;
            else {
              var p = state.profiles.find(function (x) { return x.id === n.user_id; });
              g.missing.push(p ? p.full_name : '—');
            }
          });
          return Promise.resolve({ data: Object.keys(byAnn).map(function (k) { return byAnn[k]; }), error: null });
        }
        if (name === 'busy_users') {
          var busy = {};
          state.shift_assignments.forEach(function (a) {
            if (a.status === 'declined') return;
            var s = state.shifts.find(function (x) { return x.id === a.shift_id; });
            if (s && s.published !== false && ymd(new Date(s.starts_at)) === args.d) busy[a.user_id] = true;
          });
          return Promise.resolve({ data: Object.keys(busy).map(function (u) { return { user_id: u }; }), error: null });
        }
        return Promise.resolve({ data: null, error: { message: 'Funzione non disponibile in demo' } });
      },
      auth: {
        getSession: function () {
          var id = localStorage.getItem(SK);
          var u = id && state.profiles.find(function (p) { return p.id === id; });
          return Promise.resolve({ data: { session: u ? { user: { id: u.id, email: u.email } } : null } });
        },
        signInWithPassword: function (o) {
          var em = String(o.email || '').trim().toLowerCase();
          var u = state.profiles.find(function (p) { return (p.email || '').toLowerCase() === em; });
          if (!u) return Promise.resolve({ data: null, error: { message: 'In demo usa uno degli account di prova.' } });
          localStorage.setItem(SK, u.id);
          return Promise.resolve({ data: {}, error: null });
        },
        signUp: function (o) {
          var em = String(o.email || '').trim().toLowerCase();
          if (state.profiles.some(function (p) { return (p.email || '').toLowerCase() === em; }))
            return Promise.resolve({ data: null, error: { message: 'Email già registrata.' } });
          var p = { id: uid(), email: em, full_name: (o.options && o.options.data && o.options.data.full_name) || '', phone: '', role: 'member', approved: false };
          state.profiles.push(p);
          // Come il trigger SQL: avvisa i pastori della nuova iscrizione da approvare
          state.profiles.filter(function (x) { return x.role === 'pastor'; }).forEach(function (x) {
            state.notifications.push({ id: uid(), user_id: x.id, kind: 'approval',
              title: 'Nuova iscrizione da approvare 🙋',
              body: (p.full_name || p.email) + ' si è registrato e aspetta la tua approvazione.',
              link: '#/people', read: false, created_at: new Date().toISOString() });
          });
          save();
          localStorage.setItem(SK, p.id);
          return Promise.resolve({ data: { session: { user: { id: p.id, email: p.email } } }, error: null });
        },
        resetPasswordForEmail: function () { return Promise.resolve({ data: {}, error: null }); },
        updateUser: function () { return Promise.resolve({ data: {}, error: null }); },
        signOut: function () { localStorage.removeItem(SK); return Promise.resolve({ error: null }); }
      },
      demoReset: function () { localStorage.removeItem(KEY); localStorage.removeItem(SK); state = seed(); save(); }
    };
  }
})();
