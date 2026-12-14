// Core: builds rooms, classes, an auto-generated plot and the flag list from the raw workbook data.
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DAY_START = 7 * 60, DAY_END = 21 * 60, STEP = 30;
const NSLOT = (DAY_END - DAY_START) / STEP;
const YEARS = ['1st', '2nd', '3rd', '4th'];

function normCode(s) { return String(s).replace(/[\s.\-]/g, '').toUpperCase(); }
function normRoom(s) {
  let k = String(s).toLowerCase().replace(/[\s\-]/g, '').replace(/(^|\D)0+(\d)/g, '$1$2');
  const m = k.match(/^r(\d+)$/); if (m) k = 'room' + m[1];
  if (/deftac/.test(k)) return 'deftac';
  if (/gym/.test(k)) return 'gym';
  return k;
}
const PLACEHOLDER = { asynchronous: 1, onlineclass: 1, tba: 1, lccmain: 1, maincampus: 1 };
function roomKind(k) {
  if (k === 'gym' || k === 'deftac' || k === 'fld') return 'gym';
  if (/^comlab/.test(k)) return 'comlab';
  if (k === 'chemlab') return 'chemlab';
  return 'lecture';
}
const STOP = { the: 1, of: 1, and: 1, in: 1, a: 1, to: 1, for: 1, with: 1, on: 1, an: 1 };
function tokens(s) { return String(s).toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(w => w && !STOP[w]); }
function similar(a, b) {
  const A = new Set(tokens(a)), B = new Set(tokens(b));
  if (!A.size || !B.size) return 0;
  let n = 0; A.forEach(w => { if (B.has(w)) n++; });
  return n / Math.min(A.size, B.size);
}
function fmtTime(min) {
  const h = Math.floor(min / 60), m = min % 60, ap = h >= 12 ? 'pm' : 'am', h12 = ((h + 11) % 12) + 1;
  return h12 + (m ? ':' + String(m).padStart(2, '0') : '') + ap;
}

