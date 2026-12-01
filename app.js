/* SkillSwap frontend. Talks to the Node.js REST API with fetch(). Pattern: 1. select  2. listen  3. update the page. */
const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const CATS = { "Programming":"T", "Web Development":"T", "Designing":"N", "Communication":"N", "Photography":"N", "Video Editing":"N" };
const YEARS = ["First year","Second year","Third year","Final year"];
const BADGE = { pending:"text-bg-warning", accepted:"text-bg-success", rejected:"text-bg-danger" };

let S = null, view = "home", grp = "", onYes = null, token = localStorage.getItem("skillswapToken");
const me = () => S && S.me;
const toast = m => { $("toastBody").textContent = m; bootstrap.Toast.getOrCreateInstance($("toast"), { delay:3000 }).show(); };
const modal = id => bootstrap.Modal.getOrCreateInstance($(id));
const ask = (msg, yes, fn) => { $("cfText").textContent = msg; $("cfYes").textContent = yes; onYes = fn; modal("confirmModal").show(); };
const valid = f => f.checkValidity() || (f.classList.add("was-validated"), false);
const opts = (arr, first) => (first ? `<option value="">${first}</option>` : "") + arr.map(a => `<option>${esc(a)}</option>`).join("");
const setToken = t => { token = t; t ? localStorage.setItem("skillswapToken", t) : localStorage.removeItem("skillswapToken"); };

