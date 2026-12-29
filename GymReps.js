// Gym Reps: free iPhone lock screen widget and tracker, for the Scriptable app.
// Your log stays on this phone in Scriptable's folder, with a copy in your iCloud Drive if you use it.
const APP = "https://samk0htq.github.io/gymapp/";

const TYPES = { push: "Chest and shoulders", pull: "Back and arms", legs: "Legs", abs: "Abs", full: "Full body", rest: "Rest day" };
const FIRST = {
  push: ["Bench press", "Incline dumbbell press", "Chest fly", "Push-up", "Shoulder press"],
  pull: ["Lat pulldown", "Seated cable row", "Dumbbell row", "Pull-up", "Face pull"],
  legs: ["Squat", "Leg press", "Romanian deadlift", "Leg extension", "Leg curl"],
  abs: ["Crunch", "Cable crunch", "Hanging leg raise", "Lying leg raise", "Russian twist"],
  full: ["Squat", "Bench press", "Deadlift", "Seated cable row", "Shoulder press"], rest: [],
};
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
  const today = add(entries.map(e => e.name), before ? log.days[before].entries.filter(e => good(e).length).map(e => e.name) : FIRST[type]);
  const all = add([...today], Object.values(FIRST).flat());
  const at = e => { const i = e.sets.findIndex(s => !(s.r > 0)); return i < 0 ? e.sets.length : i; };
  const find = n => entries.find(e => key(e.name) === key(n));
  const name = d.name || today.find(n => { const e = find(n); return !e || at(e) < e.sets.length; });
  const out = { day, type, all, sets: entries.reduce((t, e) => t + good(e).length, 0), reps: entries.reduce((t, e) => t + (e.timed ? 0 : good(e).reduce((a, s) => a + s.r, 0)), 0) };
  if (!name) return out;
  const p = last(log, name, day), e = find(name) || { id: "s" + Date.now(), name, timed: !!(p && p.timed), sets: p ? p.sets.map(s => ({ w: s.w, r: null })) : [0, 0, 0].map(() => ({ w: null, r: null })) };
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
async function page() {
  const right = html => html.includes('id="dial"') && html.includes("host.load");
  const get = async () => {
    const r = new Request(APP); r.timeoutInterval = 12;
    const html = await r.loadString();
    if (r.response.statusCode !== 200 || !right(html)) throw new Error("The tracker page did not load");
    fm.writeString(PAGE, html); return html;
  };
  const saved = fm.fileExists(PAGE) ? fm.readString(PAGE) : "";
  if (!right(saved)) return get();
  get().catch(e => console.log(e)); // the newest version is used next time
  return saved;
}
const wait = ms => new Promise(ok => Timer.schedule(ms, false, ok));
async function openTracker(log) {
  let html;
  try { html = await page(); } catch (e) {
    const a = new Alert(); a.title = "Could not load the tracker"; a.message = "Check your internet connection, then try again. It is only needed the first time."; a.addCancelAction("OK"); await a.present(); return;
  }
  const safe = o => JSON.stringify(o).replace(/</g, "\\u003c");
  const inject = "<script>window.GYM={quick:true,sync:true,data:" + safe(log) + "}</" + "script>";
  const at = html.indexOf("<body>") + 6, wv = new WebView();
  await Promise.race([wv.loadHTML(html.slice(0, at) + inject + html.slice(at), APP), wait(6000)]);
  const closed = wv.present(true);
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
  await closed;
  await wait(400); // let a last change arrive
  if (fm.fileExists(DATA)) copyToCloud();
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
  if (id === "next") {
    const i = n.name ? n.all.findIndex(x => key(x) === key(n.name)) : -1;
    return keep({ day: n.day, name: n.all[(i + 1) % n.all.length], last: d.last });
  }
  if (!n.name) return;
  if (id === "record") return record(log);
  const to = { day: n.day, name: n.name, i: n.i, w: n.w, r: n.r, kg: n.kg, last: d.last }, by = id === "more" ? 1 : -1;
  if (id === "mode") to.kg = !n.kg;
  else if (n.kg) { const step = log.cfg.unit === "lb" ? 5 * LB : 2.5; to.w = Math.max(0, Math.round(((n.w || 0) + by * step) * 1000) / 1000) || null; }
  else to.r = Math.max(1, n.r + by * (n.e.timed ? 5 : 1));
  keep(to);
}

