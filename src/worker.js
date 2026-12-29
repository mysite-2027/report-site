// بوابة الاشتراك: تحمي صفحات الموقع وتدير الحسابات والأجهزة.
// الإعدادات المطلوبة: ربط قاعدة D1 باسم DB، وسر ADMIN_PASSWORD.
// اختياري للتنبيهات بالإيميل: RESEND_API_KEY و ALERT_EMAIL.

const DAY = 864e5, MIN = 6e4;
const REMOVE_LIMIT = 1;
const TRIAL_DAYS = 3, TRIAL_NOTE = "تجربة";
const PLAN_DAYS = { m1: 30, m6: 180 };
const PLAN_NAME = { m1: "شهر واحد", m6: "6 أشهر" };
const TERMS_OK = " — وافق على الشروط (نسخة 12 نوفمبر 2026)";
const okEmail = e => e.length <= 120 && /^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(e);
const DV = n => n === 1 ? "جهاز واحد" : n === 2 ? "جهازين" : n + " أجهزة";
const SESSION_DAYS = 30, DEVICE_WINDOW = 30 * DAY;
const enc = new TextEncoder();
const FORM_NAMES = { report: "تقرير تنفيذ برنامج", strategy: "تقرير تنفيذ استراتيجية", activity: "تقرير تنفيذ نشاط", radio: "تقرير إذاعة مدرسية", analysis: "تحليل نتائج الدرجات", remedial: "الخطة العلاجية", enrichment: "الخطة الإثرائية", certificate: "الشهادات", visit: "تبادل الزيارات", plc: "المجتمعات المهنية", parent: "التواصل مع ولي الأمر", environment: "تهيئة البيئة الصفية", waiting: "حصص الانتظار", attendance: "كشف حضور وتوقيع", minutes: "المحاضر", learning: "استبانة أنماط التعلم", tracking: "سجل متابعة الطلاب", grades: "سجل درجات أعمال السنة تقويم تكويني", gradesfinal: "سجل درجات أعمال السنة تقويم ختامي", quiz: "مولد الاختبارات", picker: "اختيار عشوائي من الفصل", timer: "مؤقّت الحصة والأنشطة", dates: "تحويل التاريخ هجري وميلادي", worksheet: "مولّد ورقة العمل", portfolio: "ملف الإنجاز" };
const USE_KINDS = ["pdf", "word", "print"];
const PUB_PAGES = { "/login": "login", "/subscribe": "subscribe", "/faq": "faq", "/terms": "terms", "/demo": "demo" };
const PUB_NAMES = { login: "صفحة الدخول", subscribe: "صفحة الاشتراك", faq: "الأسئلة الشائعة", terms: "الشروط", demo: "المعاينة المجانية (الصفحة الأولى)", "demo/quiz": "معاينة: مولّد الاختبارات", "demo/worksheet": "معاينة: مولّد ورقة العمل", "demo/picker": "تجربة حية: الاختيار العشوائي", "demo/timer": "تجربة حية: مؤقّت الحصة", "demo/dates": "تجربة حية: تحويل التاريخ", "demo/pdf-tools": "معاينة: أدوات PDF" };
const LIVE_TOOLS = ["picker", "timer", "dates"];
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|headless|monitor|curl|wget|python|axios|go-http/i;
/* ---------- حد الحفظ في النموذج المجاني ---------- */
const DEMO_FREE_LIMIT = 3;
async function demoVisitor(req) {
  const ua = req.headers.get("user-agent") || "", ip = req.headers.get("cf-connecting-ip") || "", day = riyadhDay();
  return { ua, day, bot: !ua || BOT.test(ua), vh: (await sha(ip + "|" + ua + "|" + day + "|v1")).slice(0, 16) };
}
async function demoKeys(req) {
  const ua = req.headers.get("user-agent") || "", ip = req.headers.get("cf-connecting-ip") || "", c = cookies(req);
  const did = /^[0-9a-f]{32}$/.test(c.dvd || "") ? c.dvd : rand(16);
  return { did, ik: "i" + (await sha(ip + "|" + ua + "|lt1")).slice(0, 16), dk: "d" + did };
}
async function demoLeftLT(env, K) {
  const r = await env.DB.prepare("SELECT COALESCE(MAX(n),0) c FROM demo_lt WHERE k IN (?,?)").bind(K.ik, K.dk).first();
  return Math.max(0, DEMO_FREE_LIMIT - ((r && r.c) || 0));
}
async function demoLeft(env, vh, day) {
  const r = await env.DB.prepare("SELECT COALESCE(SUM(n),0) c FROM demo_dl WHERE day=? AND form=? AND vh=?").bind(day, DEMO_OPEN, vh).first();
  return Math.max(0, DEMO_FREE_LIMIT - ((r && r.c) || 0));
}
/* ---------- مراقبة الضغط على الخدمة المجانية ---------- */
const TRAFFIC = { toolVisitors: 400, demoVisitors: 300, demoSaves: 600, warnWrites: 40000, critWrites: 70000, dailyWrites: 100000 };
async function trafficStats(env) {
  const day = riyadhDay(), start = Date.parse(day + "T00:00:00+03:00");
  const one = async (sql, ...a) => ((await env.DB.prepare(sql).bind(...a).first()) || {}).c || 0;
  const demoU = await one("SELECT COUNT(*) c FROM visits WHERE day=? AND page='demo'", day);
  const hits = await one("SELECT COALESCE(SUM(n),0) c FROM visits WHERE day=?", day);
  const saves = await one("SELECT COALESCE(SUM(n),0) c FROM demo_dl WHERE day=?", day);
  const used = await one("SELECT COALESCE(SUM(n),0) c FROM usage WHERE day=?", day);
  const evs = await one("SELECT COUNT(*) c FROM events WHERE ts>=?", start);
  const toolU = await one("SELECT COUNT(*) c FROM visits WHERE day=? AND page IN ('demo/picker','demo/timer','demo/dates')", day);
  const tb = ((await env.DB.prepare("SELECT page,COUNT(*) c FROM visits WHERE day=? AND page IN ('demo/picker','demo/timer','demo/dates') GROUP BY page").bind(day).all()).results) || [];
  const toolBy = { "demo/picker": 0, "demo/timer": 0, "demo/dates": 0 }; tb.forEach(r => toolBy[r.page] = r.c);
  return { day, demoU, toolU, toolBy, saves, hits, est: hits + saves + used + evs, start };
}
const SUSP = { adminFails: 3, ipFails: 10, userFails: 5, devicesDay: 5, citiesDay: 3, freeSaves: 15 };
async function suspiciousCheck(env) {
  const day = riyadhDay(), start = Date.parse(day + "T00:00:00+03:00"), S = SUSP, lv = [];
  const all = async (sql, ...a) => ((await env.DB.prepare(sql).bind(...a).all()).results) || [];
  const h8 = async (x) => (await sha(String(x))).slice(0, 8);
  for (const r of await all("SELECT k,COUNT(*) c FROM attempts WHERE ts>? AND (k LIKE 'a:%' OR k LIKE 'i:%' OR k LIKE 'u:%') GROUP BY k", Date.now() - 24 * 3600 * 1000)) {
    const t = r.k.slice(0, 2), v = r.k.slice(2);
    if (t === "a:" && r.c >= S.adminFails) lv.push(["s1-" + await h8(r.k), "⛔ محاولات دخول فاشلة على لوحة الأدمن", "عدد المحاولات الفاشلة على كلمة مرور الأدمن خلال 24 ساعة: " + r.c + " (العنوان " + v + "). إن لم تكن أنت فغيّر كلمة المرور."]);
    else if (t === "u:" && r.c >= S.userFails) lv.push(["s2-" + await h8(r.k), "⚠️ محاولات دخول فاشلة على حساب", "الحساب " + v + " فشل الدخول إليه " + r.c + " مرات خلال 24 ساعة. قد يكون نسيان كلمة مرور أو محاولة تخمين."]);
    else if (t === "i:" && r.c >= S.ipFails) lv.push(["s3-" + await h8(r.k), "⚠️ محاولات دخول فاشلة كثيرة من عنوان واحد", "من العنوان " + v + " فشلت " + r.c + " محاولات دخول خلال 24 ساعة، وقد تكون محاولة تخمين."]);
  }
  for (const r of await all("SELECT d.user_id id,u.email e,COUNT(DISTINCT d.did) nd,COUNT(DISTINCT d.city) nc FROM devices d JOIN users u ON u.id=d.user_id WHERE d.last_seen>=? AND d.removed=0 GROUP BY d.user_id HAVING nd>=? OR nc>=?", start, S.devicesDay, S.citiesDay))
    lv.push(["s4-u" + r.id, "⚠️ احتمال مشاركة اشتراك", "الحساب " + r.e + " دخل اليوم من " + r.nd + " أجهزة ومن " + r.nc + " مدن. قد يكون الاشتراك مشتركًا بين أشخاص، راجع أجهزته من الأدمن."]);
  for (const r of await all("SELECT vh,SUM(n) c FROM demo_dl WHERE day=? GROUP BY vh HAVING c>=?", day, S.freeSaves))
    lv.push(["s5-" + r.vh.slice(0, 8), "⚠️ استخدام مجاني غير طبيعي", "زائر واحد نفّذ " + r.c + " عملية حفظ من المعاينة المجانية اليوم، وقد يكون يحاول الالتفاف على حد التجربة."]);
  for (const [id, subject, text] of lv) {
    const done = await env.DB.prepare("SELECT 1 x FROM events WHERE kind='traffic_alert' AND ts>=? AND detail LIKE ?").bind(start, id + "|%").first();
    if (done) continue;
    await ev(env, null, "traffic_alert", id + "|" + text);
    await alertOwner(env, subject, [text]);
  }
}
async function trafficCheck(env) {
  try { await suspiciousCheck(env); } catch (e) { }
  const st = await trafficStats(env), T = TRAFFIC, pct = Math.round(st.est / T.dailyWrites * 100);
  const lv = [];
  if (st.est >= T.critWrites) lv.push(["3", "⛔ الضغط قريب من حد Cloudflare المجاني", "الاستخدام التقديري اليوم نحو " + st.est + " من " + T.dailyWrites + " عملية كتابة (" + pct + "٪). عند تجاوز الحد قد تتوقف قاعدة البيانات عن العمل حتى منتصف الليل بتوقيت UTC. فكّر في تقليل الحد اليومي للنموذج المجاني أو ترقية الخطة."]);
  else if (st.est >= T.warnWrites) lv.push(["2", "⚠️ ارتفاع الاستخدام اليوم", "الاستخدام التقديري اليوم نحو " + st.est + " من " + T.dailyWrites + " عملية كتابة (" + pct + "٪). راقب لوحة Cloudflare."]);
  if (st.demoU >= T.demoVisitors || st.saves >= T.demoSaves) lv.push(["1", "ارتفاع الزيارات على الصفحة المجانية", "زوار المعاينة المجانية اليوم: " + st.demoU + "، وعدد مرات الحفظ منها: " + st.saves + ". راجع الحد اليومي للنموذج المجاني إن أردت."]);
  if (st.toolU >= T.toolVisitors) lv.push(["4", "ارتفاع الزيارات على أدوات التجربة الحية", "زوار أدوات التجربة الحية اليوم: " + st.toolU + " — الاختيار العشوائي " + st.toolBy["demo/picker"] + "، المؤقّت " + st.toolBy["demo/timer"] + "، تحويل التاريخ " + st.toolBy["demo/dates"] + ". يمكنك إغلاقها من الموقع إن أردت تخفيف الضغط."]);
  for (const [id, subject, text] of lv) {
    const done = await env.DB.prepare("SELECT 1 x FROM events WHERE kind='traffic_alert' AND ts>=? AND detail LIKE ?").bind(st.start, id + "|%").first();
    if (done) continue;
    await ev(env, null, "traffic_alert", id + "|" + text);
    await alertOwner(env, subject, [text, "الأرقام تقديرية من عدادات الموقع، والمرجع الدقيق لوحة Cloudflare."]);
  }
}
async function trackVisit(req, env, page) {
  const ua = req.headers.get("user-agent") || "";
  if (!ua || BOT.test(ua)) return;
  const day = riyadhDay(), vh = (await sha((req.headers.get("cf-connecting-ip") || "") + "|" + ua + "|" + day + "|v1")).slice(0, 16);
  await env.DB.prepare("INSERT INTO visits(day,page,vh,n) VALUES(?,?,?,1) ON CONFLICT(day,page,vh) DO UPDATE SET n=n+1").bind(day, page, vh).run();
  try { const cf = req.cf || {}; if (cf.country || cf.city) await env.DB.prepare("INSERT OR IGNORE INTO visit_city(day,page,vh,country,city) VALUES(?,?,?,?,?)").bind(day, page, vh, cf.country || null, cf.city || null).run(); } catch (e) { }
  if (Math.random() < 0.03) { try { await trafficCheck(env); } catch (e) { } }
}
const riyadhDay = (t = Date.now()) => new Date(t + 3 * 3600 * 1000).toISOString().slice(0, 10);
const TRACK_JS = `(function(){var F=location.pathname.replace(/^\\/+|\\.html$/g,""),last="";
function send(k){try{fetch("/api/track",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({form:F,kind:k}),keepalive:true})}catch(e){}}
document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("#pdf,#word,#print");if(!b)return;last=b.id;if(last==="print")send("print")},true);
var pm=document.getElementById("pm")||document.getElementById("msg");
if(pm)new MutationObserver(function(){var t=pm.textContent||"";if(/^تم تجهيز/.test(t)&&(last==="pdf"||last==="word")){send(last);last=""}}).observe(pm,{childList:true,characterData:true,subtree:true})})();`;

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY AUTOINCREMENT,email TEXT UNIQUE NOT NULL,name TEXT DEFAULT '',salt TEXT NOT NULL,hash TEXT NOT NULL,expires_at INTEGER NOT NULL,active INTEGER DEFAULT 1,max_devices INTEGER DEFAULT 3,created_at INTEGER NOT NULL,welcome_ack INTEGER DEFAULT 0,warn_at INTEGER DEFAULT 0,warn_ack INTEGER DEFAULT 0,note TEXT DEFAULT '')`,
  `CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY,user_id INTEGER NOT NULL,did TEXT NOT NULL,created_at INTEGER,last_seen INTEGER)`,
  `CREATE TABLE IF NOT EXISTS devices(id INTEGER PRIMARY KEY AUTOINCREMENT,user_id INTEGER NOT NULL,did TEXT NOT NULL,label TEXT,country TEXT,city TEXT,iph TEXT,first_seen INTEGER,last_seen INTEGER,removed INTEGER DEFAULT 0,UNIQUE(user_id,did))`,
  `CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY AUTOINCREMENT,ts INTEGER,user_id INTEGER,email TEXT,kind TEXT,detail TEXT)`,
  `CREATE TABLE IF NOT EXISTS attempts(k TEXT,ts INTEGER)`,
  `CREATE TABLE IF NOT EXISTS requests(id INTEGER PRIMARY KEY AUTOINCREMENT,kind TEXT,user_id INTEGER,email TEXT NOT NULL,name TEXT DEFAULT '',salt TEXT,hash TEXT,plan TEXT,ref TEXT DEFAULT '',status TEXT DEFAULT 'pending',created_at INTEGER,decided_at INTEGER)`,
  `CREATE TABLE IF NOT EXISTS codes(email TEXT PRIMARY KEY,h TEXT,exp INTEGER,tries INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS resets(h TEXT PRIMARY KEY,user_id INTEGER,exp INTEGER)`,
  `CREATE TABLE IF NOT EXISTS trials(email TEXT PRIMARY KEY,ts INTEGER,iph TEXT)`,
  `CREATE TABLE IF NOT EXISTS reminders(user_id INTEGER,expires_at INTEGER,PRIMARY KEY(user_id,expires_at))`,
  `CREATE TABLE IF NOT EXISTS usage(day TEXT NOT NULL,form TEXT NOT NULL,kind TEXT NOT NULL,user_id INTEGER NOT NULL,n INTEGER DEFAULT 0,PRIMARY KEY(day,form,kind,user_id))`,
  `CREATE TABLE IF NOT EXISTS visit_city(day TEXT NOT NULL,page TEXT NOT NULL,vh TEXT NOT NULL,country TEXT,city TEXT,PRIMARY KEY(day,page,vh))`,
  `CREATE TABLE IF NOT EXISTS form_open(day TEXT NOT NULL,form TEXT NOT NULL,user_id INTEGER NOT NULL,PRIMARY KEY(day,form,user_id))`,
  `CREATE TABLE IF NOT EXISTS demo_try(day TEXT NOT NULL,k TEXT NOT NULL,PRIMARY KEY(day,k))`,
  `CREATE TABLE IF NOT EXISTS demo_full(k TEXT PRIMARY KEY,day TEXT)`,
  `CREATE TABLE IF NOT EXISTS demo_conv(k TEXT PRIMARY KEY,day TEXT)`,
  `CREATE TABLE IF NOT EXISTS demo_lt(k TEXT PRIMARY KEY,n INTEGER DEFAULT 0)`,
  `CREATE TABLE IF NOT EXISTS demo_dl(day TEXT NOT NULL,form TEXT NOT NULL,kind TEXT NOT NULL,vh TEXT NOT NULL,n INTEGER DEFAULT 1,PRIMARY KEY(day,form,kind,vh))`,
  `CREATE TABLE IF NOT EXISTS visits(day TEXT NOT NULL,page TEXT NOT NULL,vh TEXT NOT NULL,n INTEGER DEFAULT 1,PRIMARY KEY(day,page,vh))`,
  `CREATE TABLE IF NOT EXISTS profiles(user_id INTEGER PRIMARY KEY,dept TEXT DEFAULT '',school TEXT DEFAULT '',principal TEXT DEFAULT '',gv TEXT DEFAULT '',updated_at INTEGER)`
];
let ready = null;
function init(env) {
  if (!ready) ready = env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)))
    .then(() => env.DB.prepare("ALTER TABLE profiles ADD COLUMN teacher TEXT DEFAULT ''").run().catch(() => {}))
    .then(() => env.DB.prepare("ALTER TABLE profiles ADD COLUMN subjects TEXT DEFAULT ''").run().catch(() => {}))
    .then(() => env.DB.prepare("ALTER TABLE profiles ADD COLUMN grades TEXT DEFAULT ''").run().catch(() => {}))
    .then(() => env.DB.prepare("ALTER TABLE profiles ADD COLUMN sections TEXT DEFAULT ''").run().catch(() => {}))
    .catch(e => { ready = null; throw e; });
  return ready;
}

/* ---------- أدوات ---------- */
const json = (o, s = 200, h = {}) => new Response(JSON.stringify(o), { status: s, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", ...h } });
const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const rand = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const sha = async s => hex(await crypto.subtle.digest("SHA-256", enc.encode(s)));
async function pbkdf2(pw, salt) {
  const k = await crypto.subtle.importKey("raw", enc.encode(pw), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: 100000 }, k, 256));
}
function same(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}
function cookies(req) {
  const o = {};
  (req.headers.get("cookie") || "").split(";").forEach(p => { const i = p.indexOf("="); if (i > 0) o[p.slice(0, i).trim()] = p.slice(i + 1).trim(); });
  return o;
}
const ck = (n, v, days) => `${n}=${v}; Path=/; Max-Age=${Math.round(days * 86400)}; HttpOnly; Secure; SameSite=Lax`;
const ckDel = n => `${n}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;
function label(ua) {
  ua = ua || "";
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS/.test(ua) ? "Mac" : /Linux/.test(ua) ? "Linux" : "جهاز";
  const br = /Edg\//.test(ua) ? "Edge" : /OPR\//.test(ua) ? "Opera" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Safari/.test(ua) ? "Safari" : "";
  return os + (br ? " · " + br : "");
}
const fmt = ts => new Date(ts).toLocaleString("ar-SA", { timeZone: "Asia/Riyadh", dateStyle: "medium", timeStyle: "short" });
const fmtD = ts => new Date(ts).toLocaleDateString("ar-SA", { timeZone: "Asia/Riyadh", dateStyle: "medium" });
const where = (cf) => [cf && cf.city, cf && cf.country].filter(Boolean).join("، ") || "غير معروف";
const tempPass = () => { const c = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let s = ""; const r = crypto.getRandomValues(new Uint8Array(10)); r.forEach(x => s += c[x % c.length]); return s; };

async function sendMail(env, subject, text, to, html, attachments) {
  const o = { from: env.MAIL_FROM || "Site Alerts <onboarding@resend.dev>", to: [to || env.ALERT_EMAIL], subject, text };
  if (html) o.html = html;
  if (attachments) o.attachments = attachments;
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: "Bearer " + env.RESEND_API_KEY, "content-type": "application/json" },
    body: JSON.stringify(o)
  });
  return { status: r.status, body: (await r.text()).slice(0, 300) };
}
const escH = x => String(x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function mailHtml(lines, link) {
  return '<div dir="rtl" style="font-family:Tahoma,Arial,sans-serif;font-size:16px;line-height:1.9;color:#16242f;max-width:520px">' +
    lines.map(l => '<p style="margin:0 0 10px">' + escH(l) + "</p>").join("") +
    (link ? '<p><a href="' + escH(link.url) + '" style="display:inline-block;background:#00682f;color:#fff;padding:10px 22px;border-radius:8px;text-decoration:none;font-weight:700">' + escH(link.text) + "</a></p>" : "") +
    '<p style="color:#5b6b78;font-size:13px;margin-top:18px">مُيَسِّر — نماذج وتقارير مدرسية</p></div>';
}
// إيميل إلى مشترك (يتطلب دومينًا موثّقًا في MAIL_FROM)
async function mailUser(env, to, subject, lines, link) {
  if (!env.RESEND_API_KEY || !env.MAIL_FROM) return { ok: false };
  try {
    const r = await sendMail(env, subject, lines.join("\n") + (link ? "\n" + link.url : ""), to, mailHtml(lines, link));
    if (r.status >= 300) { await ev(env, null, "mail_error", "فشل إرسال إيميل إلى " + to + " (" + r.status + "): " + r.body); return { ok: false }; }
    return { ok: true };
  } catch (e) { try { await ev(env, null, "mail_error", "فشل إرسال إيميل إلى " + to + ": " + String(e).slice(0, 150)); } catch (_) { } return { ok: false }; }
}
const siteUrl = (env, url) => (env.SITE_URL || (url && url.origin) || "https://app.muyassir.org").replace(/\/+$/, "");
async function alertOwner(env, subject, lines) {
  if (!env.RESEND_API_KEY || !env.ALERT_EMAIL) return;
  try {
    const r = await sendMail(env, subject, lines.join("\n"));
    if (r.status >= 300) await ev(env, null, "mail_error", "فشل إرسال الإيميل (" + r.status + "): " + r.body);
  } catch (e) { try { await ev(env, null, "mail_error", "فشل إرسال الإيميل: " + String(e).slice(0, 200)); } catch (_) { } }
}
const ev = (env, user, kind, detail) => env.DB.prepare("INSERT INTO events(ts,user_id,email,kind,detail) VALUES(?,?,?,?,?)").bind(Date.now(), user ? user.id : null, user ? user.email : "", kind, detail || "").run();

/* ---------- الجلسات ---------- */
async function getSession(req, env, ctx) {
  const c = cookies(req);
  if (!c.sid) return { ok: false, why: "login" };
  const h = await sha(c.sid), now = Date.now();
  const r = await env.DB.prepare("SELECT s.id sid,s.did,s.last_seen sls,u.* FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=?").bind(h).first();
  if (!r || now - r.sls > SESSION_DAYS * DAY) return { ok: false, why: "login" };
  if (!r.active) return { ok: false, why: "suspended" };
  if (r.expires_at < now) return { ok: false, why: "expired" };
  const dv = await env.DB.prepare("SELECT removed FROM devices WHERE user_id=? AND did=?").bind(r.id, r.did).first();
  if (!dv || dv.removed) { await env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(h).run(); return { ok: false, why: "removed" }; }
  if (now - r.sls > MIN) ctx.waitUntil(touch(req, env, r, h, now));
  return { ok: true, user: r, sid: h };
}
async function touch(req, env, u, h, now) {
  const ip = req.headers.get("cf-connecting-ip") || "", iph = (await sha(ip + u.id)).slice(0, 12);
  await env.DB.batch([
    env.DB.prepare("UPDATE sessions SET last_seen=? WHERE id=?").bind(now, h),
    env.DB.prepare("UPDATE devices SET last_seen=?,iph=?,country=COALESCE(?,country),city=COALESCE(?,city) WHERE user_id=? AND did=?").bind(now, iph, (req.cf && req.cf.country) || null, (req.cf && req.cf.city) || null, u.id, u.did)
  ]);
  // استخدام متزامن من جهاز آخر بعنوان شبكة مختلف
  const other = await env.DB.prepare("SELECT id FROM devices WHERE user_id=? AND did<>? AND removed=0 AND last_seen>? AND iph IS NOT NULL AND iph<>?").bind(u.id, u.did, now - 3 * MIN, iph).first();
  if (!other) return;
  const recent = await env.DB.prepare("SELECT COUNT(*) n FROM events WHERE user_id=? AND kind='concurrent' AND ts>?").bind(u.id, now - 30 * MIN).first();
  if (recent.n) return;
  await ev(env, u, "concurrent", "استخدام من جهازين في وقت متقارب وبشبكتين مختلفتين");
  const day = await env.DB.prepare("SELECT COUNT(*) n FROM events WHERE user_id=? AND kind='concurrent' AND ts>?").bind(u.id, now - DAY).first();
  if (day.n >= 3 && u.warn_at < now - DAY) {
    await env.DB.prepare("UPDATE users SET warn_at=? WHERE id=?").bind(now, u.id).run();
    await alertOwner(env, "تنبيه: استخدام متزامن متكرر — " + u.email, ["الحساب: " + u.email, "تكرر الاستخدام من أجهزة في وقت متقارب 3 مرات خلال 24 ساعة.", "تم عرض تنبيه واضح للمستخدم داخل الموقع.", "الوقت: " + fmt(now)]);
  }
}

/* ---------- الواجهة البرمجية ---------- */
async function body(req) { try { return await req.json(); } catch (e) { return {}; } }
async function tooMany(env, k, max, win) {
  const r = await env.DB.prepare("SELECT COUNT(*) n FROM attempts WHERE k=? AND ts>?").bind(k, Date.now() - win).first();
  return r.n >= max;
}
const fail = (env, k) => env.DB.prepare("INSERT INTO attempts(k,ts) VALUES(?,?)").bind(k, Date.now()).run();

function adminOk(req, env) {
  const c = cookies(req).adm;
  if (!c || !env.ADMIN_PASSWORD) return Promise.resolve(false);
  const [exp, sig] = c.split(".");
  if (!exp || +exp < Date.now()) return Promise.resolve(false);
  return hmac(env, exp).then(s => same(s, sig));
}
const hmac = async (env, m) => {
  const k = await crypto.subtle.importKey("raw", enc.encode("adm|" + env.ADMIN_PASSWORD), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", k, enc.encode(m)));
};

async function api(req, env, ctx, url, p) {
  const m = req.method;
  if (m !== "GET") {
    if (!/application\/json/.test(req.headers.get("content-type") || "")) return json({ error: "bad" }, 400);
    const o = req.headers.get("origin");
    if (o && new URL(o).host !== url.host) return json({ error: "bad" }, 403);
  }
  const ip = req.headers.get("cf-connecting-ip") || "";

  /* ----- طلبات الاشتراك الذاتية ----- */
  if (p === "/api/signup/code" && m === "POST") {
    const b = await body(req), email = String(b.email || "").trim().toLowerCase();
    if (!okEmail(email)) return json({ error: "البريد غير صالح" }, 400);
    if (!env.RESEND_API_KEY || !env.MAIL_FROM) return json({ error: "خدمة التحقق غير متاحة حاليًا. تواصل معنا عبر واتساب." }, 503);
    if (await tooMany(env, "sc:" + email, 3, 60 * MIN) || await tooMany(env, "si:" + ip, 10, 60 * MIN)) return json({ error: "طلبات كثيرة. حاول بعد قليل." }, 429);
    await fail(env, "sc:" + email); await fail(env, "si:" + ip);
    const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
    await env.DB.prepare("INSERT OR REPLACE INTO codes(email,h,exp,tries) VALUES(?,?,?,0)").bind(email, await sha(code + "|" + email), Date.now() + 10 * MIN).run();
    const r = await mailUser(env, email, "رمز التحقق من بريدك", ["رمز التحقق الخاص بك: " + code, "الرمز صالح لمدة 10 دقائق. إن لم تطلبه فتجاهل هذه الرسالة."]);
    if (!r.ok) return json({ error: "تعذّر إرسال الرمز. تأكد من البريد وحاول مرة أخرى." }, 502);
    return json({ ok: true });
  }
  if (p === "/api/signup" && m === "POST") {
    const b = await body(req), now = Date.now(), email = String(b.email || "").trim().toLowerCase(),
      name = String(b.name || "").trim().slice(0, 60), pw = String(b.password || ""), plan = PLAN_DAYS[b.plan] ? b.plan : null,
      ref = String(b.ref || "").trim().slice(0, 80), code = String(b.code || "").trim();
    if (!okEmail(email) || !plan) return json({ error: "أكمل الحقول بشكل صحيح" }, 400);
    if (b.agree !== true) return json({ error: "يجب الموافقة على الشروط للمتابعة" }, 400);
    if (await tooMany(env, "ss:" + ip, 8, 60 * MIN)) return json({ error: "طلبات كثيرة. حاول بعد قليل." }, 429);
    const c = await env.DB.prepare("SELECT * FROM codes WHERE email=?").bind(email).first();
    if (!c || c.exp < now || c.tries >= 5) return json({ error: "رمز التحقق منتهٍ أو غير موجود. اطلب رمزًا جديدًا." }, 400);
    if (!same(await sha(code + "|" + email), c.h)) {
      await env.DB.prepare("UPDATE codes SET tries=tries+1 WHERE email=?").bind(email).run(); await fail(env, "ss:" + ip);
      return json({ error: "رمز التحقق غير صحيح" }, 400);
    }
    const ex = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(email).first();
    if (!ex && (name.length < 2 || pw.length < 8 || pw.length > 100)) return json({ error: "اكتب اسمك، وكلمة مرور من 8 أحرف على الأقل" }, 400);
    await env.DB.prepare("DELETE FROM codes WHERE email=?").bind(email).run();
    await fail(env, "ss:" + ip);
    if (ex) {
      // بريد لديه حساب: يُعامل الطلب كتجديد (تحقّق ملكية البريد بالرمز)
      const old = await env.DB.prepare("SELECT id FROM requests WHERE user_id=? AND kind='renew' AND status='pending'").bind(ex.id).first();
      if (old) await env.DB.prepare("UPDATE requests SET plan=?,ref=?,created_at=? WHERE id=?").bind(plan, ref, now, old.id).run();
      else await env.DB.prepare("INSERT INTO requests(kind,user_id,email,name,plan,ref,created_at) VALUES('renew',?,?,?,?,?,?)").bind(ex.id, ex.email, ex.name || "", plan, ref, now).run();
      await ev(env, ex, "renew_request", PLAN_NAME[plan] + (ref ? " — مرجع: " + ref : "") + TERMS_OK);
    } else {
      const salt = rand(16), hash = await pbkdf2(pw, salt);
      const old = await env.DB.prepare("SELECT id FROM requests WHERE email=? AND kind='new' AND status='pending'").bind(email).first();
      if (old) await env.DB.prepare("UPDATE requests SET name=?,salt=?,hash=?,plan=?,ref=?,created_at=? WHERE id=?").bind(name, salt, hash, plan, ref, now, old.id).run();
      else await env.DB.prepare("INSERT INTO requests(kind,email,name,salt,hash,plan,ref,created_at) VALUES('new',?,?,?,?,?,?,?)").bind(email, name, salt, hash, plan, ref, now).run();
      try { const dv = cookies(req).dvd; if (/^[0-9a-f]{32}$/.test(dv || "") && await env.DB.prepare("SELECT 1 x FROM demo_lt WHERE k=?").bind("d" + dv).first()) await env.DB.prepare("INSERT OR IGNORE INTO demo_conv(k,day) VALUES(?,?)").bind("d" + dv, riyadhDay()).run(); } catch (e) { }
      await ev(env, { id: null, email }, "signup_request", name + " — " + PLAN_NAME[plan] + (ref ? " — مرجع: " + ref : "") + TERMS_OK);
    }
    ctx.waitUntil(alertOwner(env, (ex ? "طلب تجديد اشتراك — " : "طلب اشتراك جديد — ") + email, [
      "البريد: " + email + " (تم التحقق منه)", ex ? "" : "الاسم: " + name, "الباقة: " + PLAN_NAME[plan], "مرجع التحويل: " + (ref || "—"),
      "افتح لوحة المسؤول للقبول بعد التأكد من وصول المبلغ.", "الوقت: " + fmt(now)
    ]));
    return json({ ok: true });
  }

  if (p === "/api/demo-left" && m === "GET") {
    try {
      const v = await demoVisitor(req), K = await demoKeys(req);
      return json({ left: v.bot ? DEMO_FREE_LIMIT : await demoLeftLT(env, K), limit: DEMO_FREE_LIMIT }, 200, { "set-cookie": ck("dvd", K.did, 800) });
    } catch (e) { return json({ left: DEMO_FREE_LIMIT, limit: DEMO_FREE_LIMIT }); }
  }
  if (p === "/api/demo-track" && m === "POST") {
    let left = null;
    try {
      const ua = req.headers.get("user-agent") || "", ip = req.headers.get("cf-connecting-ip") || "";
      if (!ua || BOT.test(ua)) return json({ ok: true });
      const b = await body(req), f = String(b.form || ""), k = String(b.kind || "");
      if (DEMO_FORMS_ALL.includes(f) && (k === "pdf" || k === "word")) {
        const day = riyadhDay(), vh = (await sha(ip + "|" + ua + "|" + day + "|v1")).slice(0, 16);
        await env.DB.prepare("INSERT INTO demo_dl(day,form,kind,vh,n) VALUES(?,?,?,?,1) ON CONFLICT(day,form,kind,vh) DO UPDATE SET n=n+1").bind(day, f, k, vh).run();
        if (f === DEMO_OPEN) {
          const K = await demoKeys(req);
          for (const k of [K.ik, K.dk]) await env.DB.prepare("INSERT INTO demo_lt(k,n) VALUES(?,1) ON CONFLICT(k) DO UPDATE SET n=n+1").bind(k).run();
          left = await demoLeftLT(env, K);
          try { await env.DB.prepare("INSERT OR IGNORE INTO demo_try(day,k) VALUES(?,?)").bind(day, K.dk).run(); if (left <= 0) await env.DB.prepare("INSERT OR IGNORE INTO demo_full(k,day) VALUES(?,?)").bind(K.dk, day).run(); } catch (e) { }
          return json({ ok: true, left }, 200, { "set-cookie": ck("dvd", K.did, 800) });
        }
        if (Math.random() < 0.1) await trafficCheck(env);
      }
    } catch (e) { }
    return json({ ok: true, left });
  }

  if (p === "/api/trial" && m === "POST") {
    return json({ error: "التجربة المجانية غير متاحة. يمكنك معاينة النماذج وتجربة «تحليل الدرجات» مجانًا من صفحة المعرض." }, 404);
    const b = await body(req), now = Date.now(), email = String(b.email || "").trim().toLowerCase(),
      name = String(b.name || "").trim().slice(0, 60), pw = String(b.password || ""), code = String(b.code || "").trim();
    if (!okEmail(email) || name.length < 2 || pw.length < 8 || pw.length > 100) return json({ error: "اكتب اسمك وبريدك، وكلمة مرور من 8 أحرف على الأقل" }, 400);
    if (await tooMany(env, "ss:" + ip, 8, 60 * MIN)) return json({ error: "طلبات كثيرة. حاول بعد قليل." }, 429);
    const c = await env.DB.prepare("SELECT * FROM codes WHERE email=?").bind(email).first();
    if (!c || c.exp < now || c.tries >= 5) return json({ error: "رمز التحقق منتهٍ أو غير موجود. اطلب رمزًا جديدًا." }, 400);
    if (!same(await sha(code + "|" + email), c.h)) {
      await env.DB.prepare("UPDATE codes SET tries=tries+1 WHERE email=?").bind(email).run(); await fail(env, "ss:" + ip);
      return json({ error: "رمز التحقق غير صحيح" }, 400);
    }
    if (await env.DB.prepare("SELECT id FROM users WHERE email=?").bind(email).first()) return json({ error: "هذا البريد لديه حساب بالفعل. سجّل الدخول، أو استعد كلمة المرور إن نسيتها." }, 409);
    if (await env.DB.prepare("SELECT email FROM trials WHERE email=?").bind(email).first()) return json({ error: "استُخدمت التجربة المجانية لهذا البريد من قبل. يمكنك الاشتراك من الأعلى." }, 409);
    const iph = (await sha(ip + "|trial")).slice(0, 16);
    const used = await env.DB.prepare("SELECT COUNT(*) n FROM trials WHERE iph=? AND ts>?").bind(iph, now - 30 * DAY).first();
    if (used.n >= 3) return json({ error: "تعذّر بدء تجربة جديدة من هذه الشبكة. يمكنك الاشتراك أو التواصل معنا." }, 429);
    await env.DB.prepare("DELETE FROM codes WHERE email=?").bind(email).run();
    await fail(env, "ss:" + ip);
    const salt = rand(16);
    await env.DB.batch([
      env.DB.prepare("INSERT INTO trials(email,ts,iph) VALUES(?,?,?)").bind(email, now, iph),
      env.DB.prepare("INSERT INTO users(email,name,salt,hash,expires_at,max_devices,created_at,note) VALUES(?,?,?,?,?,?,?,?)").bind(email, name, salt, await pbkdf2(pw, salt), now + TRIAL_DAYS * DAY, 1, now, TRIAL_NOTE)
    ]);
    await ev(env, { id: null, email }, "trial_start", name + " — تجربة مجانية " + TRIAL_DAYS + " أيام");
    return json({ ok: true });
  }

  /* ----- استعادة كلمة المرور ----- */
  if (p === "/api/forgot" && m === "POST") {
    const b = await body(req), email = String(b.email || "").trim().toLowerCase();
    if (!okEmail(email)) return json({ ok: true });
    if (await tooMany(env, "fp:" + email, 3, 60 * MIN) || await tooMany(env, "fi:" + ip, 10, 60 * MIN)) return json({ error: "طلبات كثيرة. حاول بعد قليل." }, 429);
    await fail(env, "fp:" + email); await fail(env, "fi:" + ip);
    const u = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(email).first();
    if (u && env.RESEND_API_KEY && env.MAIL_FROM) {
      const tok = rand(32);
      await env.DB.prepare("INSERT INTO resets(h,user_id,exp) VALUES(?,?,?)").bind(await sha(tok), u.id, Date.now() + 60 * MIN).run();
      await ev(env, u, "password_reset_request", "طُلب رابط استعادة كلمة المرور");
      ctx.waitUntil(mailUser(env, email, "استعادة كلمة المرور", ["وصلنا طلب لتعيين كلمة مرور جديدة لحسابك.", "الرابط صالح لمدة ساعة ويُستخدم مرة واحدة. إن لم تطلبه فتجاهل هذه الرسالة."], { url: siteUrl(env, url) + "/reset?t=" + tok, text: "تعيين كلمة مرور جديدة" }));
    }
    return json({ ok: true });
  }
  if (p === "/api/reset" && m === "POST") {
    const b = await body(req), tok = String(b.token || ""), pw = String(b.password || "");
    if (await tooMany(env, "ri:" + ip, 10, 60 * MIN)) return json({ error: "محاولات كثيرة. حاول لاحقًا." }, 429);
    if (pw.length < 8 || pw.length > 100) return json({ error: "كلمة المرور 8 أحرف على الأقل" }, 400);
    const r = /^[0-9a-f]{64}$/.test(tok) ? await env.DB.prepare("SELECT * FROM resets WHERE h=?").bind(await sha(tok)).first() : null;
    if (!r || r.exp < Date.now()) { await fail(env, "ri:" + ip); return json({ error: "الرابط غير صالح أو انتهت صلاحيته. اطلب رابطًا جديدًا." }, 400); }
    const u = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(r.user_id).first();
    if (!u) return json({ error: "الرابط غير صالح" }, 400);
    const salt = rand(16);
    await env.DB.batch([
      env.DB.prepare("UPDATE users SET salt=?,hash=? WHERE id=?").bind(salt, await pbkdf2(pw, salt), u.id),
      env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(u.id),
      env.DB.prepare("DELETE FROM resets WHERE user_id=?").bind(u.id)
    ]);
    await ev(env, u, "password_reset", "غُيّرت كلمة المرور عبر رابط الاستعادة");
    return json({ ok: true });
  }

  if (p === "/api/login" && m === "POST") {
    const b = await body(req), email = String(b.email || "").trim().toLowerCase(), pw = String(b.password || "");
    if (!email || !pw) return json({ error: "أدخل البريد وكلمة المرور" }, 400);
    if (await tooMany(env, "u:" + email, 8, 15 * MIN) || await tooMany(env, "i:" + ip, 20, 15 * MIN))
      return json({ error: "محاولات كثيرة. انتظر 15 دقيقة ثم حاول مرة أخرى." }, 429);
    const u = await env.DB.prepare("SELECT * FROM users WHERE email=?").bind(email).first();
    const okPw = u ? same(await pbkdf2(pw, u.salt), u.hash) : (await pbkdf2(pw, "x"), false);
    if (!okPw) { await fail(env, "u:" + email); await fail(env, "i:" + ip); try { await suspiciousCheck(env); } catch (e) { } return json({ error: "البريد أو كلمة المرور غير صحيحة" }, 401); }
    if (!u.active) return json({ error: "الحساب موقوف. تواصل مع المسؤول." }, 403);
    const now = Date.now();
    if (u.expires_at < now) return json({ error: "انتهى اشتراكك بتاريخ " + fmtD(u.expires_at) + ". تواصل مع المسؤول للتجديد." }, 403);

    const did = cookies(req).did && /^[0-9a-f]{32}$/.test(cookies(req).did) ? cookies(req).did : rand(16);
    const iph = (await sha(ip + u.id)).slice(0, 12), lb = label(req.headers.get("user-agent")), cf = req.cf || {};
    const ex = await env.DB.prepare("SELECT removed FROM devices WHERE user_id=? AND did=?").bind(u.id, did).first();
    let isNew = false, over = false, count = 0;
    if (!ex || ex.removed) {
      const c = await env.DB.prepare("SELECT COUNT(*) n FROM devices WHERE user_id=? AND removed=0 AND last_seen>? AND did<>?").bind(u.id, now - DEVICE_WINDOW, did).first();
      count = c.n + 1; isNew = true; over = count > u.max_devices;
      if (over) {
        const recent = await env.DB.prepare("SELECT id FROM events WHERE user_id=? AND kind='blocked' AND ts>?").bind(u.id, now - 60 * MIN).first();
        await ev(env, u, "blocked", `${lb} — ${where(cf)} — مرفوض: الحد ${u.max_devices} أجهزة`);
        await env.DB.prepare("UPDATE users SET warn_at=? WHERE id=?").bind(now, u.id).run();
        if (!recent) ctx.waitUntil(alertOwner(env, "⛔ تم رفض جهاز جديد — " + u.email, [
          "الحساب: " + u.email, "الجهاز المرفوض: " + lb, "الموقع التقريبي: " + where(cf),
          "الأجهزة المسجلة: " + (count - 1) + " من " + u.max_devices, "الوقت: " + fmt(now),
          "هذا مؤشر محتمل على مشاركة الحساب."
        ]));
        return json({ error: "وصل حسابك إلى الحد الأقصى (" + DV(u.max_devices) + "). ادخل من أحد أجهزتك المسجلة ثم افتح «حسابي» واحذف جهازًا، وبعدها سجّل الدخول هنا. الاشتراك شخصي ولا تجوز مشاركته." }, 403);
      }
      if (ex) await env.DB.prepare("UPDATE devices SET removed=0,label=?,country=?,city=?,iph=?,first_seen=?,last_seen=? WHERE user_id=? AND did=?").bind(lb, cf.country || null, cf.city || null, iph, now, now, u.id, did).run();
      else await env.DB.prepare("INSERT INTO devices(user_id,did,label,country,city,iph,first_seen,last_seen) VALUES(?,?,?,?,?,?,?,?)").bind(u.id, did, lb, cf.country || null, cf.city || null, iph, now, now).run();
    } else {
      await env.DB.prepare("UPDATE devices SET last_seen=?,iph=?,label=? WHERE user_id=? AND did=?").bind(now, iph, lb, u.id, did).run();
    }
    const tok = rand(32);
    await env.DB.prepare("INSERT INTO sessions(id,user_id,did,created_at,last_seen) VALUES(?,?,?,?,?)").bind(await sha(tok), u.id, did, now, now).run();
    await env.DB.prepare("DELETE FROM sessions WHERE last_seen<?").bind(now - SESSION_DAYS * DAY).run();
    await env.DB.prepare("DELETE FROM attempts WHERE ts<?").bind(now - DAY).run();
    if (isNew) {
      await ev(env, u, over ? "over_limit" : "new_device", `${lb} — ${where(cf)} — جهاز ${count} من ${u.max_devices}`);
      if (over) await env.DB.prepare("UPDATE users SET warn_at=? WHERE id=?").bind(now, u.id).run();
      ctx.waitUntil(alertOwner(env, (over ? "⚠️ تجاوز عدد الأجهزة — " : "دخول من جهاز جديد — ") + u.email, [
        "الحساب: " + u.email, "الجهاز: " + lb, "الموقع التقريبي: " + where(cf),
        `عدد الأجهزة الآن: ${count} من ${u.max_devices}` + (over ? " (تجاوز الحد)" : ""), "الوقت: " + fmt(now),
        over ? "تم عرض تنبيه واضح للمستخدم داخل الموقع." : ""
      ]));
    }
    const rs = json({ ok: true });
    rs.headers.append("set-cookie", ck("sid", tok, SESSION_DAYS));
    rs.headers.append("set-cookie", ck("did", did, 400));
    return rs;
  }

  if (p === "/api/logout" && m === "POST") {
    const c = cookies(req);
    if (c.sid) await env.DB.prepare("DELETE FROM sessions WHERE id=?").bind(await sha(c.sid)).run();
    return json({ ok: true }, 200, { "set-cookie": ckDel("sid") });
  }

  if (p === "/api/me" || p === "/api/ack" || p === "/api/password" || p === "/api/device" || p === "/api/renew" || p === "/api/profile" || p === "/api/track") {
    const s = await getSession(req, env, ctx);
    if (!s.ok) return json({ error: s.why }, 401);
    const u = s.user, now = Date.now();
    if (p === "/api/track" && m === "POST") {
      const b = await body(req), f = String(b.form || ""), k = String(b.kind || "");
      if (FORM_NAMES[f] && USE_KINDS.includes(k))
        await env.DB.prepare("INSERT INTO usage(day,form,kind,user_id,n) VALUES(?,?,?,?,1) ON CONFLICT(day,form,kind,user_id) DO UPDATE SET n=n+1").bind(riyadhDay(), f, k, u.id).run();
      return json({ ok: true });
    }
    if (p === "/api/ack" && m === "POST") {
      const b = await body(req);
      if (b.kind === "welcome") await env.DB.prepare("UPDATE users SET welcome_ack=1 WHERE id=?").bind(u.id).run();
      else if (b.kind === "warn") await env.DB.prepare("UPDATE users SET warn_ack=? WHERE id=?").bind(u.warn_at, u.id).run();
      return json({ ok: true });
    }
    if (p === "/api/profile") {
      // «بيانات مدرستي»: اختيارية، تُحفظ فقط بما يدخله المشترك بنفسه في «حسابي»
      if (m === "GET") {
        const r = await env.DB.prepare("SELECT dept,school,principal,teacher,gv,subjects,grades,sections,updated_at FROM profiles WHERE user_id=?").bind(u.id).first();
        return json({ saved: !!r, updated: r ? r.updated_at : 0, dept: r ? r.dept : "", school: r ? r.school : "", principal: r ? r.principal : "", teacher: r ? (r.teacher || "") : "", gv: r ? r.gv : "", subjects: r ? (r.subjects || "") : "", grades: r ? (r.grades || "") : "", sections: r ? (r.sections || "") : "" });
      }
      if (m === "POST") {
        const b = await body(req), cl = x => String(x || "").replace(/\s+/g, " ").trim().slice(0, 80);
        const dept = cl(b.dept), school = cl(b.school), principal = cl(b.principal), teacher = cl(b.teacher), gv = b.gv === "m" || b.gv === "f" ? b.gv : "", ls = x => String(x || "").split(/[\n\r,،؛;]+/).map(y => y.replace(/\s+/g, " ").trim().slice(0, 40)).filter(Boolean).filter((y, i, a) => a.indexOf(y) === i).slice(0, 12).join("\n"), subjects = ls(b.subjects), grades = ls(b.grades), sections = ls(b.sections);
        if (!dept && !school && !principal && !teacher && !gv && !subjects && !grades && !sections) return json({ error: "اكتب بيانًا واحدًا على الأقل" }, 400);
        await env.DB.prepare("INSERT INTO profiles(user_id,dept,school,principal,teacher,gv,subjects,grades,sections,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET dept=excluded.dept,school=excluded.school,principal=excluded.principal,teacher=excluded.teacher,gv=excluded.gv,subjects=excluded.subjects,grades=excluded.grades,sections=excluded.sections,updated_at=excluded.updated_at").bind(u.id, dept, school, principal, teacher, gv, subjects, grades, sections, now).run();
        return json({ ok: true, dept, school, principal, teacher, gv, subjects, grades, sections });
      }
      if (m === "DELETE") {
        await env.DB.prepare("DELETE FROM profiles WHERE user_id=?").bind(u.id).run();
        return json({ ok: true });
      }
      return json({ error: "method" }, 405);
    }
    if (p === "/api/renew" && m === "POST") {
      const b = await body(req), plan = PLAN_DAYS[b.plan] ? b.plan : null, ref = String(b.ref || "").trim().slice(0, 80);
      if (!plan) return json({ error: "اختر الباقة" }, 400);
      if (b.agree !== true) return json({ error: "يجب الموافقة على الشروط للمتابعة" }, 400);
      if (await tooMany(env, "rn:" + u.id, 5, 60 * MIN)) return json({ error: "طلبات كثيرة. حاول لاحقًا." }, 429);
      await fail(env, "rn:" + u.id);
      const old = await env.DB.prepare("SELECT id FROM requests WHERE user_id=? AND kind='renew' AND status='pending'").bind(u.id).first();
      if (old) await env.DB.prepare("UPDATE requests SET plan=?,ref=?,created_at=? WHERE id=?").bind(plan, ref, now, old.id).run();
      else await env.DB.prepare("INSERT INTO requests(kind,user_id,email,name,plan,ref,created_at) VALUES('renew',?,?,?,?,?,?)").bind(u.id, u.email, u.name || "", plan, ref, now).run();
      await ev(env, u, "renew_request", PLAN_NAME[plan] + (ref ? " — مرجع: " + ref : "") + TERMS_OK);
      ctx.waitUntil(alertOwner(env, "طلب تجديد اشتراك — " + u.email, ["المشترك: " + u.email, "الباقة: " + PLAN_NAME[plan], "مرجع التحويل: " + (ref || "—"), "افتح لوحة المسؤول للقبول بعد التأكد من وصول المبلغ.", "الوقت: " + fmt(now)]));
      return json({ ok: true });
    }
    if (p === "/api/device" && m === "POST") {
      const b = await body(req), d = String(b.did || "");
      if (!/^[0-9a-f]{32}$/.test(d) || d === u.did) return json({ error: "لا يمكن حذف هذا الجهاز" }, 400);
      const used = (await env.DB.prepare("SELECT COUNT(*) n FROM events WHERE user_id=? AND kind='user_remove' AND ts>?").bind(u.id, now - 30 * DAY).first()).n;
      if (used >= REMOVE_LIMIT) return json({ error: "وصلت إلى حد حذف الأجهزة (حذف جهاز واحد كل 30 يومًا). تواصل مع المسؤول لتغيير جهازك." }, 429);
      const tg = await env.DB.prepare("SELECT label,city,country FROM devices WHERE user_id=? AND did=?").bind(u.id, d).first();
      await env.DB.batch([env.DB.prepare("UPDATE devices SET removed=1 WHERE user_id=? AND did=?").bind(u.id, d), env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND did=?").bind(u.id, d)]);
      await ev(env, u, "user_remove", "حذف المستخدم جهازًا: " + (tg ? tg.label : "") + " (" + (used + 1) + " من " + REMOVE_LIMIT + ")");
      ctx.waitUntil(alertOwner(env, (used + 1 >= REMOVE_LIMIT ? "⚠️ " : "") + "مشترك حذف جهازًا — " + u.email, [
        "الحساب: " + u.email, "الجهاز المحذوف: " + (tg ? tg.label + " — " + [tg.city, tg.country].filter(Boolean).join("، ") : "—"),
        "عمليات الحذف خلال 30 يومًا: " + (used + 1) + " من " + REMOVE_LIMIT,
        used + 1 >= REMOVE_LIMIT ? "بلغ الحد، ولن يستطيع الحذف مجددًا حتى يتواصل معك. قد يكون هذا مؤشر مشاركة." : "", "الوقت: " + fmt(now)
      ]));
      return json({ ok: true });
    }
    if (p === "/api/password" && m === "POST") {
      const b = await body(req), np = String(b.new || "");
      if (!same(await pbkdf2(String(b.old || ""), u.salt), u.hash)) return json({ error: "كلمة المرور الحالية غير صحيحة" }, 400);
      if (np.length < 8) return json({ error: "كلمة المرور الجديدة قصيرة (8 أحرف على الأقل)" }, 400);
      const salt = rand(16);
      await env.DB.batch([
        env.DB.prepare("UPDATE users SET salt=?,hash=? WHERE id=?").bind(salt, await pbkdf2(np, salt), u.id),
        env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND id<>?").bind(u.id, s.sid)
      ]);
      return json({ ok: true });
    }
    const dv = (await env.DB.prepare("SELECT did,label,country,city,last_seen FROM devices WHERE user_id=? AND removed=0 AND last_seen>? ORDER BY last_seen DESC").bind(u.id, now - DEVICE_WINDOW).all()).results;
    const notice = u.warn_at > u.warn_ack ? "warn" : !u.welcome_ack ? "welcome" : null;
    return json({
      email: u.email, expires_at: u.expires_at, expires_text: fmtD(u.expires_at), days_left: Math.max(0, Math.ceil((u.expires_at - now) / DAY)),
      max_devices: u.max_devices, notice, trial: u.note === TRIAL_NOTE,
      devices: dv.map(d => ({ did: d.did, label: d.label, where: [d.city, d.country].filter(Boolean).join("، ") || "—", last: fmt(d.last_seen), current: d.did === u.did }))
    });
  }

  /* ----- المسؤول ----- */
  if (p === "/api/admin/login" && m === "POST") {
    if (!env.ADMIN_PASSWORD) return json({ error: "لم يُضبط سر ADMIN_PASSWORD" }, 500);
    if (await tooMany(env, "a:" + ip, 6, 15 * MIN)) return json({ error: "محاولات كثيرة. انتظر قليلًا." }, 429);
    const b = await body(req);
    if (!same(String(b.password || ""), env.ADMIN_PASSWORD)) { await fail(env, "a:" + ip); try { await suspiciousCheck(env); } catch (e) { } return json({ error: "كلمة المرور غير صحيحة" }, 401); }
    const exp = String(Date.now() + 12 * 3600e3);
    return json({ ok: true }, 200, { "set-cookie": ck("adm", exp + "." + await hmac(env, exp), 0.5) });
  }
  if (p.startsWith("/api/admin/")) {
    if (!await adminOk(req, env)) return json({ error: "auth" }, 401);
    const now = Date.now();
    if (p === "/api/admin/logout" && m === "POST") return json({ ok: true }, 200, { "set-cookie": ckDel("adm") });
    if (p === "/api/admin/requests" && m === "GET") {
      const rows = (await env.DB.prepare("SELECT id,kind,email,name,plan,ref,created_at FROM requests WHERE status='pending' ORDER BY id ASC").all()).results;
      return json({ requests: rows.map(r => ({ ...r, plan_name: PLAN_NAME[r.plan] || r.plan, days: PLAN_DAYS[r.plan] || 30, text: fmt(r.created_at) })) });
    }
    const rq = p.match(/^\/api\/admin\/request\/(\d+)\/(approve|reject)$/);
    if (rq && m === "POST") {
      const r = await env.DB.prepare("SELECT * FROM requests WHERE id=? AND status='pending'").bind(+rq[1]).first();
      if (!r) return json({ error: "الطلب غير موجود أو تمت معالجته" }, 404);
      const b = await body(req), site = siteUrl(env, new URL(req.url));
      if (rq[2] === "reject") {
        await env.DB.prepare("UPDATE requests SET status='rejected',decided_at=? WHERE id=?").bind(now, r.id).run();
        await ev(env, { id: r.user_id || null, email: r.email }, "signup_rejected", "رُفض الطلب");
        const reason = String(b.reason || "").trim().slice(0, 200);
        await mailUser(env, r.email, "بخصوص طلب اشتراكك", ["لم نتمكن من تأكيد طلب اشتراكك." + (reason ? " السبب: " + reason : ""), "إن كنت قد حوّلت المبلغ فتواصل معنا عبر واتساب مع إيصال التحويل."]);
        return json({ ok: true });
      }
      const days = Math.max(1, Math.min(3660, +b.days || PLAN_DAYS[r.plan] || 30));
      if (r.kind === "renew") {
        const u = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(r.user_id).first();
        if (!u) return json({ error: "الحساب غير موجود" }, 404);
        const exp = Math.max(now, u.expires_at) + days * DAY;
        await env.DB.prepare("UPDATE users SET expires_at=?,active=1,max_devices=CASE WHEN note=? AND max_devices<2 THEN 2 ELSE max_devices END,note=CASE WHEN note=? THEN '' ELSE note END WHERE id=?").bind(exp, TRIAL_NOTE, TRIAL_NOTE, u.id).run();
        await env.DB.prepare("UPDATE requests SET status='approved',decided_at=? WHERE id=?").bind(now, r.id).run();
        await ev(env, u, "signup_approved", "قُبل التجديد " + days + " يوم");
        await mailUser(env, u.email, "تم تجديد اشتراكك", ["تم تجديد اشتراكك في مُيَسِّر حتى " + fmtD(exp) + "."], { url: site + "/", text: "فتح الموقع" });
        return json({ ok: true });
      }
      const maxd = Math.max(1, Math.min(10, +b.max_devices || 3));
      try {
        await env.DB.prepare("INSERT INTO users(email,name,salt,hash,expires_at,max_devices,created_at) VALUES(?,?,?,?,?,?,?)").bind(r.email, r.name || "", r.salt, r.hash, now + days * DAY, maxd, now).run();
      } catch (e) { return json({ error: "هذا البريد لديه حساب بالفعل" }, 409); }
      await env.DB.prepare("UPDATE requests SET status='approved',decided_at=? WHERE id=?").bind(now, r.id).run();
      await ev(env, { id: null, email: r.email }, "signup_approved", "قُبل الاشتراك " + days + " يوم");
      await mailUser(env, r.email, "تم تفعيل اشتراكك", ["أهلًا " + (r.name || "") + "، تم تفعيل اشتراكك في مُيَسِّر لمدة " + days + " يومًا.", "سجّل الدخول بالبريد وكلمة المرور التي اخترتها عند التسجيل.", "ملاحظة: الاشتراك شخصي، ويُسمح بالدخول من " + DV(maxd) + "."], { url: site + "/login", text: "تسجيل الدخول" });
      return json({ ok: true });
    }
    if (p === "/api/admin/users" && m === "GET") {
      const rows = (await env.DB.prepare(`SELECT u.id,u.email,u.name,u.note,u.expires_at,u.active,u.max_devices,u.warn_at,u.warn_ack,
        (SELECT COUNT(*) FROM devices d WHERE d.user_id=u.id AND d.removed=0 AND d.last_seen>?) devs,
        (SELECT MAX(last_seen) FROM devices d WHERE d.user_id=u.id) last_seen,
        (SELECT city FROM devices d WHERE d.user_id=u.id AND d.city IS NOT NULL ORDER BY d.last_seen DESC LIMIT 1) city,
        (SELECT country FROM devices d WHERE d.user_id=u.id AND d.country IS NOT NULL ORDER BY d.last_seen DESC LIMIT 1) country,
        (SELECT COUNT(*) FROM events e WHERE e.user_id=u.id AND e.kind IN('over_limit','concurrent','blocked') AND e.ts>?) flags
        FROM users u ORDER BY u.id DESC`).bind(now - DEVICE_WINDOW, now - 7 * DAY).all()).results;
      const cg = (await env.DB.prepare("SELECT user_id,city,country FROM devices WHERE removed=0 AND last_seen>? AND (city IS NOT NULL OR country IS NOT NULL)").bind(now - 7 * DAY).all()).results, cs = {};
      for (const c of cg) (cs[c.user_id] = cs[c.user_id] || new Set()).add((c.city || "") + "|" + (c.country || ""));
      return json({
        now, users: rows.map(r => ({ ...r, cities: cs[r.id] ? cs[r.id].size : 0, expires_text: fmtD(r.expires_at), days_left: Math.ceil((r.expires_at - now) / DAY), last_text: r.last_seen ? fmt(r.last_seen) : "—", warned: r.warn_at > r.warn_ack })),
        mailer: !!(env.RESEND_API_KEY && env.ALERT_EMAIL)
      });
    }
    if (p === "/api/admin/testmail" && m === "POST") {
      if (!env.RESEND_API_KEY || !env.ALERT_EMAIL) return json({ error: "التنبيهات غير مفعّلة" }, 400);
      try { const r = await sendMail(env, "اختبار التنبيهات", "إذا وصلتك هذه الرسالة فالتنبيهات تعمل.\n" + fmt(now)); return json({ ok: r.status < 300, status: r.status, detail: r.body }); }
      catch (e) { return json({ ok: false, detail: String(e).slice(0, 200) }); }
    }
    if (p === "/api/admin/linkcheck" && m === "GET") {
      // فحص رابط شعار وزارة التعليم المذكور في صفحات النماذج
      const url = "https://www.moe.gov.sa/assets/logos/moe-logo.png", t0 = Date.now();
      try {
        const r = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(8000), headers: { "user-agent": "Mozilla/5.0 (link-check)" } });
        const type = r.headers.get("content-type") || "";
        const ok = r.status >= 200 && r.status < 300 && /^image\//i.test(type);
        return json({ ok, status: r.status, type, ms: Date.now() - t0, url, checked: now });
      } catch (e) { return json({ ok: false, status: 0, type: "", ms: Date.now() - t0, url, error: String(e).slice(0, 120), checked: now }); }
    }
    if (p === "/api/admin/backup" && m === "POST") {
      const r = await backupJob(env);
      return json(r, r.ok ? 200 : 400);
    }
    if (p === "/api/admin/usage" && m === "GET") {
      const d7 = riyadhDay(Date.now() - 6 * DAY), d30 = riyadhDay(Date.now() - 29 * DAY), today = riyadhDay();
      const q = async (sql, ...a) => (await env.DB.prepare(sql).bind(...a).all()).results;
      const forms = await q("SELECT form,kind,SUM(n) total,SUM(CASE WHEN day>=? THEN n ELSE 0 END) d7,SUM(CASE WHEN day>=? THEN n ELSE 0 END) d30,SUM(CASE WHEN day=? THEN n ELSE 0 END) d1,COUNT(DISTINCT CASE WHEN day>=? THEN user_id END) u30 FROM usage GROUP BY form,kind", d7, d30, today, d30);
      const users = await q("SELECT u.email,SUM(x.n) total,SUM(CASE WHEN x.day>=? THEN x.n ELSE 0 END) d30,MAX(x.day) last FROM usage x JOIN users u ON u.id=x.user_id GROUP BY x.user_id ORDER BY d30 DESC,total DESC LIMIT 15", d30);
      const days = await q("SELECT day,SUM(n) n FROM usage WHERE day>=? GROUP BY day ORDER BY day", riyadhDay(Date.now() - 13 * DAY));
      const d14 = riyadhDay(Date.now() - 13 * DAY);
      const fd = await q("SELECT form,day,SUM(n) n FROM usage WHERE day>=? GROUP BY form,day", d14);
      const ud = await q("SELECT u.email,x.day,x.form,x.kind,x.n FROM usage x JOIN users u ON u.id=x.user_id WHERE x.day>=? ORDER BY x.day DESC LIMIT 3000", d14);
      const rows = (await q("SELECT COUNT(*) c FROM usage"))[0].c;
      const cities = await q("SELECT country,city,COUNT(*) users,MAX(ls) last FROM (SELECT d.user_id,d.country,d.city,MAX(d.last_seen) ls FROM devices d JOIN users u ON u.id=d.user_id WHERE d.removed=0 AND u.active=1 GROUP BY d.user_id) GROUP BY country,city ORDER BY users DESC,last DESC");
      const fo = await q("SELECT form,COUNT(DISTINCT CASE WHEN day=? THEN user_id END) d1,COUNT(DISTINCT CASE WHEN day>=? THEN user_id END) u7,COUNT(DISTINCT user_id) u30,COUNT(*) t30 FROM form_open WHERE day>=? GROUP BY form", today, d7, d30);
      const vis = await q("SELECT page,day,COUNT(*) u,SUM(n) v FROM visits WHERE day>=? GROUP BY page,day", d14);
      const vtot = await q("SELECT page,COUNT(*) u,SUM(n) v,SUM(CASE WHEN day>=? THEN 1 ELSE 0 END) u7,SUM(CASE WHEN day=? THEN 1 ELSE 0 END) u1 FROM visits WHERE day>=? GROUP BY page", d7, today, d30);
      const since = Date.now() - 30 * DAY;
      const fun = await q("SELECT kind,COUNT(*) c FROM events WHERE ts>? AND kind IN('trial_start','signup_request','signup_approved') GROUP BY kind", since);
      const dl = await q("SELECT form,kind,COUNT(*) u,SUM(n) n FROM demo_dl WHERE day>=? GROUP BY form,kind", d30);
      const dlt = await q("SELECT kind,COUNT(*) u,SUM(n) n FROM demo_dl WHERE day>=? GROUP BY kind", d30);
      const vc = await q("SELECT country,city,COUNT(DISTINCT CASE WHEN page='demo' THEN day||vh END) demo,COUNT(DISTINCT day||vh) allv FROM visit_city WHERE day>=? GROUP BY country,city ORDER BY demo DESC,allv DESC LIMIT 25", d30);
      const load = await trafficStats(env);
      const one1 = async (sql, ...a) => ((await q(sql, ...a))[0] || {}).c || 0;
      const dtry = await one1("SELECT COUNT(DISTINCT k) c FROM demo_try WHERE day>=?", d30), dfull = await one1("SELECT COUNT(*) c FROM demo_full WHERE day>=?", d30), dconv = await one1("SELECT COUNT(*) c FROM demo_conv WHERE day>=?", d30);
      const dtrend = await q("SELECT day,COUNT(DISTINCT vh) u,SUM(n) n FROM demo_dl WHERE day>=? GROUP BY day ORDER BY day", d30);
      const dopen = await q("SELECT page,COUNT(*) u FROM visits WHERE day>=? AND page LIKE 'demo/%' GROUP BY page", d30);
      const dl1 = await q("SELECT COUNT(*) u FROM demo_dl WHERE day=?", today);
      return json({ dopen, dtry, dfull, dconv, dtrend, fo, forms, users, days, fd, ud, cities, vis, vtot, fun, dl, dlt, dl1: dl1[0] ? dl1[0].u : 0, vc, load, tr: TRAFFIC, pubnames: PUB_NAMES, rows, names: FORM_NAMES });
    }
    if (p === "/api/admin/events" && m === "GET") {
      const lim = Math.min(1000, Math.max(50, +new URL(req.url).searchParams.get("limit") || 150));
      const rows = (await env.DB.prepare("SELECT ts,email,kind,detail FROM events ORDER BY id DESC LIMIT ?").bind(lim).all()).results;
      return json({ events: rows.map(r => ({ ...r, text: fmt(r.ts) })) });
    }
    if (p === "/api/admin/user" && m === "POST") {
      const b = await body(req), email = String(b.email || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return json({ error: "البريد غير صالح" }, 400);
      const days = Math.max(1, Math.min(3660, +b.days || 30)), pw = String(b.password || "").trim() || tempPass(), salt = rand(16);
      try {
        await env.DB.prepare("INSERT INTO users(email,name,salt,hash,expires_at,max_devices,created_at,note) VALUES(?,?,?,?,?,?,?,?)")
          .bind(email, String(b.name || "").trim(), salt, await pbkdf2(pw, salt), now + days * DAY, Math.max(1, Math.min(10, +b.max_devices || 3)), now, String(b.note || "").trim()).run();
      } catch (e) { return json({ error: "هذا البريد مسجّل مسبقًا" }, 409); }
      return json({ ok: true, email, password: pw });
    }
    const mm = p.match(/^\/api\/admin\/user\/(\d+)\/(extend|suspend|activate|reset|delete|revoke|device|note)$/);
    if (mm && m === "POST") {
      const id = +mm[1], act = mm[2], b = await body(req);
      const u = await env.DB.prepare("SELECT * FROM users WHERE id=?").bind(id).first();
      if (!u) return json({ error: "غير موجود" }, 404);
      if (act === "extend") {
        const d = Math.max(1, Math.min(3660, +b.days || 30)), base = Math.max(now, u.expires_at);
        await env.DB.prepare("UPDATE users SET expires_at=?,active=1 WHERE id=?").bind(base + d * DAY, id).run();
        await ev(env, u, "extend", "تمديد " + d + " يوم");
      } else if (act === "suspend") {
        await env.DB.batch([env.DB.prepare("UPDATE users SET active=0 WHERE id=?").bind(id), env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id)]);
        await ev(env, u, "suspend", "");
      } else if (act === "activate") {
        await env.DB.prepare("UPDATE users SET active=1 WHERE id=?").bind(id).run();
      } else if (act === "reset") {
        const pw = tempPass(), salt = rand(16);
        await env.DB.batch([env.DB.prepare("UPDATE users SET salt=?,hash=? WHERE id=?").bind(salt, await pbkdf2(pw, salt), id), env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id)]);
        return json({ ok: true, password: pw });
      } else if (act === "delete") {
        // حذف الحساب: تُمسح بيانات الاستخدام، ويُحتفظ بالسجل المالي والإثباتي فقط (للنزاعات والأغراض النظامية)
        const KEEP = "('signup_request','renew_request','signup_approved','extend','suspend','account_deleted')";
        await env.DB.batch(["sessions", "devices", "resets", "profiles"].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id=?`).bind(id)).concat(
          env.DB.prepare(`DELETE FROM events WHERE (user_id=? OR email=?) AND kind NOT IN ${KEEP}`).bind(id, u.email),
          env.DB.prepare("UPDATE requests SET salt=NULL,hash=NULL WHERE user_id=? OR email=?").bind(id, u.email),
          env.DB.prepare("DELETE FROM codes WHERE email=?").bind(u.email),
          env.DB.prepare("DELETE FROM users WHERE id=?").bind(id)));
        await ev(env, u, "account_deleted", (u.name || "") + " — انتهاء الاشتراك: " + fmt(u.expires_at));
      } else if (act === "revoke") {
        await env.DB.batch([env.DB.prepare("UPDATE devices SET removed=1 WHERE user_id=?").bind(id), env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(id), env.DB.prepare("UPDATE users SET warn_ack=warn_at WHERE id=?").bind(id)]);
        await ev(env, u, "revoke", "أُزيلت كل الأجهزة");
      } else if (act === "device") {
        await env.DB.batch([env.DB.prepare("UPDATE devices SET removed=1 WHERE user_id=? AND id=?").bind(id, +b.device), env.DB.prepare("DELETE FROM sessions WHERE user_id=? AND did=(SELECT did FROM devices WHERE id=?)").bind(id, +b.device)]);
      } else if (act === "note") {
        await env.DB.prepare("UPDATE users SET note=?,max_devices=? WHERE id=?").bind(b.note === undefined ? (u.note || "") : String(b.note), Math.max(1, Math.min(10, +b.max_devices || u.max_devices)), id).run();
      }
      return json({ ok: true });
    }
    const dm = p.match(/^\/api\/admin\/user\/(\d+)\/devices$/);
    if (dm && m === "GET") {
      const rows = (await env.DB.prepare("SELECT id,label,country,city,first_seen,last_seen FROM devices WHERE user_id=? AND removed=0 ORDER BY last_seen DESC").bind(+dm[1]).all()).results;
      return json({ devices: rows.map(d => ({ id: d.id, label: d.label, where: [d.city, d.country].filter(Boolean).join("، ") || "—", first: fmt(d.first_seen), last: fmt(d.last_seen) })) });
    }
    return json({ error: "غير موجود" }, 404);
  }
  return json({ error: "غير موجود" }, 404);
}

/* ---------- سكربت الشريط الصغير والتنبيهات داخل الصفحات ---------- */
const ACCT_JS = `(function(){
var T="نسخة تجريبية — مُيَسِّر",L=[T,T,T,T,T,T,T,T].join("      "),NL=String.fromCharCode(92)+"A ",C=[];for(var i=0;i<24;i++)C.push(L);
var WM=".sheet:not(.mini){position:relative!important}.sheet{overflow:hidden!important}.sheet::after{content:'"+C.join(NL)+"';white-space:pre;position:absolute;left:-40%;right:-40%;top:-40%;bottom:-40%;transform:rotate(-30deg);font:800 24px/80px Tajawal,Tahoma,Arial,sans-serif;color:#17445a;opacity:.2;pointer-events:none;z-index:50;text-align:center;direction:rtl;overflow:hidden}";
function DVf(n){return n===1?"جهاز واحد":n===2?"جهازين":n+" أجهزة"}
var s=document.createElement("style");
s.textContent=".gate-bar,.gate-note{font-family:Tajawal,Tahoma,Arial,sans-serif;direction:rtl}.gate-bar{position:fixed;left:12px;bottom:12px;z-index:9998;background:#17445a;color:#fff;border-radius:99px;padding:6px 14px;font-size:13px;display:flex;gap:12px;align-items:center;box-shadow:0 2px 8px rgba(0,0,0,.25)}.gate-bar a,.gate-bar button{color:#fff;background:none;border:0;font:inherit;cursor:pointer;text-decoration:none;padding:0}.gate-bar a:hover,.gate-bar button:hover{text-decoration:underline}.gate-note{position:fixed;top:0;left:0;right:0;z-index:9999;padding:12px 16px;font-size:14px;line-height:1.7;display:flex;gap:12px;align-items:center;justify-content:center;flex-wrap:wrap;text-align:center}.gate-note.w{background:#b42318;color:#fff}.gate-note.i{background:#fff4d6;color:#4a3500;border-bottom:2px solid #e0b100}.gate-note button{background:#fff;color:#17445a;border:0;border-radius:8px;padding:6px 16px;font:inherit;font-weight:700;cursor:pointer}@media print{.gate-bar,.gate-note{display:none!important}}";
document.head.appendChild(s);
fetch("/api/me",{credentials:"same-origin"}).then(function(r){return r.ok?r.json():null}).then(function(m){
if(!m)return;
var bar=document.createElement("div");bar.className="gate-bar";bar.setAttribute("data-html2canvas-ignore","true");
bar.innerHTML='<a href="/account">حسابي</a><button type="button" id="gateOut">خروج</button>';
document.body.appendChild(bar);
document.getElementById("gateOut").onclick=function(){fetch("/api/logout",{method:"POST",headers:{"content-type":"application/json"},body:"{}"}).then(function(){location.href="/login"})};
function note(cls,text,kind,link){var n=document.createElement("div");n.className="gate-note "+cls;n.setAttribute("data-html2canvas-ignore","true");var t=document.createElement("span");t.textContent=text;n.appendChild(t);
if(link){var a=document.createElement("a");a.href=link;a.textContent="جدّد الآن";a.style.cssText="background:#fff;color:#17445a;border-radius:8px;padding:6px 16px;font-weight:700;text-decoration:none";n.appendChild(a)}
if(kind){var b=document.createElement("button");b.type="button";b.textContent="فهمت";b.onclick=function(){fetch("/api/ack",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({kind:kind})});n.remove()};n.appendChild(b)}
document.body.appendChild(n)}
if(m.trial){var w=document.createElement("style");w.textContent=WM;document.head.appendChild(w);
if(!m.notice)note("i","أنت على النسخة التجريبية: تُحفظ النماذج وتُطبع بعلامة مائية، وتنتهي التجربة خلال "+m.days_left+" أيام.",null,"/subscribe")}
if(m.notice==="warn")note("w","تنبيه: لاحظنا استخدام حسابك من أكثر من "+DVf(m.max_devices)+". الاشتراك شخصي ولا تجوز مشاركته، وتكرار ذلك قد يؤدي إلى إيقاف الحساب.","warn");
else if(m.notice==="welcome")note("i","مرحبًا بك. الاشتراك شخصي ولا تجوز مشاركته، ويُسمح بتسجيل الدخول من "+DVf(m.max_devices)+" كحد أقصى، ولن يُسمح بدخول جهاز إضافي إلا بعد حذف أحد أجهزتك من «حسابي».","welcome");
else if(m.days_left<=3)note("i","ينتهي اشتراكك خلال "+m.days_left+" أيام ("+m.expires_text+").",null,"/subscribe");
}).catch(function(){});
})();`;


const DEMO_PRE = `(function(){
var T="نسخة تجريبية — مُيَسِّر",L=[T,T,T,T,T,T,T,T].join("      "),NL=String.fromCharCode(92)+"A ",C=[];for(var i=0;i<24;i++)C.push(L);
var WM=".sheet:not(.mini){position:relative!important}.sheet{overflow:hidden!important}.sheet::after{content:'"+C.join(NL)+"';white-space:pre;position:absolute;left:-40%;right:-40%;top:-40%;bottom:-40%;transform:rotate(-30deg);font:800 24px/80px Tajawal,Tahoma,Arial,sans-serif;color:#17445a;opacity:.2;pointer-events:none;z-index:50;text-align:center;direction:rtl;overflow:hidden}";
var WM_STRONG=WM.replace("opacity:.2;","opacity:.3;"),WM_LIGHT=WM.replace("opacity:.2;","opacity:.07;").replace("/80px","/150px");
`;
const DEMO_CSS = ".demo-note{position:fixed;top:0;left:0;right:0;z-index:9999;background:#fff4d6;color:#4a3500;border-bottom:2px solid #e0b100;padding:10px 16px;font:14px/1.7 Tajawal,Tahoma,Arial,sans-serif;direction:rtl;text-align:center}.demo-note a{display:inline-block;margin:0 6px;background:#17445a;color:#fff;border-radius:8px;padding:4px 14px;font-weight:700;text-decoration:none}body{padding-top:48px}@media print{.demo-note{display:none!important}body{padding-top:0}}";
const DEMO_BODY = `var s=document.createElement("style");
s.textContent=WMX+DEMO_CSS;
document.head.appendChild(s);
var n=document.createElement("div");n.className="demo-note";n.setAttribute("data-html2canvas-ignore","true");
n.innerHTML=MSG+' <a href="/subscribe">'+LNK+'</a> <a href="/login" style="background:transparent;color:#17445a;border:1.5px solid #17445a">لديّ حساب؟ تسجيل الدخول</a>';
document.body.insertBefore(n,document.body.firstChild);
`;
const GALLERY_JS = `var cs=document.querySelectorAll("a[href^='/demo/']");for(var g=0;g<cs.length;g++){var hr=cs[g].getAttribute("href"),live=/\\/demo\\/(analysis|picker|timer|dates)$/.test(hr);var bd=document.createElement("span");bd.textContent=/\\/demo\\/analysis$/.test(hr)?"مجاني":live?"تجربة حية":"معاينة";bd.style.cssText="display:inline-block;margin:4px;padding:2px 10px;border-radius:99px;font-size:12px;font-weight:700;background:"+(live?"#17445a":"#e8eef2")+";color:"+(live?"#fff":"#17445a");cs[g].appendChild(bd)}`;
const DEMO_TRACK = `(function(){var F=(location.pathname.match(/^\\/demo\\/([a-z-]+)/)||[])[1];if(!F)return;var last="",left=null;
function upd(r){if(r&&typeof r.left==="number")left=r.left}
function send(k){try{fetch("/api/demo-track",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({form:F,kind:k}),keepalive:true}).then(function(r){return r.json()}).then(upd).catch(function(){})}catch(e){}}
if(F==="analysis"){try{fetch("/api/demo-left").then(function(r){return r.json()}).then(upd).catch(function(){})}catch(e){}}
function block(){if(document.getElementById("demoLimit"))return;var o=document.createElement("div");o.id="demoLimit";o.setAttribute("data-html2canvas-ignore","true");o.style.cssText="position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px;direction:rtl;font-family:Tajawal,Tahoma,Arial,sans-serif";o.innerHTML='<div style="background:#fff;border-radius:14px;max-width:420px;padding:22px;text-align:center;line-height:1.9;color:#16242f"><b style="font-size:18px">انتهت محاولاتك المجانية</b><p style="margin:8px 0 14px">استخدمتَ التحميلات المجانية الثلاثة لهذا النموذج. اشترك للاستخدام بلا حدود وبقية النماذج.</p><a href="/subscribe" style="display:inline-block;background:#17445a;color:#fff;border-radius:8px;padding:8px 20px;font-weight:700;text-decoration:none;margin-left:8px">اشترك الآن</a><button type="button" id="demoLimitOk" style="border:1px solid #ccd5db;background:#fff;border-radius:8px;padding:8px 20px;font:inherit;cursor:pointer">حسنًا</button></div>';document.body.appendChild(o);document.getElementById("demoLimitOk").onclick=function(){o.remove()}}
document.addEventListener("click",function(e){var b=e.target.closest&&e.target.closest("#pdf,#word");if(!b)return;if(F==="analysis"&&left!==null&&left<=0){e.preventDefault();e.stopPropagation();block();return}last=b.id},true);
var pm=document.getElementById("pm")||document.getElementById("msg");
if(pm)new MutationObserver(function(){var t=pm.textContent||"";if(/^تم تجهيز/.test(t)&&(last==="pdf"||last==="word")){send(last);last=""}}).observe(pm,{childList:true,characterData:true,subtree:true})})();`;
function demoJs(f) {
  const preview = !!PREVIEW_DATA[f], gallery = !f, live = LIVE_TOOLS.includes(f);
  const msg = live ? "هذه الأداة تعمل مباشرة للتجربة. اشترك لتحصل على بقية النماذج وتحفظها PDF أو Word." : gallery ? "اضغط أي نموذج لمعاينته. وجرّب «تحليل الدرجات» مجانًا وبدون علامة مائية وبدون تسجيل."
    : preview ? "معاينة جاهزة ببيانات تجريبية، ويمكن بعد الاشتراك تغيير الصيغة بين مؤنث ومذكر. جرّب «تحليل الدرجات» مباشرة مجانًا."
    : "«تحليل الدرجات» مجاني بدون علامة مائية وبدون تسجيل، بحد 3 تحميلات. اضغط «بيانات تجريبية» أو اكتب درجاتك ثم حمّل التقرير PDF أو Word.";
  return DEMO_PRE + "var MSG=" + JSON.stringify(msg) + ",DEMO_CSS=" + JSON.stringify(DEMO_CSS) + ",WMX=" + (f === DEMO_OPEN || live ? '""' : "WM_LIGHT") + ",LNK=" + JSON.stringify(f === DEMO_OPEN ? "اشترك لبقية النماذج" : "اشترك للنسخة الكاملة") + ";" + DEMO_BODY + (preview ? previewJs(f) : "") + (gallery ? GALLERY_JS : "") + "})();" + (gallery ? "" : DEMO_TRACK);
}


const DEMO_OPEN = "analysis";
const DEMO_FORMS_ALL = ["report", "strategy", "activity", "radio", "analysis", "remedial", "enrichment", "certificate", "visit", "plc", "parent", "environment", "waiting", "attendance", "minutes", "learning", "tracking", "grades", "gradesfinal", "portfolio", "quiz", "worksheet", "picker", "timer", "dates", "pdf-tools"];
for (const f of DEMO_FORMS_ALL) if (!PUB_NAMES["demo/" + f]) PUB_NAMES["demo/" + f] = "معاينة: " + (FORM_NAMES[f] || f);
const COMMON_P = { dept: "إدارة تعليم الأحساء", school: "مدرسة الأمل المتوسطة", principal: "نور فهد" };
const PREVIEW_EXTRA = {
  quiz: "SECS=[{t:'mcq',ins:'',sc:1,items:[{q:'أقرب كوكب إلى الشمس هو:',o:['عطارد','الزهرة','المريخ'],c:0},{q:'الكوكب الأحمر هو:',o:['الأرض','المريخ','زحل','جميع ما سبق'],c:1}]},{t:'tf',ins:'',sc:1,items:[{q:'القمر يدور حول الأرض.',a:1,fix:''},{q:'الشمس كوكب.',a:0,fix:''}]},{t:'blank',ins:'',sc:1,items:[{q:'تدور الأرض حول ___',as:['الشمس']}]},{t:'match',ins:'',sc:2,items:[{q:'الشمس',m:0},{q:'القمر',m:1},{q:'الأرض',m:2}],bs:['نجم','تابع طبيعي','كوكب نعيش عليه']}];try{drawP();render()}catch(e){}",
  "pdf-tools": "var lk2=document.querySelectorAll('input,select,textarea,button');for(var z2=0;z2<lk2.length;z2++){if(!lk2[z2].closest('.demo-note'))lk2[z2].disabled=true}"
};
const PREVIEW_DATA = {
  quiz: { exam: "الاختبار القصير", enum: "1", term: "الأول", subj: "العلوم", cls: "الثاني المتوسط", sect: "3", tch: "نورة خالد", gv: "f", _checks: [] },
  worksheet: { type: "ws", w_ws: "الشمس\nالقمر\nالنجوم\nالكوكب\nالمجرة\nالمريخ\nالأرض", subj: "العلوم", les: "النظام الشمسي", cls: "الثاني المتوسط", sect: "3", tch: "نورة خالد", gv: "f", who: "s", _checks: [] },
  "pdf-tools": { _checks: [] },
  radio: { pname: "اليوم الوطني", executor: "نورة خالد", cls: "الثاني المتوسط", sect: "3", place: "الساحة الخارجية", pdate: "الأحد 17-3-1448 هـ", goal: "تنمية مهارات الإلقاء والتحدث لدى الطالبات", goals: "تدريب الطالبات على الإلقاء بثقة\nإكساب الطالبات قيمًا وطنية", dept: "إدارة تعليم حائل", school: "مدرسة الشروق المتوسطة" },
  activity: { pname: "يوم مفتوح", atype: "لاصفي", executor: "نورة خالد", place: "الساحة الداخلية", count: "60", pdate: "الأحد 17-3-1448 هـ", pdur: "حصة واحدة", goal: "تعزيز روح المشاركة لدى الطالبات", goals: "أن تشارك الطالبات في فعاليات النشاط\nأن تعبّر الطالبات عن آرائهن بثقة", dept: "إدارة تعليم حائل", school: "مدرسة الشروق المتوسطة" },
  strategy: { pname: "التعلم التعاوني", executor: "نورة خالد", subj: "الرياضيات", lesson: "المعادلات الخطية", cls: "الثاني المتوسط", sect: "3", place: "الفصل", count: "28", pdate: "الأحد 17-3-1448 هـ", pdur: "حصة واحدة", goal: "رفع مستوى التفاعل والمشاركة الصفية", goals: "أن تعمل الطالبات ضمن مجموعات\nأن تحل الطالبات تمارين المعادلات بشكل تعاوني", dept: "إدارة تعليم حائل", school: "مدرسة الشروق المتوسطة" },
  report: { pname: "أدوات الذكاء الاصطناعي", executor: "نورة خالد", place: "المختبر الرقمي", target: "طالبات الصف الثاني المتوسط", count: "28", pdate: "الأحد 17-3-1448 هـ", goal: "تعريف الطالبات بأدوات الذكاء الاصطناعي وكيفية توظيفها في التعلم بصورة آمنة ومسؤولة", goals: "التعريف بأبرز أدوات الذكاء الاصطناعي التعليمية\nالتدريب على صياغة الأوامر والاستفادة من نتائجها\nتعزيز الاستخدام المسؤول والآمن للأدوات", teacher: "نورة خالد", principal: "نور فهد" },
  remedial: { _rows: [{ n: "علياء محمد", s: "جدول الضرب", r: "تحسن عالٍ" }, { n: "الجازي محمد", s: "الكسور العشرية", r: "تحسن متوسط" }, { n: "أسماء فيصل", s: "حل المعادلات البسيطة", r: "تحسن عالٍ" }, { n: "رغداء نايف", s: "القسمة المطولة", r: "لم يظهر أي تحسن ويحتاج إلى استمرار" }], subj: "الرياضيات", teacher: "نورة خالد", cls: "ثاني متوسط", sect: "2/ب", pdate: "الفصل الأول 1448 هـ" },
  enrichment: { _rows: [{ n: "علياء محمد" }, { n: "الجازي محمد" }, { n: "أسماء فيصل" }, { n: "رغداء نايف" }], subj: "الرياضيات", teacher: "نورة خالد", cls: "ثاني متوسط", sect: "2/ب", pdate: "الفصل الأول 1448 هـ" },
  certificate: { teacher: "نورة خالد", names: "لجين العمري", rreason: "التفوق الدراسي والمشاركة الفاعلة", rdate: "1448/02/10 هـ" },
  visit: { _rows: [{ r: "0" }, { r: "0" }, { r: "1" }, { r: "1", n: "تنوّع في الأسئلة وإشراك معظم الطالبات" }, { r: "0" }, { r: "2" }, { r: "1" }, { r: "0" }, { r: "1" }], dept: "إدارة تعليم جدة", school: "مدرسة الشروق الثانوية", visitor: "منى الزهراني", visited: "نورة خالد", subj: "الرياضيات", cls: "ثاني ثانوي", vdate: "1448/3/20 هـ", lesson: "المعادلات التربيعية", pos: "تنوّع في استراتيجيات التدريس وضبط جيد للصف", rec: "تفعيل التعلم التعاوني بصورة أكبر" },
  plc: { dept: "إدارة تعليم حائل", year: "1448 هـ", term: "الأول", num: "الجلسة الأولى", vdate: "الأحد 1448/3/27", topic: "استراتيجيات تدريس الرياضيات", tool: "عصف ذهني", place: "غرفة المعلمات", nextd: "الأحد 1448/4/4", target: "معلمات بتخصصات مختلفة", goals: "تبادل الخبرات في تدريس الرياضيات\nاقتراح أنشطة صفية مبتكرة", res: "عرض تجربتين ناجحتين في تدريس الكسور\nمناقشة التحديات وطرق معالجتها", recs: "تعميم التجربتين على بقية المعلمات\nعقد ورشة تطبيقية الأسبوع القادم", names: "نورة خالد\nهند الشمري\nسارة الدوسري\nأمل الغامدي", coord: "منى الزهراني" },
  parent: { dept: "إدارة تعليم حائل", sname: "سارة أحمد", sgrade: "أول متوسط", ssect: "أ", pname: "أحمد محمد", prel: "الأب", vdate: "الأحد 1448/3/27", way: "اتصال هاتفي", goals: "إطلاع ولي الأمر على المستوى الدراسي والسلوكي وسبل دعمه", sum: "تمت مناقشة مستوى الطالبة في الرياضيات وتأخرها في تسليم الواجبات.", agree: "متابعة الواجبات يوميًا\nمراجعة الدروس في المنزل", resp: "متجاوب ومتعاون", coord: "منى الزهراني" },
  environment: { _rows: [{ r: "0" }, { r: "1" }, { r: "0" }, { r: "1" }, { r: "0" }, { r: "2" }, { r: "0" }, { r: "1" }, { r: "0" }, { r: "0", n: "ملصق جديد في الصف" }, { r: "1" }], dept: "إدارة تعليم حائل", school: "مدرسة الشروق المتوسطة", visitor: "منى الزهراني", place: "الفصل", subj: "الرياضيات", cls: "أول متوسط / 2", vdate: "الأحد 1448/3/27", lesson: "الأول" },
  waiting: { _checks: [1, 2, 4, 5], tname: "نورة خالد", vdate: "الأحد 1448/3/27", period: "الثالثة", cls: "ثاني متوسط / 2", cnt: "26", subj: "الرياضيات", topic: "مراجعة وحدة الكسور", goals: "تثبيت مفاهيم الوحدة\nتنمية مهارات الحوار", notes: "تفاعل الطالبات إيجابي وانضباط جيد" },
  attendance: { dept: "إدارة تعليم الباحة", prog: "حصة إثرائية في الرياضيات", tname: "نورة خالد", vdate: "الأحد 1448/3/27", vtime: "الثالثة", place: "قاعة الاجتماعات", cls: "ثالث أول", names: "علياء محمد\nالجازي محمد\nأسماء فيصل\nرغداء نايف\nلمى سعد\nريماس خالد\nجوري عبدالله\nشهد ناصر\nملاك فهد\nلجين العمري\nهتون صالح\nغدير علي\nسلمى راشد\nدانة سلطان\nتالا ماجد", blank: "0" },
  learning: { cls: "ثاني متوسط", sect: "2/ب", pdate: "الأحد 1448/3/27", subj: "", teacher: "نورة خالد" },
  tracking: { subj: "الرياضيات", cls: "ثاني متوسط", sect: "2/ب", year: "1448 هـ", teacher: "نورة خالد", rows: "20", names: "علياء محمد\nالجازي محمد\nأسماء فيصل\nرغداء نايف\nلمى سعد\nريماس خالد\nجوري عبدالله\nشهد ناصر\nملاك فهد\nلجين العمري\nهتون صالح\nغدير علي" },
  grades: { subj: "الرياضيات", cls: "ثاني متوسط", sect: "2/ب", year: "1448 هـ", teacher: "نورة خالد", rows: "20", names: "علياء محمد\nالجازي محمد\nأسماء فيصل\nرغداء نايف\nلمى سعد\nريماس خالد\nجوري عبدالله\nشهد ناصر\nملاك فهد\nلجين العمري\nهتون صالح\nغدير علي" },
  gradesfinal: { subj: "الرياضيات", cls: "ثاني متوسط", sect: "2/ب", year: "1448 هـ", teacher: "نورة خالد", rows: "20", names: "علياء محمد\nالجازي محمد\nأسماء فيصل\nرغداء نايف\nلمى سعد\nريماس خالد\nجوري عبدالله\nشهد ناصر\nملاك فهد\nلجين العمري\nهتون صالح\nغدير علي" },
  portfolio: { _rows: [{ ax: 5, t: "تخطيط وتنفيذ درس المعادلات الخطية", d: "الأحد 17-3-1448 هـ", desc: "أعددت خطة الدرس وفق أهداف الوحدة ونفّذتها بتسلسل واضح مع أنشطة متدرجة.", imp: "أتقنت 85% من الطالبات المهارة" }, { ax: 3, t: "تطبيق استراتيجية التعلم التعاوني", d: "الثلاثاء 26-3-1448 هـ", desc: "نفّذت الدرس بمجموعات من 4 طالبات لكل واحدة دور محدد.", imp: "ارتفعت المشاركة والتفاعل" }, { ax: 6, t: "استخدام الوسائل الرقمية في الشرح", d: "الأحد 3-4-1448 هـ", desc: "عرض تفاعلي وأوراق عمل رقمية.", imp: "تحسّن سرعة الإنجاز" }, { ax: 4, t: "علاج ضعف مهارة الكسور", d: "الأحد 10-4-1448 هـ", desc: "خطة علاجية لمجموعة من الطالبات مع متابعة أسبوعية.", imp: "تحسّن 70% من المجموعة" }, { ax: 2, t: "لقاء أولياء الأمور", d: "الخميس 14-4-1448 هـ", desc: "لقاء لعرض مستوى الطالبات وسبل الدعم المنزلي.", imp: "تفاعل إيجابي من الأسر" }], subj: "الرياضيات", cls: "ثاني متوسط", year: "1448 هـ", term: "الأول", teacher: "نورة خالد" },
  minutes: { dept: "إدارة تعليم مكة المكرمة", year: "1447 / 1448 هـ", kind: "لجنة التميز", _names: ["نور فهد", "نورة خالد", "هند الشمري", "سارة الدوسري", "منى الزهراني", "هدى القرني", "أمل الغامدي", "لمى العتيبي"], num: "الأول", vdate: "1448/3/27 هـ", vtime: "من 8:00 إلى 9:00", place: "غرفة الاجتماعات", disc: "مراجعة مؤشرات الأداء\nتوزيع المهام على الأعضاء", dec: "اعتماد الخطة المقترحة\nرفع تقرير المتابعة نهاية الشهر" }
};
const PREVIEW_CORE = `
function $(i){return document.getElementById(i)}
function fire(el){el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}))}
for(var k in D){var el=$(k);if(el){el.value=D[k];fire(el)}}
var R=D._rows;if(R){var ar=$("addRow");while(document.querySelectorAll("#rows .row").length<R.length)ar.click();var rw=document.querySelectorAll("#rows .row");for(var ri=0;ri<R.length;ri++){for(var rk in R[ri]){var re=rw[ri].querySelector("[data-k="+rk+"]");if(re){re.value=R[ri][rk];fire(re)}}}}
var cb=document.querySelectorAll(".panel input[type=checkbox]");for(var i=0;i<cb.length;i++){var want=D._checks?D._checks.indexOf(i)>-1:(i%3!==2&&i<14);if(want&&!cb[i].checked)cb[i].click()}
var NAMES=D._names||["نورة خالد","هند الشمري","سارة الدوسري","أمل الغامدي","منى الزهراني","هدى القرني"];
var ni=0;var ins=document.querySelectorAll(".panel input[type=text],.panel input:not([type])");
for(var j=0;j<ins.length;j++){var x=ins[j];if(!x.id&&!x.value&&/الاسم/.test(x.placeholder||"")){x.value=NAMES[ni++%NAMES.length];fire(x)}}
var sl=document.querySelectorAll(".panel select");for(var q=0;q<sl.length;q++){if(!sl[q].id&&!sl[q].dataset.k&&sl[q].options.length>1){sl[q].selectedIndex=1;fire(sl[q])}}
`;

const HEAD_JS = `var pn=document.querySelector(".panel");if(pn){var hd=document.createElement("div");hd.className="pv-head keepfs";hd.innerHTML=HEADTXT;pn.insertBefore(hd,pn.firstChild)}var sg=document.querySelector(".stage");if(sg&&!KEEP){var cp=document.createElement("div");cp.className="pv-cap";cp.textContent="هكذا يخرج تقريرك بعد تعبئته";sg.insertBefore(cp,sg.firstChild)}`;
const HEADCSS = ".pv-head{background:#17445a;color:#fff;border-radius:10px;padding:12px 14px;margin-bottom:12px;font-weight:700;font-size:15px;line-height:1.7;text-align:right}.pv-head span{display:block;font-weight:400;font-size:13px;opacity:.92}.pv-cap{text-align:center;font-weight:700;color:#17445a;margin:0 0 10px;font-size:15px}.keepfs{opacity:1}";
function previewJs(form) {
  const d = Object.assign({}, COMMON_P, PREVIEW_DATA[form] || {});
  const keep = form === "certificate";
  const css = keep
    ? HEADCSS + ".panel>:not(.keepfs){display:none!important}.sheet.mini::after{font-size:110px!important;line-height:300px!important;opacity:.3!important}@media print{body{display:none!important}}"
    : HEADCSS + ".panel{pointer-events:none;user-select:none;opacity:.9}.panel #pdf,.panel #print,.panel #reset{display:none!important}@media(max-width:900px){.stage{order:-1}}@media print{body{display:none!important}}";
  return "var D=" + JSON.stringify(d) + ";" + PREVIEW_CORE + (keep ? "var kf=$('themes');kf=kf&&kf.closest('fieldset');if(kf)kf.className+=' keepfs';" : (PREVIEW_EXTRA[form] || "") + "var lk=document.querySelectorAll('.panel input,.panel select,.panel textarea,.panel button');for(var z=0;z<lk.length;z++){lk[z].disabled=true}") + "var KEEP=" + keep + ",HEADTXT=" + JSON.stringify(keep ? "🔒 أدوات التحكم — اختر الآن شكل الشهادة ولونها<span>وبعد الاشتراك تكتب الأسماء وتحفظ شهادات كثيرة دفعة واحدة بالشكل الذي اخترته.</span>" : "🔒 أدوات التحكم — تفتح لك بعد الاشتراك<span>تعبّئ كل خانة بنفسك، وتغيّر الصيغة بين مؤنث ومذكر، وترفع شعارك وختمك، وتختار ما يناسبك، فيتغير التقرير أمامك مباشرة.</span>") + ";" + HEAD_JS + "var st=document.createElement('style');st.textContent=WM_LIGHT+" + JSON.stringify(css) + ";document.head.appendChild(st);";
}

/* ---------- المعالج الرئيسي ---------- */
const NOSTORE = { "cache-control": "no-store" };
function page(res, extra, form) {
  const h = new Headers(res.headers);
  h.set("cache-control", "no-store");
  h.set("x-content-type-options", "nosniff");
  h.set("referrer-policy", "same-origin");
  const r = new Response(res.body, { status: res.status, headers: h });
  if (extra && (h.get("content-type") || "").includes("text/html"))
    return new HTMLRewriter().on("body", { element(e) { e.append('<script src="/_acct.js" defer></script>' + (FORM_NAMES[form] ? '<script src="/_track.js" defer></script>' : ""), { html: true }); } }).transform(r);
  return r;
}

// نسخة احتياطية أسبوعية تُرسل إلى بريد المالك (بدون كلمات المرور المشفرة)
async function backupJob(env) {
  if (!env.DB || !env.RESEND_API_KEY || !env.ALERT_EMAIL) return { ok: false, detail: "التنبيهات غير مفعّلة" };
  await init(env);
  const q = async sql => (await env.DB.prepare(sql).all()).results;
  const data = {
    created: new Date().toISOString(),
    note: "نسخة احتياطية بدون كلمات المرور المشفرة. عند الاسترجاع يعيد المشتركون تعيين كلمات مرورهم.",
    users: await q("SELECT id,email,name,expires_at,active,max_devices,created_at,note FROM users"),
    requests: await q("SELECT id,kind,user_id,email,name,plan,ref,status,created_at,decided_at FROM requests"),
    events: await q("SELECT id,ts,user_id,email,kind,detail FROM events")
  };
  const bytes = enc.encode(JSON.stringify(data));
  let bin = ""; for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 8192));
  const day = new Date(Date.now() + 3 * 3600 * 1000).toISOString().slice(0, 10);
  try {
    const r = await sendMail(env, "نسخة احتياطية — مُيَسِّر " + day, "مرفق نسخة احتياطية من المشتركين والطلبات وسجل الأحداث (" + data.users.length + " مشترك). احفظها في مكان آمن.", undefined, undefined, [{ filename: "muyassir-backup-" + day + ".json", content: btoa(bin) }]);
    if (r.status >= 300) { await ev(env, null, "mail_error", "فشل إرسال النسخة الاحتياطية (" + r.status + "): " + r.body); return { ok: false, detail: r.body }; }
    return { ok: true, users: data.users.length };
  } catch (e) { return { ok: false, detail: String(e).slice(0, 200) }; }
}
async function dailyJob(env) {
  if (!env.DB) return;
  await init(env);
  const now = Date.now(), site = siteUrl(env, null);
  const rows = (await env.DB.prepare("SELECT id,email,name,expires_at,note FROM users WHERE active=1 AND expires_at>? AND expires_at<=? AND (note IS NOT ? OR expires_at<=?)").bind(now, now + 3 * DAY, TRIAL_NOTE, now + DAY).all()).results;
  for (const u of rows) {
    const done = await env.DB.prepare("SELECT 1 x FROM reminders WHERE user_id=? AND expires_at=?").bind(u.id, u.expires_at).first();
    if (done) continue;
    const tr = u.note === TRIAL_NOTE;
    const r = tr
      ? await mailUser(env, u.email, "تجربتك المجانية تنتهي قريبًا", ["تنتهي تجربتك المجانية في مُيَسِّر بتاريخ " + fmtD(u.expires_at) + ".", "إن أعجبتك النماذج فاشترك لتستمر في استخدامها دون انقطاع."], { url: site + "/subscribe", text: "الاشتراك الآن" })
      : await mailUser(env, u.email, "اشتراكك ينتهي قريبًا", ["ينتهي اشتراكك في مُيَسِّر بتاريخ " + fmtD(u.expires_at) + ".", "لتجديده افتح صفحة الاشتراك وأرسل طلب التجديد بعد التحويل."], { url: site + "/subscribe", text: "تجديد الاشتراك" });
    if (r.ok) {
      await env.DB.prepare("INSERT OR IGNORE INTO reminders(user_id,expires_at) VALUES(?,?)").bind(u.id, u.expires_at).run();
      await ev(env, u, "reminder", "أُرسل تذكير بقرب انتهاء الاشتراك");
    }
  }
  await env.DB.batch([
    env.DB.prepare("DELETE FROM codes WHERE exp<?").bind(now - DAY),
    env.DB.prepare("DELETE FROM resets WHERE exp<?").bind(now - DAY),
    env.DB.prepare("DELETE FROM attempts WHERE ts<?").bind(now - DAY),
    env.DB.prepare("DELETE FROM sessions WHERE last_seen<?").bind(now - SESSION_DAYS * DAY)
  ]);
  if (new Date(now + 3 * 3600 * 1000).getUTCDay() === 5) await backupJob(env);
}

export default {
  async scheduled(event, env, ctx) { ctx.waitUntil(dailyJob(env)); },
  async fetch(req, env, ctx) {
    try {
      if (!env.DB || !env.ADMIN_PASSWORD)
        return new Response("<meta charset=utf-8><body dir=rtl style='font-family:sans-serif;padding:30px'><h2>الموقع قيد الإعداد</h2><p>لم يكتمل ربط قاعدة البيانات أو ضبط كلمة مرور المسؤول (ADMIN_PASSWORD).</p>", { status: 503, headers: { "content-type": "text/html; charset=utf-8" } });
      await init(env);
      const url = new URL(req.url);
      let p = url.pathname.replace(/\/+$/, "") || "/";
      if (p.startsWith("/api/")) return await api(req, env, ctx, url, p);
      if (req.method === "GET" && !cookies(req).sid) {
        const pk = p.startsWith("/demo") ? "demo" : PUB_PAGES[p.replace(/\.html$/, "")];
        if (pk && !/\.[a-z0-9]+$/i.test(p.replace(/\.html$/, ""))) ctx.waitUntil(trackVisit(req, env, pk).catch(() => {}));
        const dmx = p.match(/^\/demo\/([a-z-]+)$/);
        if (dmx && DEMO_FORMS_ALL.includes(dmx[1])) ctx.waitUntil(trackVisit(req, env, "demo/" + dmx[1]).catch(() => {}));
      }
      if (p === "/_demo.js") return new Response(demoJs(DEMO_FORMS_ALL.includes(url.searchParams.get("f") || "") ? url.searchParams.get("f") : ""), { headers: { "content-type": "application/javascript; charset=utf-8", ...NOSTORE } });
      if (p === "/robots.txt") return new Response("User-agent: *\nAllow: /demo\nAllow: /subscribe\nAllow: /faq\nAllow: /terms\nDisallow: /api/\nDisallow: /admin\nDisallow: /login\nDisallow: /_\n\nSitemap: " + url.origin + "/sitemap.xml\n", { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" } });
      if (p === "/sitemap.xml") {
        const lm = riyadhDay(), u = (path, pr) => "<url><loc>" + url.origin + path + "</loc><lastmod>" + lm + "</lastmod><priority>" + pr + "</priority></url>";
        return new Response('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' + u("/demo", "1.0") + DEMO_FORMS_ALL.map(f => u("/demo/" + f, "0.7")).join("") + u("/subscribe", "0.8") + u("/faq", "0.5") + u("/terms", "0.3") + "</urlset>", { headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" } });
      }
      const DEMO_FORMS = ["report", "strategy", "activity", "radio", "analysis", "remedial", "enrichment", "certificate", "visit", "plc", "parent", "environment", "waiting", "attendance", "minutes", "learning", "tracking", "grades", "gradesfinal", "portfolio", "quiz", "worksheet", "picker", "timer", "dates", "pdf-tools"];
      const dm = p === "/demo" ? "index" : (/^\/demo\/[a-z-]+$/.test(p) ? p.slice(6) : null);
      if (dm && (dm === "index" || DEMO_FORMS.includes(dm))) {
        const dr = await env.ASSETS.fetch(new Request(new URL("/" + dm + ".html", url), req));
        const dh = new Headers(dr.headers); dh.set("cache-control", "no-store");
        const fnm = FORM_NAMES[dm] || "أدوات PDF", dsc = "معاينة نموذج «" + fnm + "» من مُيَسِّر التقارير المدرسية: نموذج عربي جاهز للطباعة والحفظ بصيغة PDF وWord.", ttl = fnm + " | مُيَسِّر التقارير المدرسية", cu = url.origin + "/demo/" + dm;
        const seo = dm === "index" ? "" : '<link rel="canonical" href="' + cu + '"><meta name="description" content="' + dsc + '"><meta property="og:type" content="website"><meta property="og:site_name" content="مُيَسِّر التقارير المدرسية"><meta property="og:locale" content="ar_SA"><meta property="og:title" content="' + ttl + '"><meta property="og:description" content="' + dsc + '"><meta property="og:url" content="' + cu + '"><meta property="og:image" content="' + url.origin + '/og.png"><meta name="twitter:card" content="summary_large_image">';
        return new HTMLRewriter()
          .on('meta[name="description"]', { element(e) { if (seo) e.remove(); } })
          .on("head", { element(e) { if (seo) e.append(seo, { html: true }); } })
          .on("body", { element(e) { e.append('<script src="/_demo.js?f=' + (dm === "index" ? "" : dm) + '" defer></script>', { html: true }); } })
          .on("a", { element(e) {
            const h = e.getAttribute("href") || "", n = h.replace(/\.html$/, "");
            if (n === "index") e.setAttribute("href", "/demo");
            else if (DEMO_FORMS.includes(n)) e.setAttribute("href", "/demo/" + n);
          } })
          .transform(new Response(dr.body, { status: dr.status, headers: dh }));
      }
      if (p === "/_track.js") return new Response(TRACK_JS, { headers: { "content-type": "application/javascript; charset=utf-8", ...NOSTORE } });
      if (p === "/_acct.js") return new Response(ACCT_JS, { headers: { "content-type": "application/javascript; charset=utf-8", ...NOSTORE } });

      const isFile = /\.[a-z0-9]+$/i.test(p) && !/\.html$/i.test(p);
      const name = p.replace(/\.html$/i, "");
      const target = isFile ? p : (name === "/" ? "/index" : name) + ".html";
      const open = (isFile && /^\/(vendor\/(docx\.min|word)\.js|og\.png)$/.test(p)) || !isFile && (name === "/login" || name === "/admin" || name === "/terms" || name === "/subscribe" || name === "/forgot" || name === "/reset" || name === "/faq");
      if (open) return page(await env.ASSETS.fetch(new Request(new URL(target, url), req)), false);

      const s = await getSession(req, env, ctx);
      if (!s.ok) {
        if (name === "/" && !cookies(req).sid && req.method === "GET") return Response.redirect(new URL("/demo", url).toString(), 302);
        const to = new URL("/login", url);
        if (s.why !== "login") to.searchParams.set("r", s.why);
        if (!isFile && name !== "/") to.searchParams.set("next", name.replace(/^\//, "") + ".html");
        return Response.redirect(to.toString(), 302);
      }
      const res = await env.ASSETS.fetch(new Request(new URL(target, url), req));
      if (!isFile && req.method === "GET" && FORM_NAMES[name.slice(1)] && s.user) ctx.waitUntil(env.DB.prepare("INSERT OR IGNORE INTO form_open(day,form,user_id) VALUES(?,?,?)").bind(riyadhDay(), name.slice(1), s.user.id).run().catch(() => {}));
      return page(res, !isFile && name !== "/account", isFile ? "" : name.replace(/^\//, ""));
    } catch (e) {
      return new Response("حدث خطأ مؤقت. حاول مرة أخرى.", { status: 500, headers: { "content-type": "text/plain; charset=utf-8" } });
    }
  }
};
