/* SkillSwap backend: plain Node.js (no npm packages needed).
   REST API + static file server + JSON-file database (data/db.json). */
const http = require("http"), fs = require("fs"), path = require("path"), crypto = require("crypto");

const PORT = process.env.PORT || 3000;
const DB_FILE = path.join(__dirname, "data", "db.json");
const PUBLIC = path.join(__dirname, "public");

const CATS = { "Programming":"T", "Web Development":"T", "Designing":"N", "Communication":"N", "Photography":"N", "Video Editing":"N" };
const YEARS = ["First year", "Second year", "Third year", "Final year"];
const LEVELS = ["Beginner", "Intermediate", "Advanced"], MODES = ["Online", "Offline"];

/* ---------- tiny JSON database ---------- */
const hash = (pw, salt = crypto.randomBytes(16).toString("hex")) => salt + ":" + crypto.scryptSync(pw, salt, 32).toString("hex");
const verify = (pw, stored) => {
  const [salt, h] = stored.split(":");
  const a = Buffer.from(h, "hex"), b = crypto.scryptSync(pw, salt, 32);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};
let db;
try { db = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); } catch (e) { db = { users: [], reqs: [], sessions: {} }; }
const save = () => { fs.mkdirSync(path.dirname(DB_FILE), { recursive: true }); fs.writeFileSync(DB_FILE + ".tmp", JSON.stringify(db, null, 2)); fs.renameSync(DB_FILE + ".tmp", DB_FILE); };
if (!db.users.some(u => u.admin)) {
  db.users.push({ id: "admin", name: "Administrator", email: "admin@rvu.edu",pw: hash(process.env.ADMIN_PASSWORD || "admin123"), year: "", interests: "", admin: true, teach: [], learn: [] });
  save();
}
const uid = () => Date.now().toString(36) + crypto.randomBytes(3).toString("hex");
const day = () => new Date().toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
const pub = u => ({ id: u.id, name: u.name, email: u.email, year: u.year, interests: u.interests, admin: !!u.admin, teach: u.teach, learn: u.learn });
const nm = id => (db.users.find(u => u.id === id) || { name: "(removed)" }).name;

/* ---------- matching: rule-based weighted score, max 100 ---------- */
const score = (l, t) => (l.name.toLowerCase() === t.name.toLowerCase()) * 40 + (l.cat === t.cat) * 25 + (l.level === t.level) * 15 + (l.mode === t.mode) * 20;
const best = (u, t) => Math.max(0, ...u.learn.map(l => score(l, t)));

function bootstrap(u) {
  const out = { me: pub(u) };
  const reqView = r => ({ id: r.id, date: r.date, skill: r.skill, status: r.status, from: r.from, to: r.to, fromName: nm(r.from), toName: nm(r.to) });
  if (u.admin) {
    const st = db.users.filter(x => !x.admin);
    out.admin = { students: st.map(pub), reqs: db.reqs.map(reqView) };
    return out;
  }
  out.rows = [];
  db.users.forEach(m => { if (m.id !== u.id && !m.admin) m.teach.forEach(t => {
    const r = db.reqs.find(x => x.from === u.id && x.to === m.id && x.skill === t.name);
    out.rows.push({ mentorId: m.id, mentor: m.name, year: m.year, skill: t, score: best(u, t), requested: r ? r.status : null });
  }); });
  out.rows.sort((a, b) => b.score - a.score);
  out.received = db.reqs.filter(r => r.to === u.id).map(reqView);
  out.sent = db.reqs.filter(r => r.from === u.id).map(reqView);
  return out;
}

