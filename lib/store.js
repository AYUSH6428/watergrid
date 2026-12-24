const fs = require("fs");
const path = require("path");
const DB_FILE = path.join(__dirname, "..", "data", "db.json");
let db = { users: [], simulations: [] };
let writeQueue = Promise.resolve();

async function init() {
  await fs.promises.mkdir(path.dirname(DB_FILE), { recursive: true });
  try {
    const raw = await fs.promises.readFile(DB_FILE, "utf8");
    const parsed = JSON.parse(raw);
    db = { users: Array.isArray(parsed.users) ? parsed.users : [], simulations: Array.isArray(parsed.simulations) ? parsed.simulations : [] };
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
    await persist();
  }
}
function persist() {
  writeQueue = writeQueue.then(async () => {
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
