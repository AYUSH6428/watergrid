require("dotenv").config();
const express = require("express");
const session = require("express-session");
const helmet = require("helmet");
const path = require("path");
const crypto = require("crypto");
const { promisify } = require("util");
const store = require("./lib/store");
const { calculate } = require("./lib/models");

const scrypt = promisify(crypto.scrypt);
const app = express();
// Render and similar hosts route public traffic to the service on 0.0.0.0.
app.set("trust proxy", 1);
const PORT = Number(process.env.PORT || 3000);
const production = process.env.NODE_ENV === "production" || !!process.env.RENDER;
const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(48).toString("hex");
if (production && (!process.env.SESSION_SECRET || SESSION_SECRET.length < 32 || SESSION_SECRET.includes("replace-this"))) throw Error("Set a random SESSION_SECRET of at least 32 characters in Render Environment.");
const attempts = new Map();
app.use('/api/auth', (req,res,next)=>{if(req.method!== 'POST') return next(); const now=Date.now(); for(const [k,v] of attempts) if(v.until<now) attempts.delete(k); const key=req.ip; const v=attempts.get(key)||{count:0,until:now+600000}; if(++v.count>30) return res.status(429).json({error:'Too many requests. Try again later.'}); attempts.set(key,v); next();});

app.disable("x-powered-by");
app.use(helmet({ contentSecurityPolicy: false }));
app.use(express.json({ limit: "100kb" }));
app.use(session({
  name: "watergrid.sid",
  secret: SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: "lax", secure: production, maxAge: 8 * 60 * 60 * 1000 }
}));
app.use(express.static(path.join(__dirname, "public")));

async function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const key = await scrypt(password, salt, 64);
  return `${salt}:${key.toString("hex")}`;
}
async function verifyPassword(password, stored) {
  const [salt, key] = String(stored || "").split(":");
  if (!salt || !key) return false;
  const derived = await scrypt(password, salt, 64);
  return crypto.timingSafeEqual(Buffer.from(key, "hex"), derived);
}
function safeUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role, createdAt: user.createdAt };
}
function requireAuth(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Please sign in to continue." });
  next();
}
function requireAdmin(req, res, next) {
  if (!req.session.userId) return res.status(401).json({ error: "Please sign in." });
  store.getUserById(req.session.userId).then(user => {
    if (!user || user.role !== "admin") return res.status(403).json({ error: "Administrator access required." });
    req.user = user;
    next();
  }).catch(next);
}

async function seedAdmin() {
  const email = (process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || "";
  if (!email || !password || password.length < 12) {
    console.log("Admin account not seeded. Set ADMIN_EMAIL and ADMIN_PASSWORD (12+ characters) in .env.");
    return;
  }
  const existing = await store.getUserByEmail(email);
  if (!existing) {
    const passwordHash = await hashPassword(password);
    await store.addUser({ id: crypto.randomUUID(), name: "WATERGRID Administrator", email, passwordHash, role: "admin", createdAt: new Date().toISOString() });
    console.log(`Initial administrator created: ${email}`);
  }
}

app.get("/api/health", (req, res) => res.json({ status: "ok", application: "WATERGRID", mode: "simulation", time: new Date().toISOString() }));

app.post("/api/auth/register", async (req, res, next) => {
  try {
    const name = String(req.body.name || "").trim();
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    if (name.length < 2 || name.length > 60) return res.status(400).json({ error: "Enter a name between 2 and 60 characters." });
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
    if (password.length < 8 || password.length > 128) return res.status(400).json({ error: "Password must contain at least 8 characters." });
    if (await store.getUserByEmail(email)) return res.status(409).json({ error: "An account with this email already exists." });
    const user = { id: crypto.randomUUID(), name, email, passwordHash: await hashPassword(password), role: "student", createdAt: new Date().toISOString() };
    await store.addUser(user);
    await new Promise((resolve,reject)=>req.session.regenerate(e=>e?reject(e):resolve()));
    req.session.userId = user.id;
    res.status(201).json({ user: safeUser(user) });
  } catch (e) { next(e); }
});

app.post("/api/auth/login", async (req, res, next) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const password = String(req.body.password || "");
    const user = await store.getUserByEmail(email);
    if (!user || !(await verifyPassword(password, user.passwordHash))) return res.status(401).json({ error: "Email or password is incorrect." });
    await new Promise((resolve,reject)=>req.session.regenerate(e=>e?reject(e):resolve()));
    req.session.userId = user.id;
    res.json({ user: safeUser(user) });
  } catch (e) { next(e); }
});

