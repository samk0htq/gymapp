// Gym Reps: free iPhone lock screen widget and tracker, for the Scriptable app.
// Your log stays on this phone in Scriptable's folder, with a copy in your iCloud Drive if you use it.
const APP = "https://samk0htq.github.io/gymapp/";
const VERSION = 10; // raise this with every change, or phones are not offered the update

const TYPES = { push: "Chest and shoulders", pull: "Back and arms", legs: "Legs", abs: "Abs", full: "Full body", rest: "Rest day" };
// the same lists as the tracker; the first five are a new user's plan for the day
const LIB = {
  push: ["Bench press", "Incline dumbbell press", "Chest fly", "Push-up", "Shoulder press", "Lateral raise", "Rear delt fly", "Tricep pushdown"],
  pull: ["Lat pulldown", "Seated cable row", "Dumbbell row", "Pull-up", "Face pull", "Bicep curl", "Hammer curl", "Tricep extension"],
  legs: ["Squat", "Leg press", "Romanian deadlift", "Leg extension", "Leg curl", "Hip thrust", "Walking lunge", "Calf raise"],
  abs: ["Crunch", "Cable crunch", "Hanging leg raise", "Lying leg raise", "Russian twist", "Bicycle crunch", "Plank", "Side plank"],
  full: ["Squat", "Bench press", "Deadlift", "Seated cable row", "Shoulder press", "Plank"], rest: [],
};
// the lock screen picker: muscle group, then exercise
const GROUPS = {
  Chest: ["Bench press", "Incline dumbbell press", "Chest fly", "Push-up"],
  Shoulders: ["Shoulder press", "Lateral raise", "Rear delt fly", "Face pull"],
  Back: ["Lat pulldown", "Seated cable row", "Dumbbell row", "Pull-up", "Deadlift"],
  Arms: ["Bicep curl", "Hammer curl", "Tricep pushdown", "Tricep extension"],
  Legs: LIB.legs, Abs: LIB.abs,
};
const TODAY = { push: ["Chest", "Shoulders"], pull: ["Back", "Arms"], legs: ["Legs"], abs: ["Abs"] };
const TIMED = ["Plank", "Side plank"];
const LB = 0.45359237;
const fm = FileManager.local(), dir = fm.documentsDirectory();
const DATA = fm.joinPath(dir, "gym-data.json"), PAGE = fm.joinPath(dir, "gym-page.html"), DRAFT = fm.joinPath(dir, "gym-draft.json");

// ---- the log ----
const iso = d => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const key = n => n.trim().toLowerCase();
const good = e => e.sets.filter(s => s.r > 0);
const empty = () => ({ v: 1, cfg: { split: ["push", "pull", "legs", "abs", "push", "pull", "rest"], unit: "kg" }, days: {} });

async function load() {
  if (fm.fileExists(DATA)) return JSON.parse(fm.readString(DATA));
  if (config.runsInApp) try { // after a reinstall, bring the iCloud copy back
    const c = FileManager.iCloud(), f = c.joinPath(c.documentsDirectory(), "gym-data.json");
    if (c.fileExists(f)) { await c.downloadFileFromiCloud(f); const text = c.readString(f); JSON.parse(text); fm.writeString(DATA, text); return JSON.parse(text); }
  } catch (e) { console.log("No iCloud copy: " + e); }
  return empty();
}
function save(text) {
  const o = JSON.parse(text);
  if (!o || !o.days) throw new Error("Not a gym log");
  fm.writeString(DATA, text);
}
function copyToCloud() {
  try { const c = FileManager.iCloud(); c.writeString(c.joinPath(c.documentsDirectory(), "gym-data.json"), fm.readString(DATA)); } catch (e) { console.log("No iCloud copy: " + e); }
}
const last = (log, name, day) => {
  for (const s of Object.keys(log.days).sort().reverse()) if (s < day) {
    const sets = log.days[s].entries.filter(e => key(e.name) === key(name)).flatMap(good);
    if (sets.length) return { sets, timed: !!log.days[s].entries.find(e => key(e.name) === key(name)).timed };
  }
  return null;
};
// what the widget buttons have changed but not recorded yet: { day, name, i, w, r, kg, last }
function draft() {
  try { const d = JSON.parse(fm.readString(DRAFT)); if (d.day === iso(new Date())) return d; } catch (e) { /* none yet */ }
  return { day: iso(new Date()) };
}
const keep = d => fm.writeString(DRAFT, JSON.stringify(d));