/* ---------- API ---------- */
async function api(method, url, body) {
  const r = await fetch(url, { method, headers:{ "Content-Type":"application/json", ...(token ? { Authorization:"Bearer " + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error || "Something went wrong");
  return d;
}
async function load() {
  if (!token) { S = null; return; }
  try { S = await api("GET", "/api/bootstrap"); } catch (e) { setToken(null); S = null; }
}
const act = async fn => { try { await fn(); } catch (e) { toast(e.message); } };
const refresh = async () => { await load(); R[view](); nav(); };

/* ---------- small renderers ---------- */
const empty = (a, b) => `<div class="empty-box"><strong>${a}</strong>${b}</div>`;
const stat = (n, label, col = "col-6 col-lg-3") => `<div class="${col}"><div class="stat"><strong>${n}</strong><span>${label}</span></div></div>`;
const table = (head, body) => `<div class="table-responsive"><table class="table table-striped table-bordered bg-white text-center mb-0 tbl"><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead><tbody>${body}</tbody></table></div>`;
const badge = s => `<span class="badge ${BADGE[s]}">${s[0].toUpperCase() + s.slice(1)}</span>`;

const card = ({ mentorId, mentor, year, skill:t, score:s, requested }) => {
  const btn = requested ? `<button class="btn btn-outline-primary btn-sm w-100" disabled>Request ${requested}</button>`
                        : `<button class="btn btn-outline-primary btn-sm w-100" data-a="request" data-m="${mentorId}" data-s="${esc(t.name)}">Request this skill</button>`;
  return `<div class="col-12 col-md-6 col-xl-4"><article class="card item-card h-100">
    <div class="thumb t${Object.keys(CATS).indexOf(t.cat) % 4 + 1}" aria-hidden="true">${esc(t.name[0].toUpperCase())}</div>
    <div class="card-body d-flex flex-column">
      <span class="meta">${esc(t.cat)} &middot; ${esc(t.level)} &middot; ${esc(t.mode)}</span>
      <h4 class="h5 mt-1">${esc(t.name)}</h4>
      <p class="small mb-2">Taught by ${esc(mentor)}${year ? ", " + esc(year) : ""}</p>
      <div class="small fw-semibold mb-1">Match score: ${s} / 100</div>
      <div class="progress mb-3" role="progressbar" aria-label="Match score" aria-valuenow="${s}" aria-valuemin="0" aria-valuemax="100"><div class="progress-bar" style="width:${s}%"></div></div>
      <div class="mt-auto">${btn}</div>
    </div></article></div>`;
};

const skillList = (u, kind) => u[kind].length
  ? `<ul class="list-group">${u[kind].map((s, i) => `<li class="list-group-item d-flex justify-content-between align-items-center gap-2">
      <span><b>${esc(s.name)}</b><br><small class="text-secondary">${esc(s.cat)} &middot; ${esc(s.level)} &middot; ${esc(s.mode)}</small></span>
      <button class="btn btn-outline-danger btn-sm" data-a="delskill" data-k="${kind}" data-i="${i}" aria-label="Remove ${esc(s.name)}">Remove</button></li>`).join("")}</ul>`
  : empty("Nothing here yet", "Use the form to add a skill.");

const reqTable = (list, recv) => list.length
  ? table(["Date", "Skill", recv ? "From" : "Mentor", "Status", recv ? "Action" : ""], list.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.skill)}</td><td>${esc(recv ? r.fromName : r.toName)}</td><td>${badge(r.status)}</td>
      <td>${recv && r.status === "pending" ? `<button class="btn btn-sm btn-primary me-1" data-a="acc" data-id="${r.id}">Accept</button><button class="btn btn-sm btn-outline-danger" data-a="rej" data-id="${r.id}">Reject</button>` : ""}</td></tr>`).join(""))
  : empty("No requests", recv ? "Requests from other students will appear here." : "Find a skill in Discover Skills and send a request.");

/* ---------- views ---------- */
const R = {
  home() {
    const chip = g => Object.keys(CATS).filter(c => CATS[c] === g).map(c => `<span class="chip">${c}</span>`).join("");
    $("chipsT").innerHTML = chip("T"); $("chipsN").innerHTML = chip("N");
  },
  dash() {
    const u = me(), sug = S.rows.filter(x => x.score >= 40);
    $("dashHi").textContent = `Welcome, ${u.name}. Here is your activity.`;
    $("dashStats").innerHTML = stat(u.teach.length, "Skills listed") + stat(S.received.filter(r => r.status === "pending").length, "Pending requests") + stat(S.sent.length, "Requests sent") + stat(sug.length, "Suggested matches");
    const rec = [...S.sent, ...S.received].sort((a, b) => b.id.localeCompare(a.id)).slice(0, 5);
    $("dashReqs").innerHTML = rec.length ? `<ul class="list-group">${rec.map(r => `<li class="list-group-item d-flex justify-content-between align-items-center"><span>${esc(r.skill)}<br><small class="text-secondary">${r.from === u.id ? "To " + esc(r.toName) : "From " + esc(r.fromName)}</small></span>${badge(r.status)}</li>`).join("")}</ul>` : empty("No requests yet", "Send your first request from Discover Skills.");
    $("dashSug").innerHTML = sug.length ? `<ul class="list-group">${sug.slice(0, 3).map(x => `<li class="list-group-item d-flex justify-content-between align-items-center"><span>${esc(x.skill.name)}<br><small class="text-secondary">${esc(x.mentor)}</small></span><span class="badge text-bg-dark">${x.score} / 100</span></li>`).join("")}</ul>` : empty("No suggestions yet", "Add skills you want to learn under Profile &amp; Skills.");
  },
  discover() {
    const q = $("q").value.trim().toLowerCase(), c = $("fc").value;
    const list = S.rows.filter(({ mentor, skill:t }) => (!grp || CATS[t.cat] === grp) && (!c || t.cat === c) && (!q || `${t.name} ${t.cat} ${mentor}`.toLowerCase().includes(q)));
    $("count").textContent = list.length ? `Showing ${list.length} skill${list.length > 1 ? "s" : ""}` : "";
    $("cards").innerHTML = list.length ? list.map(card).join("") : `<div class="col-12">${empty("No skills found", "Try another keyword, or ask friends to join and list what they teach.")}</div>`;
  },
  skills() {
    const u = me();
    if (!$("pn").dataset.set) { $("pn").value = u.name; $("py").value = u.year; $("pi").value = u.interests; $("pn").dataset.set = 1; }
    $("listT").innerHTML = skillList(u, "teach"); $("listL").innerHTML = skillList(u, "learn");
  },
  reqs() { $("recv").innerHTML = reqTable(S.received, true); $("sent").innerHTML = reqTable(S.sent, false); },
  admin() {
    const st = S.admin.students, rq = S.admin.reqs;
    $("admStats").innerHTML = stat(st.length, "Registered students") + stat(st.reduce((n, u) => n + u.teach.length, 0), "Total skills") + stat(rq.length, "Total requests") + stat(rq.filter(r => r.status === "pending").length, "Pending requests");
    $("admStu").innerHTML = st.length ? table(["Name", "Email", "Year", "Teaches", "Learns"], st.map(u => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.year)}</td><td>${u.teach.length}</td><td>${u.learn.length}</td></tr>`).join("")) : empty("No students yet", "Students appear here after they register.");
    $("admReq").innerHTML = rq.length ? table(["Date", "Skill", "From", "Mentor", "Status"], rq.map(r => `<tr><td>${esc(r.date)}</td><td>${esc(r.skill)}</td><td>${esc(r.fromName)}</td><td>${esc(r.toName)}</td><td>${badge(r.status)}</td></tr>`).join("")) : empty("No requests yet", "Requests appear here as students send them.");
  }
};

const nav = () => {
  const u = me();
  document.querySelectorAll(".guest").forEach(e => e.hidden = !!u);
  document.querySelectorAll(".auth").forEach(e => e.hidden = !u);
  document.querySelectorAll(".usr").forEach(e => e.hidden = !(u && !u.admin));
  document.querySelectorAll(".adm").forEach(e => e.hidden = !(u && u.admin));
  if (u) $("who").textContent = u.name.split(" ")[0];
  document.querySelectorAll("[data-v].nav-link").forEach(a => a.classList.toggle("on", a.dataset.v === view));
};

const go = v => {
  const u = me();
  if (v !== "home" && !u) { toast("Please log in first"); $("authTitle").textContent = "Log in"; modal("authModal").show(); return; }
  if (u && u.admin && v !== "home") v = "admin";
  if (v === "admin" && !(u && u.admin)) v = "home";
  view = v;
  document.querySelectorAll(".view").forEach(s => s.hidden = s.id !== "v-" + v);
  R[v](); nav(); scrollTo(0, 0);
  const c = bootstrap.Collapse.getInstance($("mainNav")); if (c) c.hide();
};