function buildModel(data, opts) {
  opts = Object.assign({ labHours: 3 }, opts || {});
  const flags = [];
  const flag = (sev, cat, title, detail, ref) => flags.push({ sev, cat, title, detail, ref: ref || null });

  // ---------- rooms ----------
  const roomMap = new Map(), placeholders = [];
  data.rooms.forEach(r => {
    const k = normRoom(r.name);
    if (PLACEHOLDER[k]) { placeholders.push(r.name); return; }
    if (!roomMap.has(k)) roomMap.set(k, { id: k, name: r.name, aliases: [r.name], kind: roomKind(k), cap: r.cap || 0, programs: [], locs: [r.loc] });
    const m = roomMap.get(k);
    if (!m.aliases.includes(r.name)) m.aliases.push(r.name);
    if (!m.locs.includes(r.loc)) m.locs.push(r.loc);
    m.cap = Math.max(m.cap, r.cap || 0);
    r.programs.forEach(p => { if (!m.programs.includes(p)) m.programs.push(p); });
  });
  const rooms = [...roomMap.values()].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  rooms.forEach(r => {
    if (r.aliases.length > 1) flag('med', 'Rooms', 'Same room listed under ' + r.aliases.length + ' names', r.aliases.join('  ·  ') + ' — plotted as one room (“' + r.name + '”). Listed locations: ' + r.locs.join(', ') + '. If these are really separate rooms, they need distinct names.', { type: 'room', id: r.id });
    if (!r.programs.length) flag('low', 'Rooms', 'Room has no program assigned', r.name + ' has an empty “Programs Using” cell.', { type: 'room', id: r.id });
  });
  if (placeholders.length) flag('med', 'Rooms', placeholders.length + ' room entries are not physical rooms', placeholders.join(', ') + ' are in the Rooms sheet with a capacity, but they are placeholders or whole campuses, so nothing can be plotted in them.');
  const comlabs = rooms.filter(r => r.kind === 'comlab');
  if (comlabs.length > 2) flag('med', 'Rooms', comlabs.length + ' different computer-lab names', comlabs.map(r => r.aliases.join(' = ')).join('  ·  ') + ' — the list mixes plain, (MAIN) and (ANNEX) names. Each is plotted as its own lab; confirm how many labs really exist, or the lab capacity shown here is overstated.');
  const locKeys = {};
  data.rooms.forEach(r => { const k = r.loc.toLowerCase().replace(/ building$/, ''); (locKeys[k] = locKeys[k] || new Set()).add(r.loc); });
  Object.values(locKeys).forEach(s => { if (s.size > 1) flag('low', 'Rooms', 'Location spelled ' + s.size + ' ways', [...s].join('  ·  ') + ' appear to be the same location.'); });
  const nos = data.rooms.map(r => r.no).filter(n => typeof n === 'number');
  const missing = []; for (let i = Math.min(...nos); i <= Math.max(...nos); i++) if (!nos.includes(i)) missing.push(i);
  if (missing.length) flag('low', 'Rooms', 'Room numbering skips ' + missing.length + ' rows', 'No. ' + missing.join(', ') + ' are missing from the Rooms sheet — rooms may have been deleted or left out.');
  const unknownRooms = {};
  data.teachers.forEach(t => t.rooms.forEach(n => { const k = normRoom(n); if (!PLACEHOLDER[k] && !roomMap.has(k)) (unknownRooms[n] = unknownRooms[n] || []).push(t.name); }));
  Object.keys(unknownRooms).forEach(n => flag('med', 'Rooms', 'Room “' + n + '” is used by teachers but is not in the Rooms sheet', 'Used in 1st sem by: ' + unknownRooms[n].join('; ') + '.'));

  // ---------- teachers ----------
  const programsInProspectus = new Set(data.subjects.map(s => s.program));
  const teachers = data.teachers.map(t => ({
    id: t.name, name: t.name, role: t.role, dept: t.dept, programs: t.programs,
    subjects: t.subjects.map(s => { const i = s.indexOf(' - '); return { code: i < 0 ? s : s.slice(0, i), title: i < 0 ? '' : s.slice(i + 3) }; }),
    load: 0
  }));
  const teacherById = new Map(teachers.map(t => [t.id, t]));
  data.teachers.forEach((t, i) => {
    const T = teachers[i];
    if (typeof t.nSubjects === 'number' && t.nSubjects !== T.subjects.length) flag('low', 'Teachers', 'Subject count does not match the list', t.name + ': “No. of Distinct Subjects” says ' + t.nSubjects + ' but ' + T.subjects.length + ' are listed.', { type: 'teacher', id: T.id });
    const seen = {};
    T.subjects.forEach(s => { const k = normCode(s.code); (seen[k] = seen[k] || []).push(s.code + ' – ' + s.title); });
    const dup = Object.values(seen).filter(v => v.length > 1);
    if (dup.length) flag('low', 'Teachers', 'Same subject counted more than once', t.name + ': ' + dup.map(v => v.join('  /  ')).join('; ') + ' — spelling variants of one code are counted as separate subjects.', { type: 'teacher', id: T.id });
    const bad = t.programs.filter(p => !programsInProspectus.has(p));
    if (bad.length) flag('low', 'Teachers', 'Program not in the prospectus', t.name + ' handles ' + bad.join(', ') + ', which has no subjects in the 2nd-sem sheet.', { type: 'teacher', id: T.id });
    if (/, [a-z]/.test(t.name)) flag('low', 'Teachers', 'Name not capitalised', t.name, { type: 'teacher', id: T.id });
  });
  const teachIndex = new Map();
  teachers.forEach(t => t.subjects.forEach(s => { const k = normCode(s.code); if (!teachIndex.has(k)) teachIndex.set(k, []); teachIndex.get(k).push({ t, title: s.title }); }));

  // ---------- subjects -> classes ----------
  const byCode = new Map();
  data.subjects.forEach(s => { const k = normCode(s.code); if (!byCode.has(k)) byCode.set(k, []); byCode.get(k).push(s); });
  byCode.forEach((list, k) => {
    const spell = [...new Set(list.map(s => s.code))];
    if (spell.length > 1) flag('low', 'Subjects', 'Course code spelled ' + spell.length + ' ways', spell.join('  ·  ') + ' (' + [...new Set(list.map(s => s.program))].join(', ') + ').');
    const titles = [];
    list.forEach(s => { if (!titles.some(t => similar(t.title, s.title) >= 0.6)) titles.push(s); });
    if (titles.length > 1) flag('med', 'Subjects', 'Code ' + list[0].code + ' is used for ' + titles.length + ' different subjects', titles.map(s => '“' + s.title + '” (' + s.program + ' ' + s.year + ')').join('  ·  '));
    else { const tv = [...new Set(list.map(s => s.title))]; if (tv.length > 1) flag('low', 'Subjects', 'Title of ' + list[0].code + ' worded ' + tv.length + ' ways', tv.join('  ·  ')); }
  });
  const blockMap = new Map();
  const classes = [];
  const pickCache = {};
  data.subjects.forEach((s, i) => {
    const blockId = s.program + ' · ' + s.year + ' year';
    if (!blockMap.has(blockId)) blockMap.set(blockId, { id: blockId, program: s.program, year: s.year, units: 0, curricula: [] });
    const b = blockMap.get(blockId); b.units += Number(s.units) || 0;
    if (!b.curricula.includes(s.curriculum)) b.curricula.push(s.curriculum);
    const isLab = /lab/i.test(s.type), units = Number(s.units) || 0, nc = normCode(s.code);
    const c = { id: 'c' + i, row: s.row, program: s.program, year: s.year, block: blockId, code: s.code, title: s.title, units, type: s.type, curriculum: s.curriculum, teacher: null, teacherNote: '', need: 'lecture', durs: [], paired: false, preferSat: false, off: false, notes: [] };
    if (units >= 6) { c.off = true; }
    else if (/^(PE|PATHFIT)\d/.test(nc)) { c.need = 'gym'; c.durs = [units * 60]; }
    else if (isLab) {
      c.need = (s.program === 'BSCrim' && !/cyber/i.test(s.title)) ? 'chemlab' : 'comlab';
      const h = units * opts.labHours, n = Math.ceil(h / 3);
      for (let j = 0; j < n; j++) c.durs.push(Math.round(h / n * 2) * 30);
    }
    else if (/^NSTP/.test(nc)) { c.durs = [units * 60]; c.preferSat = true; }
    else if (units === 3) { c.durs = [90, 90]; c.paired = true; }
    else { const n = Math.ceil(units / 2); for (let j = 0; j < n; j++) c.durs.push(Math.round(units / n * 2) * 30); }
    c.hours = c.durs.reduce((a, b) => a + b, 0) / 60;
    classes.push(c);
    if (c.off) flag('med', 'Not plotted', s.code + ' – ' + s.title + ' is not given a room', s.program + ' ' + s.year + ' year, ' + units + ' units (' + s.type + '). Treated as off-campus / practicum work. If it meets on campus, it needs hours and a room.', { type: 'class', id: c.id });
  });
  const blocks = [...blockMap.values()];
  blocks.forEach(b => {
    if (b.units > 26) flag('low', 'Subjects', b.id + ' carries ' + b.units + ' units', 'That is a heavy load for one semester — check for subjects listed under the wrong year or semester.', { type: 'block', id: b.id });
  });
  [...programsInProspectus].forEach(p => {
    const have = blocks.filter(b => b.program === p).map(b => b.year);
    const miss = YEARS.filter(y => !have.includes(y));
    if (miss.length) flag('low', 'Subjects', p + ' has no subjects for ' + miss.join(', ') + ' year', 'Nothing to plot for these year levels — either there are no students or the prospectus rows are missing.');
    const cur = [...new Set(blocks.filter(b => b.program === p).flatMap(b => b.curricula))];
    if (cur.length > 1) flag('low', 'Subjects', p + ' mixes ' + cur.length + ' curricula', cur.join('  ·  '));
  });
  // lecture row and lab row of one subject in the same block
  const pairKey = {};
  classes.forEach(c => { const k = c.block + '|' + normCode(c.code); (pairKey[k] = pairKey[k] || []).push(c); });
  Object.values(pairKey).forEach(v => { if (v.length > 1) v.forEach(c => c.notes.push('Listed as ' + v.length + ' rows (' + v.map(x => x.type + ' ' + x.units + 'u').join(' + ') + ') — plotted as separate lecture and lab meetings.')); });

  // ---------- teacher matching (only what the 1st-sem list supports) ----------
  const order = classes.filter(c => !c.off).sort((a, b) => b.hours - a.hours);
  order.forEach(c => {
    const pk = c.block + '|' + normCode(c.code);
    if (pickCache[pk]) { c.teacher = pickCache[pk]; teacherById.get(c.teacher).load += c.hours; c.teacherNote = 'Same teacher as the other part of this subject.'; return; }
    const cand = teachIndex.get(normCode(c.code)) || [];
    const good = cand.filter(x => similar(x.title, c.title) >= 0.6);
    if (!good.length) {
      if (cand.length) flag('low', 'Teachers', c.code + ' matches a 1st-sem code with a different title', '2nd sem: “' + c.title + '” (' + c.block + '). 1st sem: ' + [...new Set(cand.map(x => '“' + x.title + '” – ' + x.t.name))].join('; ') + '. No teacher was assumed.', { type: 'class', id: c.id });
      return;
    }
    const uniq = [...new Set(good.map(x => x.t))].filter(t => t.load + c.hours <= 30);
    if (!uniq.length) return;
    uniq.sort((a, b) => (b.programs.includes(c.program) - a.programs.includes(c.program)) || (a.load - b.load));
    const t = uniq[0];
    c.teacher = t.id; t.load += c.hours; pickCache[pk] = t.id;
    c.teacherNote = 'Assumed: taught the same subject in 1st sem' + (t.programs.includes(c.program) ? '' : ' (for another program)') + '.';
  });
  const noTeacher = classes.filter(c => !c.off && !c.teacher);
  if (noTeacher.length) flag('high', 'Teachers', noTeacher.length + ' of ' + classes.filter(c => !c.off).length + ' plotted subjects have no teacher', 'The workbook lists only 1st-sem teaching loads. A teacher is shown only where the same subject was taught in 1st sem; the rest are plotted with no teacher, so teacher clashes cannot be checked for them.');

  // ---------- auto plot ----------
  const occ = { room: new Map(), block: new Map(), teacher: new Map() };
  const grid = (m, k) => { if (!m.has(k)) m.set(k, new Uint8Array(6 * NSLOT)); return m.get(k); };
  const free = (g, d, s, n) => { if (s < 0 || s + n > NSLOT) return false; for (let i = 0; i < n; i++) if (g[d * NSLOT + s + i]) return false; return true; };
  const fill = (g, d, s, n) => { for (let i = 0; i < n; i++) g[d * NSLOT + s + i] = 1; };
  const dayLoad = (g, d) => { let n = 0; for (let i = 0; i < NSLOT; i++) n += g[d * NSLOT + i]; return n; };
  const roomLoad = id => { const g = grid(occ.room, id); let n = 0; for (let i = 0; i < g.length; i++) n += g[i]; return n; };
  const timeCost = (s, n) => {
    let c = s * 0.5;
    const a = DAY_START + s * STEP, b = a + n * STEP;
    if (a < 13 * 60 && b > 12 * 60) c += 5;
    if (b > 18 * 60) c += 8 + (b - 18 * 60) / 30;
    return c;
  };
  const sessions = [];
  const rank = { chemlab: 0, comlab: 0, gym: 1, lecture: 2 };
  const blockHours = {}; classes.forEach(c => blockHours[c.block] = (blockHours[c.block] || 0) + c.hours);
  const queue = classes.filter(c => !c.off).sort((a, b) => (rank[a.need] - rank[b.need]) || (b.preferSat - a.preferSat) || (Math.max(...b.durs) - Math.max(...a.durs)) || (blockHours[b.block] - blockHours[a.block]));
  const PAIRS = [[0, 3], [1, 4], [2, 5], [0, 2], [1, 3], [2, 4], [3, 5], [0, 4], [1, 5], [0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [0, 5]];
  queue.forEach(c => {
    const bg = grid(occ.block, c.block), tg = c.teacher ? grid(occ.teacher, c.teacher) : null;
    let pool = rooms.filter(r => r.kind === c.need);
    if (c.need === 'gym' && c.program === 'BSCrim') pool = pool.slice().sort((a, b) => (b.id === 'deftac') - (a.id === 'deftac'));
    let fallback = false;
    const tryPlace = (pool, durs, paired) => {
      const cand = pool.map(r => ({ r, own: r.programs.includes(c.program) ? 0 : 1, load: roomLoad(r.id) }))
        .sort((a, b) => (a.own - b.own) || (a.load - b.load));
      let best = null;
      const ok = (rg, d, s, n) => free(rg, d, s, n) && free(bg, d, s, n) && (!tg || free(tg, d, s, n));
      cand.forEach((x, ri) => {
        const rg = grid(occ.room, x.r.id), rc = x.own * 12 + Math.min(ri, 6) * 0.3;
        if (paired) {
          const n = durs[0] / STEP;
          PAIRS.forEach((p, pi) => {
            for (let s = 0; s + n <= NSLOT; s++) {
              if (!ok(rg, p[0], s, n) || !ok(rg, p[1], s, n)) continue;
              const cost = rc + timeCost(s, n) + (dayLoad(bg, p[0]) + dayLoad(bg, p[1])) * 0.6 + (pi > 2 ? 6 : 0) + (p.includes(5) ? 2 : 0);
              if (!best || cost < best.cost) best = { cost, room: x.r.id, slots: [[p[0], s], [p[1], s]] };
            }
          });
        } else {
          const n = durs[0] / STEP;
          for (let d = 0; d < 6; d++) for (let s = 0; s + n <= NSLOT; s++) {
            if (!ok(rg, d, s, n)) continue;
            const cost = rc + timeCost(s, n) + dayLoad(bg, d) * 1.2 + (c.preferSat ? (d === 5 ? -20 : 0) : (d === 5 ? 3 : 0));
            if (!best || cost < best.cost) best = { cost, room: x.r.id, slots: [[d, s]] };
          }
        }
      });
      return best;
    };
    const commit = (best, durs) => best.slots.forEach((sl, i) => {
      const n = durs[i] / STEP;
      fill(grid(occ.room, best.room), sl[0], sl[1], n); fill(bg, sl[0], sl[1], n); if (tg) fill(tg, sl[0], sl[1], n);
      sessions.push({ id: c.id + '-' + sessions.length, classId: c.id, day: sl[0], start: DAY_START + sl[1] * STEP, dur: durs[i], room: best.room, auto: true });
    });
    const placeAll = (pool) => {
      if (c.paired) { const b = tryPlace(pool, c.durs, true); if (b) { commit(b, c.durs); return true; } }
      // one meeting at a time (also the fallback when a pair cannot share a time)
      const done = [];
      for (let i = 0; i < c.durs.length; i++) {
        const b = tryPlace(pool, [c.durs[i]], false);
        if (!b) return done.length === 0 ? false : (c.durs.slice(i).forEach(d => sessions.push({ id: c.id + '-' + sessions.length, classId: c.id, day: null, start: null, dur: d, room: null, auto: true })), true);
        commit(b, [c.durs[i]]); done.push(b);
      }
      return true;
    };
    if (!pool.length || !placeAll(pool)) {
      fallback = c.need !== 'lecture';
      if (!placeAll(rooms.filter(r => r.kind === 'lecture'))) c.durs.forEach(d => sessions.push({ id: c.id + '-' + sessions.length, classId: c.id, day: null, start: null, dur: d, room: null, auto: true }));
    }
    c.fallback = fallback;
  });

  return { rooms, classes, blocks, teachers, sessions, flags, opts };
}

// Live checks on the plot as it currently stands (re-run after every move).
function checkPlot(model, sessions) {
  const cls = new Map(model.classes.map(c => [c.id, c])), rm = new Map(model.rooms.map(r => [r.id, r]));
  const out = new Map(sessions.map(s => [s.id, []]));
  const add = (s, sev, kind, text) => out.get(s.id).push({ sev, kind, text });
  const groups = { room: {}, block: {}, teacher: {} };
  sessions.forEach(s => {
    const c = cls.get(s.classId);
    if (s.day == null || !s.room) { add(s, 'high', 'unplaced', 'Not plotted — no free room and time was found.'); return; }
    if (s.start < DAY_START || s.start + s.dur > DAY_END) add(s, 'high', 'hours', 'Outside operating hours (7am–9pm).');
    const r = rm.get(s.room);
    if (r && c.need !== 'lecture' && r.kind !== c.need) add(s, 'med', 'roomtype', 'Needs a ' + ({ comlab: 'computer lab', chemlab: 'science lab', gym: 'gym / field' })[c.need] + ' but is in ' + r.name + '.');
    (groups.room[s.day + '|' + s.room] = groups.room[s.day + '|' + s.room] || []).push(s);
    (groups.block[s.day + '|' + c.block] = groups.block[s.day + '|' + c.block] || []).push(s);
    if (c.teacher) (groups.teacher[s.day + '|' + c.teacher] = groups.teacher[s.day + '|' + c.teacher] || []).push(s);
  });
  const label = { room: 'Room double-booked with ', block: 'Same students also have ', teacher: 'Teacher also has ' };
  Object.keys(groups).forEach(g => Object.values(groups[g]).forEach(list => {
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (a.start < b.start + b.dur && b.start < a.start + a.dur) {
        const ca = cls.get(a.classId), cb = cls.get(b.classId);
        add(a, 'high', g, label[g] + cb.code + ' (' + cb.block + ') ' + fmtTime(b.start) + '–' + fmtTime(b.start + b.dur) + '.');
        add(b, 'high', g, label[g] + ca.code + ' (' + ca.block + ') ' + fmtTime(a.start) + '–' + fmtTime(a.start + a.dur) + '.');
      }
    }
  }));
  // students with a very long day
  const day = {};
  sessions.forEach(s => { if (s.day == null) return; const k = s.day + '|' + cls.get(s.classId).block; day[k] = (day[k] || 0) + s.dur; });
  const longDays = Object.keys(day).filter(k => day[k] > 9 * 60).map(k => ({ day: +k.split('|')[0], block: k.split('|')[1], hours: day[k] / 60 }));
  return { bySession: out, longDays };
}

if (typeof module !== 'undefined') module.exports = { buildModel, checkPlot, DAYS, DAY_START, DAY_END, STEP, NSLOT, fmtTime, normRoom, normCode };