// the next set to do today, filled in from last time
function next(log, d = draft()) {
  const now = new Date(), day = iso(now), own = log.days[day], entries = own ? own.entries : [];
  const type = own ? own.type : log.cfg.split[(now.getDay() + 6) % 7];
  const before = Object.keys(log.days).filter(s => s < day && log.days[s].type === type && log.days[s].entries.some(e => good(e).length)).sort().pop();
  const add = (list, more) => { for (const n of more) if (!list.some(m => key(m) === key(n))) list.push(n); return list; };
  const hide = log.cfg.hide || [], show = list => list.filter(n => !hide.includes(key(n)));
  const today = add(entries.map(e => e.name), before ? log.days[before].entries.filter(e => good(e).length).map(e => e.name).filter(n => !hide.includes(key(n))) : show(LIB[type]).slice(0, 5));
  const all = add(add([...today], show([...LIB[type], ...Object.values(LIB).flat()])), show(Object.keys(log.days).sort().reverse().flatMap(s => log.days[s].entries.map(e => e.name))));
  const at = e => { const i = e.sets.findIndex(s => !(s.r > 0)); return i < 0 ? e.sets.length : i; };
  const find = n => entries.find(e => key(e.name) === key(n));
  const name = d.name || today.find(n => { const e = find(n); return !e || at(e) < e.sets.length; });
  const out = { day, type, all, hide, sets: entries.reduce((t, e) => t + good(e).length, 0), reps: entries.reduce((t, e) => t + (e.timed ? 0 : good(e).reduce((a, s) => a + s.r, 0)), 0) };
  if (!name) return out;
  const p = last(log, name, day), e = find(name) || { id: "s" + Date.now(), name, timed: p ? p.timed : TIMED.includes(name), sets: p ? p.sets.map(s => ({ w: s.w, r: null })) : [0, 0, 0].map(() => ({ w: null, r: null })) };
  const i = at(e), b = e.sets[i - 1], q = p && p.sets[i], z = p && p.sets[p.sets.length - 1], pick = (...a) => a.find(x => x != null);
  const mine = d.name === name && d.i === i, known = !!(p || b);
  return { ...out, name, e, i, of: e.sets.length, known, kg: mine && !!d.kg,
    w: mine && d.w !== undefined ? d.w : pick(e.sets[i] && e.sets[i].w, b && b.w, q && q.w, z && z.w, null),
    r: (mine && d.r) || (q && q.r) || (b && b.r) || (z && z.r) || (e.timed ? 30 : 10) };
}
const amount = (log, n) => {
  const u = log.cfg.unit, w = n.w ? Math.round((u === "lb" ? n.w / LB : n.w) * 10) / 10 + " " + u + " × " : "";
  return w + n.r + (n.e.timed ? " sec" : w ? "" : " reps");
};

// ---- opening the tracker ----
// Everything the page needs is in the page itself: nothing here waits for the internet once it is saved on the phone.
const right = html => html.includes('id="dial"') && html.includes("host.next");
async function download() {
  const r = new Request(APP); r.timeoutInterval = 12;
  const html = await r.loadString();
  if (r.response.statusCode !== 200 || !right(html)) throw new Error("the page did not download properly");
  fm.writeString(PAGE, html);
  return html;
}
const timers = []; // kept, so that a running timer is not cleaned up
const wait = async ms => { const end = Date.now() + ms; while (Date.now() < end) await new Promise(ok => timers.push(Timer.schedule(Math.max(50, end - Date.now()), false, ok))); };
async function say(title, message) { const a = new Alert(); a.title = title; a.message = message + "\n\nYour saved sets are safe."; a.addCancelAction("OK"); await a.present(); }