app.post("/api/auth/logout", (req, res) => req.session.destroy(() => {
  res.clearCookie("watergrid.sid");
  res.json({ ok: true });
}));

app.get("/api/auth/me", requireAuth, async (req, res) => {
  const user = await store.getUserById(req.session.userId);
  if (!user) return res.status(401).json({ error: "Session expired. Please sign in again." });
  res.json({ user: safeUser(user) });
});

app.get("/api/simulations", requireAuth, async (req, res) => {
  res.json({ simulations: await store.listSimulations(req.session.userId) });
});

app.post("/api/simulations", requireAuth, async (req, res, next) => {
  try {
    const type = String(req.body.type || "");
    const label = String(req.body.label || "").trim().slice(0, 80);
    const inputs = req.body.inputs || {};
    const result = calculate(type, inputs);
    const record = {
      id: crypto.randomUUID(), userId: req.session.userId, type, label: label || result.title,
      inputs: result.inputs, output: result.output, unit: result.unit,
      details: result.details, assumptions: result.assumptions,
      createdAt: new Date().toISOString()
    };
    await store.addSimulation(record);
    res.status(201).json({ simulation: record });
  } catch (e) { res.status(400).json({ error: e.message || "Could not calculate this scenario." }); }
});

app.delete("/api/simulations/:id", requireAuth, async (req, res) => {
  const deleted = await store.deleteSimulation(req.params.id, req.session.userId);
  if (!deleted) return res.status(404).json({ error: "Scenario not found." });
  res.json({ ok: true });
});

app.get("/api/admin/overview", requireAdmin, async (req, res) => {
  const [users, simulations] = await Promise.all([store.listUsers(), store.listAllSimulations()]);
  res.json({
    users: users.length,
    simulations: simulations.length,
    activeStudents: users.filter(u => u.role === "student").length,
    recent: simulations.slice(0, 8).map(s => ({ id: s.id, label: s.label, type: s.type, output: s.output, unit: s.unit, createdAt: s.createdAt, userEmail: users.find(u => u.id === s.userId)?.email || "Unknown" }))
  });
});

app.get("/api/admin/users", requireAdmin, async (req, res) => {
  const users = await store.listUsers();
  res.json({ users: users.map(safeUser) });
});

app.get("/api/admin/simulations", requireAdmin, async (req, res) => {
  res.json({ simulations: await store.listAllSimulations() });
});

app.post('/api/rainwater', requireAuth, (req,res)=>{try{res.json(require('./lib/rainwater').analyse(req.body));}catch(e){res.status(400).json({error:e.message});}});
app.post('/api/planner', requireAuth, (req,res)=>{try{res.json(require('./lib/planner').plan(req.body));}catch(e){res.status(400).json({error:e.message});}});
// Anonymous browser identifier, not an account or a person identifier.
const feedbackLimits=new Map();
function limitFeedback(req,res,next){const now=Date.now();for(const [k,v] of feedbackLimits) if(v.until<now) feedbackLimits.delete(k);const key=req.ip;const v=feedbackLimits.get(key)||{count:0,until:now+600000};if(++v.count>120)return res.status(429).json({error:'Please try later.'});feedbackLimits.set(key,v);next();}
function validVisitor(id){return typeof id==='string' && /^[a-f0-9-]{36}$/i.test(id);}
app.post('/api/visit',limitFeedback,async(req,res,next)=>{try{if(!validVisitor(req.body.id))return res.status(400).json({error:'Invalid browser identifier.'});await store.visit(req.body.id);res.json({ok:true});}catch(e){next(e);}});
app.post('/api/review',limitFeedback,async(req,res,next)=>{try{const {id,rating,comment}=req.body;if(!validVisitor(id)||!Number.isInteger(rating)||rating<1||rating>5||typeof comment!=='string'||comment.length>500)return res.status(400).json({error:'Invalid review.'});if(!await store.review(id,rating,comment.trim()))return res.status(409).json({error:'This browser has already submitted a review.'});res.status(201).json({ok:true});}catch(e){next(e);}});
app.get('/api/admin/analytics',requireAdmin,(req,res)=>res.json(store.analytics()));
app.delete('/api/admin/reviews/:id',requireAdmin,async(req,res,next)=>{try{await store.removeReview(req.params.id);res.json({ok:true});}catch(e){next(e);}});
app.get("*", (req, res) => res.sendFile(path.join(__dirname, "public", "index.html")));

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: "An unexpected server error occurred." });
});

(async () => {
  await store.init();
  await seedAdmin();
  app.listen(PORT, "0.0.0.0", () => console.log(`WATERGRID is running on port ${PORT}`));
})();
