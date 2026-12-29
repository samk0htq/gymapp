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
const DATA = fm.joinPath(dir, "gym-data.json"), PAGE = fm.joinPath(dir, "gym-page.html");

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
// the next set to do today, filled in from last time
function next(log) {
  const now = new Date(), day = iso(now), own = log.days[day], entries = own ? own.entries : [];
  const type = own ? own.type : log.cfg.split[(now.getDay() + 6) % 7];
  const before = Object.keys(log.days).filter(s => s < day && log.days[s].type === type && log.days[s].entries.some(e => good(e).length)).sort().pop();
  const names = entries.map(e => e.name);
  for (const n of before ? log.days[before].entries.filter(e => good(e).length).map(e => e.name) : FIRST[type]) if (!names.some(m => key(m) === key(n))) names.push(n);
  const at = e => { const i = e.sets.findIndex(s => !(s.r > 0)); return i < 0 ? e.sets.length : i; };
  const find = n => entries.find(e => key(e.name) === key(n));
  const name = names.find(n => { const e = find(n); return !e || at(e) < e.sets.length; });
  const out = { day, type, sets: entries.reduce((t, e) => t + good(e).length, 0), reps: entries.reduce((t, e) => t + (e.timed ? 0 : good(e).reduce((a, s) => a + s.r, 0)), 0) };
  if (!name) return out;
  const p = last(log, name, day), e = find(name) || { id: "s" + Date.now(), name, timed: !!(p && p.timed), sets: p ? p.sets.map(s => ({ w: s.w, r: null })) : [0, 0, 0].map(() => ({ w: null, r: null })) };
  const i = at(e), b = e.sets[i - 1], q = p && p.sets[i], z = p && p.sets[p.sets.length - 1], pick = (...a) => a.find(x => x != null);
  return { ...out, name, e, i, of: e.sets.length, w: pick(e.sets[i] && e.sets[i].w, b && b.w, q && q.w, z && z.w, null), r: (q && q.r) || (b && b.r) || (z && z.r) || (e.timed ? 30 : 10), known: !!(p || b) };
}
const amount = (log, n) => {
  const u = log.cfg.unit, w = n.w ? Math.round((u === "lb" ? n.w / LB : n.w) * 10) / 10 + " " + u + " × " : "";
  return w + n.r + (n.e.timed ? " sec" : w ? "" : " reps");
};

// ---- opening the tracker ----
async function page() {
  const get = async () => {
    const r = new Request(APP); r.timeoutInterval = 12;
    const html = await r.loadString();
    if (r.response.statusCode !== 200 || !html.includes('id="dial"')) throw new Error("The tracker page did not load");
    fm.writeString(PAGE, html); return html;
  };
  if (!fm.fileExists(PAGE)) return get();
  get().catch(e => console.log(e)); // the newest version is used next time
  return fm.readString(PAGE);
}
async function openTracker(log) {
  let html;
  try { html = await page(); } catch (e) {
    const a = new Alert(); a.title = "Could not load the tracker"; a.message = "Connect to the internet for the first run, then try again."; a.addCancelAction("OK"); await a.present(); return;
  }
  const inject = "<script>window.GYM={quick:true,data:" + JSON.stringify(log).replace(/</g, "\\u003c") + "}</" + "script>";
  const at = html.indexOf("<body>") + 6, wv = new WebView();
  await wv.loadHTML(html.slice(0, at) + inject + html.slice(at), APP);
  // The page hands over the log after every change. Only one call can wait at a time, so nothing else is asked of the page.
  const listen = async () => { for (;;) save(await wv.evaluateJavaScript("window.GYM.next(completion)", true)); };
  listen().catch(e => console.log(e));
  await wv.present(true);
  await new Promise(ok => Timer.schedule(400, false, ok)); // let a last change arrive
  if (fm.fileExists(DATA)) copyToCloud();
}

// ---- recording from a Shortcut, without opening anything ----
function record(log) {
  const n = next(log);
  if (!n.name) return n.type === "rest" ? "Rest day. Nothing to record." : "Everything planned for today is done.";
  if (!n.known) return "Record " + n.name + " once in the app first, so I know your weight.";
  const d = log.days[n.day] || (log.days[n.day] = { date: n.day, type: n.type, entries: [] });
  if (!d.entries.includes(n.e)) d.entries.push(n.e);
  n.e.sets[n.i] = { w: n.w, r: n.r };
  save(JSON.stringify(log));
  return n.name + ", set " + (n.i + 1) + ": " + amount(log, n);
}

// ---- widgets ----
function widget(log, family) {
  const n = next(log), w = new ListWidget(), lock = (family || "").startsWith("accessory");
  w.url = "scriptable:///run/" + encodeURIComponent(Script.name());
  w.refreshAfterDate = new Date(Date.now() + 5 * 60e3);
  const text = (to, s, font, color) => { const t = to.addText(s); t.font = font; t.minimumScaleFactor = 0.6; t.lineLimit = 1; if (color) t.textColor = color; return t; };
  const head = n.name || (n.type === "rest" ? "Rest day" : "Done for today"), sub = n.name ? amount(log, n) : n.reps + " reps today", foot = n.name ? "Set " + (n.i + 1) + " of " + Math.max(n.of, n.i + 1) : TYPES[n.type];
  if (family === "accessoryInline") { text(w, n.name ? head + " " + sub : head, Font.body()); return w; }
  if (family === "accessoryCircular") {
    w.addAccessoryWidgetBackground = true;
    const a = text(w, String(n.sets), Font.boldSystemFont(22)); a.centerAlignText();
    const b = text(w, n.sets === 1 ? "set" : "sets", Font.systemFont(11)); b.centerAlignText();
    return w;
  }
  if (lock) { text(w, head, Font.semiboldSystemFont(14)); text(w, sub, Font.boldSystemFont(20)); text(w, foot, Font.systemFont(13)); return w; }
  const yellow = new Color("#FFD23F"), soft = new Color("#D5E1FF");
  w.backgroundColor = new Color("#1242A8");
  const row = w.addStack(), left = row.addStack(); left.layoutVertically();
  text(left, head, Font.semiboldSystemFont(15), Color.white());
  left.addSpacer(4); text(left, sub, Font.boldSystemFont(24), yellow);
  left.addSpacer(4); text(left, foot, Font.systemFont(13), soft);
  left.addSpacer(); text(left, n.reps + " reps today", Font.systemFont(13), soft);
  if (family !== "small") { row.addSpacer(12); row.addImage(grid(log)).imageSize = new Size(156, 118); }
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
  if (inWidget) Script.setWidget(widget(book, config.widgetFamily));
  else if (String(ask || "").trim().toLowerCase() === "record") Script.setShortcutOutput(record(book));
  else await openTracker(book);
} catch (e) { // say what went wrong, instead of a blank widget
  console.error(e);
  const why = "Gym Reps error: " + (e && e.message ? e.message : e);
  if (inWidget) { const w = new ListWidget(), t = w.addText(why); t.font = Font.systemFont(11); t.minimumScaleFactor = 0.5; Script.setWidget(w); }
  else if (config.runsInApp) { const a = new Alert(); a.title = "Gym Reps stopped"; a.message = why; a.addCancelAction("OK"); await a.present(); }
  else Script.setShortcutOutput(why);
}
Script.complete();