// ---- updates: looked for while the tracker is open, and installed only when Update is tapped ----
async function findUpdate() {
  const r = new Request(APP + "GymReps.js?now=" + Date.now()); r.timeoutInterval = 12;
  const code = await r.loadString(), v = /^const VERSION = (\d+);/m.exec(code);
  if (r.response.statusCode !== 200 || !v || +v[1] <= VERSION) return null;
  if (!code.startsWith("// Gym Reps") || !code.trimEnd().endsWith("Script.complete();")) throw new Error("the update did not download properly");
  new (Object.getPrototypeOf(async () => {}).constructor)(code); // reads it for mistakes, without running it
  return code;
}
async function offerUpdate(code) {
  const a = new Alert(); a.title = "Update available"; a.message = "There is a new version of your gym widget. Your saved sets and exercise choices stay. If you changed the code yourself, those changes are replaced.";
  a.addAction("Update"); a.addCancelAction("Not now");
  if (await a.present() !== 0) return;
  try {
    const mine = module.filename, disk = /iCloud~/.test(mine) ? FileManager.iCloud() : fm;
    fm.writeString(fm.joinPath(dir, "gym-previous-version.js"), disk.readString(mine));
    disk.writeString(mine, code);
    if (disk.readString(mine) !== code) throw new Error("the script could not be changed");
    await download().catch(e => console.log("No new page: " + e));
    await say("Updated", "The widget changes by itself in a few minutes.");
  } catch (e) { await say("Could not update", "Copy the code by hand from " + APP + "setup.html (" + e.message + ")"); }
}

async function openTracker(log) {
  let html = fm.fileExists(PAGE) ? fm.readString(PAGE) : "";
  const saved = right(html);
  const current = saved && html.includes('id="pick"'); // an older page still works, but lacks the exercise choices
  try { if (!current) html = await download(); } catch (e) { if (!saved) return say("Could not download the tracker", "Check your internet connection, then press play again. (" + e.message + ")"); }
  if (current) download().catch(e => console.log("No update: " + e)); // the newest version is used next time

  const safe = o => JSON.stringify(o).replace(/</g, "\\u003c");
  // an error inside the page is written on the page, so it can never be just a dark screen
  const inject = "<script>window.GYM={quick:true,sync:true,data:" + safe(log) + "};window.onerror=function(m,f,l){var d=document.createElement('p');d.style.cssText='position:fixed;z-index:99;top:60px;left:16px;right:16px;margin:0;padding:14px;border-radius:10px;background:#ffd23f;color:#0d1833;font:16px -apple-system';d.textContent='Tracker error: '+m+' (line '+l+'). Your saved sets are safe.';document.body.appendChild(d)}</" + "script>";
  // web fonts and icons would make it wait for the network
  html = html.replace(/<link [^>]*>/g, "").replace(/@font-face\s*\{[^}]*\}/g, "");
  const at = html.indexOf("<body>") + 6, full = html.slice(0, at) + inject + html.slice(at), file = fm.joinPath(fm.temporaryDirectory(), "gym-open.html");
  // Never show the web view before the page in it runs. If loading the text gets stuck, load it as a file instead.
  const start = async how => {
    const v = new WebView();
    const go = async () => {
      if (how === "file") { fm.writeString(file, full); await v.loadFile(file); } else await v.loadHTML(full, APP);
      return v.evaluateJavaScript("window.GYM && typeof window.GYM.next === 'function' ? 'ready' : 'not ready: ' + document.readyState");
    };
    let state;
    try { state = await Promise.race([go(), wait(8000).then(() => "took too long")]); } catch (e) { state = e.message || String(e); }
    if (state === "ready") return v;
    problems.push(how + " " + state);
  };
  const problems = [], wv = await start("text") || await start("file");
  if (!wv) { if (fm.fileExists(PAGE)) fm.remove(PAGE); return say("The tracker did not start", "Press play again to download a fresh copy. If you see this twice, send a screenshot. (" + problems.join("; ") + ")"); }

  // The page hands over the log after every change. Only one call can wait at a time.
  // It asks for a sync when it comes back into view, as the widget may have recorded sets meanwhile.
  const listen = async () => {
    for (;;) {
      const text = await wv.evaluateJavaScript("window.GYM.next(completion)", true);
      if (text === "sync") await wv.evaluateJavaScript("window.GYM.load(" + safe(await load()) + ");1");
      else save(text);
    }
  };
  listen().catch(e => console.log(e));
  const update = findUpdate().catch(e => { console.log("No update: " + e); return null; });
  await wv.present(true);
  await wait(400); // let a last change arrive
  if (fm.fileExists(DATA)) copyToCloud();
  const code = await Promise.race([update, wait(3000)]);
  if (code) await offerUpdate(code);
}

