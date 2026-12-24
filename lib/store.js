const fs = require("fs");
const path = require("path");
const DB_FILE = path.join(__dirname, "..", "data", "db.json");
let db = { users: [], simulations: [], visits: [], reviews: [] };
let pool;
function restore(parsed) { for (const key of Object.keys(db)) db[key] = Array.isArray(parsed[key]) ? parsed[key] : []; }
let writeQueue = Promise.resolve();

async function init() {
  if (process.env.DATABASE_URL) {
    pool = new (require('pg').Pool)({connectionString:process.env.DATABASE_URL});
    await pool.query('CREATE TABLE IF NOT EXISTS watergrid_state (id integer PRIMARY KEY, payload jsonb NOT NULL)');
    const result = await pool.query('SELECT payload FROM watergrid_state WHERE id=1');
    if(result.rows.length) restore(result.rows[0].payload); else await persist();
    return;
  }
  await fs.promises.mkdir(path.dirname(DB_FILE), { recursive: true });
  try {
    const raw = await fs.promises.readFile(DB_FILE, "utf8");
    const parsed = JSON.parse(raw);
    restore(parsed);
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    await persist();
  }
}
function persist() {
  writeQueue = writeQueue.catch(()=>{}).then(async () => {
    if(pool) { await pool.query("INSERT INTO watergrid_state(id,payload) VALUES(1,$1::jsonb) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload",[JSON.stringify(db)]); return; }
    const temp = DB_FILE + ".tmp";
    await fs.promises.writeFile(temp, JSON.stringify(db, null, 2), "utf8");
    await fs.promises.rename(temp, DB_FILE);
  });
  return writeQueue;
}
async function getUserByEmail(email) { return db.users.find(u => u.email === email) || null; }
async function getUserById(id) { return db.users.find(u => u.id === id) || null; }
async function addUser(user) { db.users.push(user); await persist(); return user; }
async function listUsers() { return [...db.users].sort((a,b) => b.createdAt.localeCompare(a.createdAt)); }
async function addSimulation(item) { db.simulations.unshift(item); await persist(); return item; }
async function listSimulations(userId) { return db.simulations.filter(s => s.userId === userId); }
async function listAllSimulations() { return [...db.simulations].sort((a,b) => b.createdAt.localeCompare(a.createdAt)); }
async function deleteSimulation(id, userId) {
  const before = db.simulations.length;
  db.simulations = db.simulations.filter(s => !(s.id === id && s.userId === userId));
  if (db.simulations.length !== before) { await persist(); return true; }
  return false;
}
module.exports = { init, getUserByEmail, getUserById, addUser, listUsers, addSimulation, listSimulations, listAllSimulations, deleteSimulation };

async function visit(id) { const day=new Date().toISOString().slice(0,10); let row=db.visits.find(v=>v.id===id && v.day===day); if(row) row.count++; else db.visits.push({id,day,count:1}); await persist(); }
async function review(id,rating,comment) { if(db.reviews.some(r=>r.visitor===id)) return false; db.reviews.push({id:require('crypto').randomUUID(),visitor:id,rating,comment,createdAt:new Date().toISOString()}); await persist(); return true; }
function analytics() { const days=Array.from({length:14},(_,i)=>new Date(Date.now()-(13-i)*86400000).toISOString().slice(0,10)); return {visits:db.visits.reduce((n,v)=>n+v.count,0),unique:new Set(db.visits.map(v=>v.id)).size,reviewCount:db.reviews.length,average:db.reviews.length?db.reviews.reduce((n,r)=>n+r.rating,0)/db.reviews.length:null,daily:days.map(day=>({day,count:db.visits.filter(v=>v.day===day).reduce((n,v)=>n+v.count,0)})),modules:['hydro','piezo','blue'].map(type=>({type,count:db.simulations.filter(s=>s.type===type).length})),reviews:db.reviews.map(({visitor,...r})=>r).reverse(),storage:pool?'PostgreSQL':'Local file'}; }
async function removeReview(id) { db.reviews=db.reviews.filter(r=>r.id!==id); await persist(); }
Object.assign(module.exports,{visit,review,analytics,removeReview});