/* ---------- HTTP helpers ---------- */
const send = (res, code, obj) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(obj)); };
const fail = (code, msg) => { const e = new Error(msg); e.code = code; return e; };
const readBody = req => new Promise((ok, no) => {
  let s = ""; req.on("data", c => { s += c; if (s.length > 100000) { no(fail(413, "Body too large")); req.destroy(); } });
  req.on("end", () => { try { ok(s ? JSON.parse(s) : {}); } catch (e) { no(fail(400, "Invalid JSON")); } });
});
const authUser = req => {
  const t = (req.headers.authorization || "").replace("Bearer ", "");
  const id = db.sessions[t];
  return { token: t, user: id && db.users.find(u => u.id === id) };
};
const str = (v, max = 100) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/* ---------- API routes ---------- */
async function api(req, res, url) {
  const m = req.method, p = url.pathname, body = ["POST", "PUT", "PATCH"].includes(m) ? await readBody(req) : {};

  if (m === "POST" && p === "/api/register") {
    const name = str(body.name), email = str(body.email).toLowerCase(), pw = typeof body.password === "string" ? body.password : "", year = YEARS.includes(body.year) ? body.year : YEARS[0];
    if (!/^[A-Za-z ]{3,}$/.test(name)) throw fail(400, "Name: letters and spaces only, at least 3 characters.");
    if (!/^\S+@\S+\.\S+$/.test(email)) throw fail(400, "Enter a valid email.");
    if (pw.length < 6) throw fail(400, "Password must be at least 6 characters.");
    if (db.users.some(u => u.email === email)) throw fail(409, "That email is already registered");
    const u = { id: uid(), name, email, pw: hash(pw), year, interests: "", teach: [], learn: [] };
    db.users.push(u);
    const token = crypto.randomBytes(24).toString("hex"); db.sessions[token] = u.id; save();
    return send(res, 201, { token });
  }
  if (m === "POST" && p === "/api/login") {
    const u = db.users.find(x => x.email === str(body.email).toLowerCase());
    if (!u || typeof body.password !== "string" || !verify(body.password, u.pw)) throw fail(401, "Email or password is incorrect");
    const token = crypto.randomBytes(24).toString("hex"); db.sessions[token] = u.id; save();
    return send(res, 200, { token });
  }

  const { token, user } = authUser(req);
  if (!user) throw fail(401, "Please log in");

  if (m === "POST" && p === "/api/logout") { delete db.sessions[token]; save(); return send(res, 200, { ok: true }); }
  if (m === "GET" && p === "/api/bootstrap") return send(res, 200, bootstrap(user));

  if (p.startsWith("/api/admin")) {
    if (!user.admin) throw fail(403, "Admins only");
    if (m === "POST" && p === "/api/admin/demo") {
      const d = [["Aarav Nair", 1, "Python", "Programming", "Beginner", "Online", "Photography", "Beginner", "Offline"],
                 ["Meera Iyer", 2, "Photography", "Photography", "Intermediate", "Offline", "Python", "Beginner", "Online"],
                 ["Karthik Rao", 3, "Web Development", "Web Development", "Intermediate", "Online", "Designing", "Beginner", "Online"]];
      d.forEach(([name, y, s, c, l, mo, ls, ll, lm], i) => {
        if (db.users.some(x => x.id === "demo" + i)) return;
        db.users.push({ id: "demo" + i, name, email: `demo${i + 1}@rvu.edu`, pw: hash("demo123"), year: YEARS[y], interests: "",
          teach: [{ name: s, cat: c, level: l, mode: mo }], learn: [{ name: ls, cat: CATS[ls] ? ls : "Programming", level: ll, mode: lm }] });
      });
      save(); return send(res, 200, { ok: true });
    }
    if (m === "DELETE" && p === "/api/admin/data") {
      db.users = db.users.filter(u => u.admin); db.reqs = [];
      db.sessions = Object.fromEntries(Object.entries(db.sessions).filter(([, id]) => db.users.some(u => u.id === id)));
      save(); return send(res, 200, { ok: true });
    }
    throw fail(404, "Not found");
  }
  if (user.admin) throw fail(403, "Students only");

  if (m === "PUT" && p === "/api/me") {
    const name = str(body.name);
    if (!/^[A-Za-z ]{3,}$/.test(name)) throw fail(400, "Name: letters and spaces only, at least 3 characters.");
    user.name = name; user.year = YEARS.includes(body.year) ? body.year : user.year; user.interests = str(body.interests, 300);
    save(); return send(res, 200, { ok: true });
  }
  if (m === "POST" && p === "/api/skills") {
    const kind = body.kind, s = { name: str(body.name, 40), cat: body.cat, level: body.level, mode: body.mode };
    if (!["teach", "learn"].includes(kind)) throw fail(400, "Invalid skill type");
    if (s.name.length < 2) throw fail(400, "Enter the skill name.");
    if (!CATS[s.cat]) throw fail(400, "Please select a category.");
    if (!LEVELS.includes(s.level) || !MODES.includes(s.mode)) throw fail(400, "Invalid level or mode");
    if (user[kind].some(x => x.name.toLowerCase() === s.name.toLowerCase())) throw fail(409, "You already listed that skill");
    user[kind].push(s); save(); return send(res, 201, { ok: true });
  }
  let mt;
  if (m === "DELETE" && (mt = p.match(/^\/api\/skills\/(teach|learn)\/(\d+)$/))) {
    const list = user[mt[1]], i = +mt[2];
    if (i >= list.length) throw fail(404, "Skill not found");
    list.splice(i, 1); save(); return send(res, 200, { ok: true });
  }
  if (m === "POST" && p === "/api/requests") {
    const mentor = db.users.find(x => x.id === body.mentorId && !x.admin);
    if (!mentor || mentor.id === user.id) throw fail(400, "Invalid mentor");
    const skill = mentor.teach.find(t => t.name === body.skill);
    if (!skill) throw fail(400, "That mentor does not teach this skill");
    if (db.reqs.some(r => r.from === user.id && r.to === mentor.id && r.skill === skill.name)) throw fail(409, "Request already sent");
    db.reqs.unshift({ id: uid(), from: user.id, to: mentor.id, skill: skill.name, status: "pending", date: day() });
    save(); return send(res, 201, { mentor: mentor.name });
  }
  if (m === "PATCH" && (mt = p.match(/^\/api\/requests\/([\w-]+)$/))) {
    const r = db.reqs.find(x => x.id === mt[1]);
    if (!r || r.to !== user.id) throw fail(404, "Request not found");
    if (r.status !== "pending") throw fail(409, "Request already " + r.status);
    if (!["accepted", "rejected"].includes(body.status)) throw fail(400, "Invalid status");
    r.status = body.status; save(); return send(res, 200, { status: r.status });
  }
  throw fail(404, "Not found");
}

/* ---------- static files ---------- */
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };
function serveStatic(req, res, url) {
  let f = path.normalize(path.join(PUBLIC, url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname)));
  if (!f.startsWith(PUBLIC)) { res.writeHead(403); return res.end("Forbidden"); }
  fs.readFile(f, (err, data) => {
    if (err) { res.writeHead(404, { "Content-Type": "text/plain" }); return res.end("Not found"); }
    res.writeHead(200, { "Content-Type": MIME[path.extname(f)] || "application/octet-stream" }); res.end(data);
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname.startsWith("/api/")) await api(req, res, url); else serveStatic(req, res, url);
  } catch (e) {
    if (!e.code || typeof e.code !== "number") { console.error(e); e = fail(500, "Server error"); }
    if (!res.headersSent) send(res, e.code, { error: e.message });
  }
}).listen(PORT, () => console.log(`SkillSwap running at http://localhost:${PORT}`));