// ---- recording without opening anything ----
function record(log) {
  const n = next(log), d = log.days[n.day] || (log.days[n.day] = { date: n.day, type: n.type, entries: [] });
  if (!d.entries.includes(n.e)) d.entries.push(n.e);
  const old = n.e.sets[n.i] ? n.e.sets[n.i].w : null;
  n.e.sets[n.i] = { w: n.w || null, r: n.r };
  for (const s of n.e.sets.slice(n.i + 1)) if (!(s.r > 0) && (s.w == null || s.w === old)) s.w = n.w || null;
  save(JSON.stringify(log));
  // stay on this exercise until its sets are done
  keep({ day: n.day, name: n.i + 1 < n.e.sets.length ? n.name : undefined, last: { name: n.name, i: n.i } });
  return n.name + ", set " + (n.i + 1) + ": " + amount(log, n);
}
function fromShortcut(log) {
  const n = next(log);
  if (!n.name) return n.type === "rest" ? "Rest day. Nothing to record." : "Everything planned for today is done.";
  return n.known ? record(log) : "Record " + n.name + " once in the app first, so I know your weight.";
}
function press(log, id) {
  const d = draft(), n = next(log, d);
  if (id === "undo") {
    const e = d.last && log.days[n.day] && log.days[n.day].entries.find(x => key(x.name) === key(d.last.name)), s = e && e.sets[d.last.i];
    if (s) { s.r = null; save(JSON.stringify(log)); keep({ day: n.day, name: e.name }); }
    return;
  }
  // the picker: menu is "" for the groups, or the group that is open
  if (id === "menu" || id === "page" || id.startsWith("group|")) {
    return keep({ ...d, name: n.name, menu: id === "menu" ? "" : id === "page" ? d.menu : id.slice(6), page: id === "page" ? (d.page || 0) + 1 : 0, at: Date.now() });
  }
  if (id === "close") return keep({ ...d, menu: undefined });
  if (id.startsWith("pick|")) return keep({ day: n.day, name: id.slice(5), last: d.last });
  if (id === "next" || id === "back") {
    const i = n.name ? n.all.findIndex(x => key(x) === key(n.name)) : -1;
    return n.all.length && keep({ day: n.day, name: n.all[id === "next" ? (i + 1) % n.all.length : (Math.max(i, 0) + n.all.length - 1) % n.all.length], last: d.last });
  }
  if (!n.name) return;
  if (id === "record") return record(log);
  const to = { day: n.day, name: n.name, i: n.i, w: n.w, r: n.r, kg: n.kg, last: d.last };
  if (id === "mode") to.kg = !n.kg;
  else {
    const [, what, value, ...rest] = id.split("|"), name = rest.join("|");
    if (name !== n.name) return; // the widget was out of date: it is only drawn again
    if (what === "kg") to.w = +value ? (log.cfg.unit === "lb" ? value * LB : +value) : null;
    else to.r = Math.max(1, +value);
  }
  keep(to);
}