/* ---------- clicks (event delegation) ---------- */
document.addEventListener("click", e => {
  const v = e.target.closest("[data-v]");
  if (v) { e.preventDefault(); go(v.dataset.v === "dash" && me() && me().admin ? "admin" : v.dataset.v); return; }
  const b = e.target.closest("[data-a]");
  if (!b) return;
  e.preventDefault();
  const a = b.dataset.a;
  if (a === "auth" || a === "toLogin" || a === "toReg") {
    const reg = a === "toReg" || (a === "auth" && b.textContent.includes("Get started"));
    $("loginForm").hidden = reg; $("regForm").hidden = !reg;
    $("authTitle").textContent = reg ? "Create account" : "Log in";
    modal("authModal").show();
  }
  if (a === "logout") act(async () => { await api("POST", "/api/logout"); setToken(null); S = null; go("home"); toast("Logged out"); });
  if (a === "request") act(async () => { const r = await api("POST", "/api/requests", { mentorId:b.dataset.m, skill:b.dataset.s }); await refresh(); toast(`Request sent to ${r.mentor}`); });
  if (a === "acc" || a === "rej") act(async () => { const r = await api("PATCH", "/api/requests/" + b.dataset.id, { status: a === "acc" ? "accepted" : "rejected" }); await refresh(); toast(`Request ${r.status}`); });
  if (a === "delskill") act(async () => { await api("DELETE", `/api/skills/${b.dataset.k}/${b.dataset.i}`); await refresh(); toast("Skill removed"); });
  if (a === "demo") act(async () => { await api("POST", "/api/admin/demo"); await refresh(); toast("Demo students added (password: demo123)"); });
  if (a === "wipe") ask("Delete ALL students, skills and requests? This cannot be undone.", "Delete all", () => act(async () => { await api("DELETE", "/api/admin/data"); await refresh(); toast("All data cleared"); }));
});
$("cfYes").addEventListener("click", () => { modal("confirmModal").hide(); if (onYes) onYes(); onYes = null; });

/* ---------- search and filters ---------- */
$("q").addEventListener("input", () => R.discover());
$("fc").addEventListener("change", () => R.discover());
$("grp").addEventListener("click", e => {
  const b = e.target.closest("[data-g]"); if (!b) return;
  grp = b.dataset.g;
  document.querySelectorAll("#grp button").forEach(x => x.classList.toggle("active", x === b));
  R.discover();
});
$("homeSearch").addEventListener("submit", e => {
  e.preventDefault();
  if (!me()) { toast("Log in to search skills"); modal("authModal").show(); return; }
  $("q").value = $("hq").value; go("discover");
});

/* ---------- register and login ---------- */
$("regForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!valid($("regForm"))) return;
  act(async () => {
    const r = await api("POST", "/api/register", { name:$("rn").value.trim(), email:$("re").value.trim(), year:$("ry").value, password:$("rp").value });
    setToken(r.token); await load();
    $("regForm").reset(); $("regForm").classList.remove("was-validated");
    modal("authModal").hide(); $("pn").dataset.set = ""; go("skills"); toast("Welcome! Add the skills you teach and want to learn.");
  });
});
$("loginForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!valid($("loginForm"))) return;
  act(async () => {
    const r = await api("POST", "/api/login", { email:$("le").value.trim(), password:$("lp").value });
    setToken(r.token); await load();
    $("loginForm").reset(); $("loginForm").classList.remove("was-validated");
    modal("authModal").hide(); $("pn").dataset.set = ""; go("dash"); toast(`Welcome back, ${me().name.split(" ")[0]}`);
  });
});

/* ---------- profile and skills ---------- */
$("profForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!valid($("profForm"))) return;
  act(async () => {
    await api("PUT", "/api/me", { name:$("pn").value.trim(), year:$("py").value, interests:$("pi").value.trim() });
    $("profForm").classList.remove("was-validated"); await refresh(); toast("Profile saved");
  });
});
$("skillForm").addEventListener("submit", e => {
  e.preventDefault();
  if (!valid($("skillForm"))) return;
  const kind = document.querySelector('input[name="kind"]:checked').value;
  act(async () => {
    await api("POST", "/api/skills", { kind, name:$("sn").value.trim(), cat:$("sc").value, level:$("sl").value, mode:$("sm").value });
    $("skillForm").reset(); $("skillForm").classList.remove("was-validated");
    await refresh(); toast(kind === "teach" ? "Added to skills you teach" : "Added to skills you want to learn");
  });
});

/* ---------- start ---------- */
$("fc").innerHTML = opts(Object.keys(CATS), "All categories");
$("sc").innerHTML = opts(Object.keys(CATS), "-- Select category --");
$("py").innerHTML = $("ry").innerHTML = opts(YEARS);
load().then(() => go(me() ? "dash" : "home"));