// ---- widgets ----
// Taps outside the buttons follow the widget's own "When Interacting" setting, which should be Run Script.
function widget(log, family) {
  const n = next(log), d = draft(), w = new ListWidget(), lock = (family || "").startsWith("accessory");
  w.refreshAfterDate = new Date(Date.now() + 15 * 60e3);
  const text = (to, s, font, color) => { const t = to.addText(s); t.font = font; t.minimumScaleFactor = 0.6; t.lineLimit = 1; if (color) t.textColor = color; return t; };
  const head = n.name || (n.type === "rest" ? "Rest day" : "Done for today");
  if (family === "accessoryInline") { text(w, n.name ? head + " " + amount(log, n) : head, Font.body()); return w; }
  if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    text(w, String(n.sets), Font.boldSystemFont(22)).centerAlignText();
    text(w, n.sets === 1 ? "set" : "sets", Font.systemFont(11)).centerAlignText();
    return w;
  }
  const white = Color.white(), dim = new Color("#FFFFFF", 0.65), bright = lock ? white : new Color("#FFD23F");
  const act = (stack, label, id) => { if (typeof stack.setAction === "function") stack.setAction(label, { id }); };
  // exercise and set: a tap switches minus and plus between reps and weight
  const info = (to, a, b) => {
    const box = to.addStack(); box.layoutVertically();
    text(box, head, Font.semiboldSystemFont(a), white);
    const row = box.addStack(); row.centerAlignContent();
    if (n.name) {
      const u = log.cfg.unit, kg = n.w ? Math.round((u === "lb" ? n.w / LB : n.w) * 10) / 10 : 0, on = Font.boldSystemFont(b), off = Font.systemFont(b);
      text(row, (n.i + 1) + "/" + Math.max(n.of, n.i + 1) + "  ", Font.systemFont(b - 2), dim);
      text(row, kg + " " + u, n.kg ? on : off, n.kg ? bright : dim); text(row, " × ", off, dim);
      text(row, n.r + (n.e.timed ? " sec" : " reps"), n.kg ? off : on, n.kg ? dim : bright);
      act(box, n.kg ? "Change reps instead" : "Change weight instead", "mode");
    } else text(row, n.reps + " reps today", Font.systemFont(b), dim);
  };
  const buttons = (to, wide, high) => {
    const row = to.addStack(); row.spacing = 4;
    const one = (sign, label, id, strong) => {
      const b = row.addStack(); b.size = new Size(wide, high); b.cornerRadius = high / 3; b.centerAlignContent();
      b.backgroundColor = strong && !lock ? bright : new Color("#FFFFFF", strong ? 0.4 : 0.2);
      text(b, sign, Font.boldSystemFont(17), strong && !lock ? new Color("#0D1833") : white);
      act(b, label, id);
    };
    if (n.name) { one("−", n.kg ? "Less weight" : "One rep less", "less"); one("+", n.kg ? "More weight" : "One rep more", "more"); one("✓", "Record set", "record", true); }
    one("›", "Next exercise", "next");
  };
  if (lock) { w.setPadding(0, 0, 0, 0); info(w, 13, 14); w.addSpacer(4); buttons(w, 36, 30); return w; }

  w.backgroundColor = new Color("#1242A8");
  if (family === "small") w.setPadding(14, 12, 12, 12);
  const row = w.addStack(), left = row.addStack(); left.layoutVertically();
  info(left, 16, 15); left.addSpacer();
  const foot = left.addStack(); foot.centerAlignContent(); text(foot, n.reps + " reps today", Font.systemFont(12), dim);
  if (d.last) { foot.addSpacer(8); const u = foot.addStack(); u.setPadding(6, 6, 6, 6); text(u, "Undo", Font.semiboldSystemFont(12), white); act(u, "Undo last set", "undo"); }
  left.addSpacer(6); buttons(left, 29, 36);
  if (family !== "small") { row.addSpacer(12); row.addImage(grid(log)).imageSize = new Size(150, 113); }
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