// ---- widgets ----
// Taps outside the buttons follow the widget's own "When Interacting" setting, which should be Run Script.
function widget(log, family) {
  const n = next(log), d = draft(), w = new ListWidget(), lock = (family || "").startsWith("accessory");
  w.refreshAfterDate = new Date(Date.now() + 15 * 60e3);
  const text = (to, s, font, color) => { const t = to.addText(s); t.font = font; t.minimumScaleFactor = 0.6; t.lineLimit = 1; if (color === "dim") { t.textOpacity = 0.65; if (!lock) t.textColor = Color.white(); } else if (color) t.textColor = color; return t; };
  const head = n.name || (n.type === "rest" ? "Rest day" : "Done for today");
  if (family === "accessoryInline") { text(w, n.name ? head + " " + amount(log, n) : head, Font.body()); return w; }
  if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    text(w, String(n.sets), Font.boldSystemFont(22)).centerAlignText();
    text(w, n.sets === 1 ? "set" : "sets", Font.systemFont(11)).centerAlignText();
    return w;
  }
  // on the lock screen no text colour is set, so iPhone gives it the colour picked for the clock and wallpaper
  const white = lock ? null : Color.white(), dim = "dim", bright = lock ? null : new Color("#FFD23F");
  const act = (stack, label, id) => { if (typeof stack.setAction === "function") stack.setAction(label, { id }); };
  // two rows: ‹ exercise ›, then a dial of three numbers and ✓. A tap on the middle switches the dial between reps and weight.
  const lb = log.cfg.unit === "lb", unit = w0 => (w0 ? Math.round((lb ? w0 / LB : w0) * 10) / 10 : 0);
  // one number of a dial. Its action holds the value and the exercise, so a tap on an outdated widget cannot change another exercise.
  const turn = (row, kg, by, width, high = 33, size = 14) => {
    const c = row.addStack(); c.size = new Size(width, high); c.cornerRadius = 8; c.centerAlignContent();
    const to = kg ? unit(n.w) + by * (lb ? 5 : 2.5) : n.r + by * (n.e.timed ? 5 : 1);
    if (to < (kg ? 0 : 1)) return;
    c.backgroundColor = new Color("#FFFFFF", Math.abs(by) > 1 ? 0.08 : 0.15);
    text(c, String(to), Font.semiboldSystemFont(size), Math.abs(by) > 1 ? dim : white);
    act(c, to + (kg ? " " + log.cfg.unit : n.e.timed ? " seconds" : " reps"), ["set", kg ? "kg" : "reps", to, n.name].join("|"));
  };
  const panel = (to, wide) => {
    const box = to.addStack(); box.layoutVertically(); box.spacing = 4;
    const cell = (row, width, color) => { const c = row.addStack(); c.size = new Size(width, 33); c.cornerRadius = 10; c.centerAlignContent(); if (color) c.backgroundColor = color; return c; };
    const faint = new Color("#FFFFFF", 0.15);
    const key1 = (row, sign, label, id, width, strong) => {
      const c = cell(row, width, strong ? (lock ? new Color("#FFFFFF", 0.32) : bright) : faint);
      text(c, sign, Font.boldSystemFont(18), strong && !lock ? new Color("#0D1833") : white); act(c, label, id);
    };
    const lines = (c, a, b) => {
      const v = c.addStack(); v.layoutVertically();
      for (const [s, font, color] of [a, b]) { const h = v.addStack(); h.addSpacer(); text(h, s, font, color); h.addSpacer(); }
    };
    const side = Math.round(wide * 0.18), tick = Math.round(wide * 0.21);
    const top = box.addStack(); top.spacing = 3;
    key1(top, "‹", "Previous exercise", "back", side);
    const title = cell(top, wide - side * 2 - 6, new Color("#FFFFFF", 0.1));
    act(title, "Choose exercise", "menu");
    lines(title, [head, Font.semiboldSystemFont(13), white], [n.name ? "Set " + (n.i + 1) + " of " + Math.max(n.of, n.i + 1) + " ▾" : "Choose ▾", Font.systemFont(11), dim]);
    key1(top, "›", "Next exercise", "next", side);
    if (!n.name) return;
    const u = log.cfg.unit, kg = unit(n.w), on = Font.boldSystemFont(13), off = Font.systemFont(11);
    const low = box.addStack(); low.spacing = 3;
    turn(low, n.kg, -1, side);
    const mid = cell(low, wide - side * 2 - tick - 9, faint);
    lines(mid, [kg + " " + u, n.kg ? on : off, n.kg ? bright : dim], [n.r + (n.e.timed ? " sec" : " reps"), n.kg ? off : on, n.kg ? dim : bright]);
    act(mid, n.kg ? "Change reps instead" : "Change weight instead", "mode");
    turn(low, n.kg, 1, side);
    key1(low, "✓", "Record set", "record", tick, true);
  };
  const picker = (to, wide) => {
    const known = Object.values(GROUPS).flat().map(key), own = n.all.filter(x => !known.includes(key(x))), first = TODAY[n.type] || [];
    const shown = g => GROUPS[g].filter(x => !n.hide.includes(key(x)));
    const open = d.menu === "Mine" ? own : GROUPS[d.menu] && shown(d.menu), per = open ? 4 : 6, cols = open ? 2 : 3;
    const items = open || [...first, ...Object.keys(GROUPS).filter(g => !first.includes(g))].filter(g => shown(g).length);
    const pages = Math.max(1, Math.ceil(items.length / per)), from = (d.page || 0) % pages * per, side = 22, width = Math.floor((wide - side - cols * 3) / cols);
    const box = to.addStack(); box.layoutVertically(); box.spacing = 4;
    const add = (row, label, id, w0, spoken, size) => {
      const c = row.addStack(); c.size = new Size(w0, 33); c.cornerRadius = 9; c.centerAlignContent();
      if (!label) return;
      c.setPadding(0, 2, 0, 2);
      c.backgroundColor = new Color("#FFFFFF", id === "pick|" + n.name || first.includes(label) ? 0.32 : 0.15);
      const t = text(c, label, Font.semiboldSystemFont(size), white); t.lineLimit = open && w0 > side ? 2 : 1; t.centerAlignText();
      act(c, spoken, id);
    };
    for (let y = 0; y < 2; y++) {
      const row = box.addStack(); row.spacing = 3;
      for (let x = 0; x < cols; x++) { const it = items[from + y * cols + x]; add(row, it, (open ? "pick|" : "group|") + it, width, it, 11); }
      if (!y) add(row, "×", open ? "menu" : "close", side, open ? "Back to groups" : "Close", 15);
      else if (open) add(row, pages > 1 ? "›" : "", "page", side, "More exercises", 15);
      else add(row, own.length ? "+" : "", "group|Mine", side, "My own exercises", 15);
    }
  };
  // the optional second widget, with "dial" as its Parameter: a wider dial for weight and one for reps
  const dials = (to, wide) => {
    const box = to.addStack(); box.layoutVertically(); box.spacing = 3;
    const name = box.addStack(); name.size = new Size(wide, 12); name.addSpacer(); text(name, head, Font.semiboldSystemFont(10), white); name.addSpacer();
    const side = Math.floor(wide * 0.165), mid = wide - side * 4 - 8;
    for (const kg of [true, false]) {
      const row = box.addStack(); row.spacing = 2;
      turn(row, kg, -2, side, 26, 11); turn(row, kg, -1, side, 26, 12);
      const c = row.addStack(); c.size = new Size(mid, 26); c.cornerRadius = 8; c.centerAlignContent(); c.backgroundColor = lock ? new Color("#FFFFFF", 0.32) : bright;
      text(c, kg ? unit(n.w) + " " + log.cfg.unit : n.r + (n.e.timed ? " sec" : " reps"), Font.boldSystemFont(13), lock ? white : new Color("#0D1833"));
      turn(row, kg, 1, side, 26, 12); turn(row, kg, 2, side, 26, 11);
    }
  };
  const second = String(args.widgetParameter || "").trim().toLowerCase() === "dial" && !!n.name;
  const view = second ? dials : d.menu !== undefined && Date.now() - d.at < 120e3 ? picker : panel;
  if (lock) { w.setPadding(0, 0, 0, 0); view(w, 156); return w; }

  w.backgroundColor = new Color("#1242A8");
  if (family === "small") w.setPadding(14, 12, 12, 12);
  const row = w.addStack(), left = row.addStack(); left.layoutVertically();
  view(left, 132); left.addSpacer();
  const foot = left.addStack(); foot.centerAlignContent(); text(foot, n.reps + " reps today", Font.systemFont(12), dim);
  if (d.last && !second) { foot.addSpacer(8); const u = foot.addStack(); u.setPadding(6, 6, 6, 6); text(u, "Undo", Font.semiboldSystemFont(12), white); act(u, "Undo last set", "undo"); }
  if (family !== "small") { row.addSpacer(12); row.addImage(grid(log)).imageSize = new Size(146, 110); }
  return w;
}
function grid(log) {
  const COLS = 9, S = 14, G = 3.4, c = new DrawContext(), now = new Date(), wd = (now.getDay() + 6) % 7;
  c.size = new Size(COLS * (S + G), 7 * (S + G)); c.opaque = false; c.respectScreenScale = true;
  const reps = s => (log.days[s] ? log.days[s].entries : []).reduce((t, e) => t + (e.timed ? 0 : good(e).reduce((a, x) => a + x.r, 0)), 0), cells = [];
  for (let i = 0; i < COLS * 7; i++) { const back = (COLS - 1) * 7 + wd - i; if (back >= 0) cells.push([i, reps(iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - back)))]); }
  const max = Math.max(1, ...cells.map(x => x[1])), ramp = ["#2F5AB5", "#5F8AE6", "#94B3F5", "#C6D7FC", "#FFFFFF"];
  for (const [i, v] of cells) {
    const p = new Path(); p.addRoundedRect(new Rect(Math.floor(i / 7) * (S + G), (i % 7) * (S + G), S, S), 3, 3);
    c.addPath(p); c.setFillColor(new Color(ramp[v ? Math.max(1, Math.ceil(v / max * 4)) : 0])); c.fillPath();
  }
  return c.getImage();
}

// Scriptable has its own log(), so nothing here is called that at the top level.
const inWidget = config.runsInWidget || config.runsInAccessoryWidget;
try {
  const book = await load(), ask = args.shortcutParameter || (args.plainTexts || [])[0];
  // a tap runs the script with the button's id, then the widget is drawn again
  if (inWidget && args.widgetAction && args.widgetAction.id) press(book, args.widgetAction.id);
  if (inWidget) Script.setWidget(widget(book, config.widgetFamily));
  else if (String(ask || "").trim().toLowerCase() === "record") Script.setShortcutOutput(fromShortcut(book));
  else await openTracker(book);
} catch (e) { // say what went wrong, instead of a blank widget
  console.error(e);
  const why = "Gym Reps error: " + (e && e.message ? e.message : e);
  if (inWidget) { const w = new ListWidget(), t = w.addText(why); t.font = Font.systemFont(11); t.minimumScaleFactor = 0.5; Script.setWidget(w); }
  else if (config.runsInApp) { const a = new Alert(); a.title = "Gym Reps stopped"; a.message = why; a.addCancelAction("OK"); await a.present(); }
  else Script.setShortcutOutput(why);
}
Script.complete();
