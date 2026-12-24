const $ = (s, root=document) => root.querySelector(s);
const $$ = (s, root=document) => [...root.querySelectorAll(s)];
let currentUser = null;
let activeType = "hydro";
let latestResult = null;

async function api(url, options={}) {
  const response = await fetch(url, {
    ...options,
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    credentials: "same-origin"
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function message(text, isError=false) {
  const el = $("#notice");
  el.textContent = text;
  el.classList.remove("hidden");
  el.style.background = isError ? "#fff0ed" : "#edf5ed";
  el.style.color = isError ? "#9a453b" : "#426c53";
  setTimeout(() => el.classList.add("hidden"), 5000);
}
function authMessage(text) { $("#authMessage").textContent = text; }
function setAuthTab(which) {
  $$(".tab").forEach(b => b.classList.toggle("active", b.dataset.auth === which));
  $("#loginForm").classList.toggle("hidden", which !== "login");
  $("#registerForm").classList.toggle("hidden", which !== "register");
  authMessage("");
}
$$(".tab").forEach(b => b.addEventListener("click", () => setAuthTab(b.dataset.auth)));
$("#loginForm").addEventListener("submit", async e => {
  e.preventDefault(); authMessage("");
  const form = Object.fromEntries(new FormData(e.currentTarget));
  try { const data = await api("/api/auth/login", { method:"POST", body:JSON.stringify(form) }); await enterApp(data.user); }
  catch(err) { authMessage(err.message); }
});
$("#registerForm").addEventListener("submit", async e => {
  e.preventDefault(); authMessage("");
  const form = Object.fromEntries(new FormData(e.currentTarget));
  try { const data = await api("/api/auth/register", { method:"POST", body:JSON.stringify(form) }); await enterApp(data.user); }
  catch(err) { authMessage(err.message); }
});
async function enterApp(user) {
  currentUser = user;
  $("#authView").classList.add("hidden"); $("#appView").classList.remove("hidden");
  $("#profileName").textContent = user.name; $("#profileRole").textContent = user.role === "admin" ? "Administrator" : "Student";
  $("#avatar").textContent = user.name.split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();
  $$(".admin-only").forEach(el => el.classList.toggle("hidden", user.role !== "admin"));
  $("#todayDate").textContent = new Date().toLocaleDateString(undefined,{day:"2-digit",month:"short",year:"numeric"});
  $("#year").textContent = new Date().getFullYear();
  await loadHistory();
  navigate("overview");
}
$("#logoutBtn").addEventListener("click", async () => { try { await api("/api/auth/logout",{method:"POST"}); } finally { currentUser=null; $("#appView").classList.add("hidden"); $("#authView").classList.remove("hidden"); setAuthTab("login"); } });
function navigate(page) {
  if (page === "admin" && currentUser?.role !== "admin") return message("Administrator access is required.", true);
  $$(".page").forEach(p => p.classList.toggle("active", p.id === `page-${page}`));
  $$(".nav-item").forEach(b => b.classList.toggle("active", b.dataset.page === page));
  const titles = {overview:"Overview",planner:"Site feasibility",rainwater:"Rainwater management",simulator:"Simulation lab",history:"Saved scenarios",method:"Method & science",admin:"Administration"};
  $("#pageTitle").textContent = titles[page] || "Overview";
  if (page === "history") loadHistory();
  if (page === "admin") loadAdmin();
}
$$(".nav-item").forEach(b => b.addEventListener("click", () => navigate(b.dataset.page)));
$$("[data-go]").forEach(b => b.addEventListener("click", () => navigate(b.dataset.go)));
function chooseModule(type) {
  activeType = type;
  $$(".module-tab").forEach(b => b.classList.toggle("active", b.dataset.type === type));
  $$(".module-fields").forEach(el => el.classList.toggle("hidden", el.id !== `fields-${type}`));
  $("#resultContent").classList.add("hidden"); $("#emptyResult").classList.remove("hidden");
  $("#result-state") && ($("#result-state").textContent = "READY TO RUN");
}
$$(".module-tab").forEach(b => b.addEventListener("click", () => chooseModule(b.dataset.type)));
$$("[data-module]").forEach(b => b.addEventListener("click", () => { navigate("simulator"); chooseModule(b.dataset.module); }));
function getInputs(type) {
  const names = {hydro:["flowLps","headM","efficiencyPct"],piezo:["forceN","frequencyHz","discs"],blue:["highGpl","lowGpl","tempC"]}[type];
  const out = {};
  names.forEach(name => out[name] = Number($(`[name="${name}"]`).value));
  return out;
}
$("#simulationForm").addEventListener("submit", async e => {
  e.preventDefault();
  const submit = e.submitter; submit.disabled = true; submit.textContent = "Calculating…";
  try {
    const label = $(`[name="label"]`).value.trim();
    const data = await api("/api/simulations", {method:"POST",body:JSON.stringify({type:activeType,label,inputs:getInputs(activeType)})});
    latestResult = data.simulation;
    renderResult(latestResult);
    await loadHistory();
    message("Scenario calculated and saved to your account.");
  } catch(err) { message(err.message, true); }
  finally { submit.disabled = false; submit.innerHTML = 'Calculate & save scenario <span>↗</span>'; }
});
function renderResult(item) {
  $("#emptyResult").classList.add("hidden"); $("#resultContent").classList.remove("hidden");
  $("#resultName").textContent = item.label || item.details?.title || item.type;
  $("#resultValue").textContent = Number(item.output).toLocaleString(undefined,{maximumFractionDigits:4});
  $("#resultUnit").textContent = item.unit;
  $("#resultDetails").innerHTML = (item.details || []).map(d => `<div class="detail-row"><span>${escapeHtml(d.label)}</span><b>${escapeHtml(d.value)}</b></div>`).join("");
  $("#resultAssumptions").innerHTML = (item.assumptions || []).map(a => `<li>${escapeHtml(a)}</li>`).join("");
  $("#result-state") && ($("#result-state").textContent = "SAVED TO DATABASE");
  $("#downloadResult").onclick = () => downloadCSV([item], `watergrid-${item.type}-result.csv`);
}
function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c]));
}
function formatDate(value) { return new Date(value).toLocaleString(undefined,{dateStyle:"medium",timeStyle:"short"}); }
async function loadHistory() {
  try {
    const data = await api("/api/simulations");
    $("#metricScenarios").textContent = data.simulations.length;
    const rows = $("#historyRows");
    if (!data.simulations.length) { rows.innerHTML = '<tr><td colspan="5" class="empty-cell">No saved scenarios yet. Run your first simulation in the lab.</td></tr>'; return; }
    rows.innerHTML = data.simulations.map(s => `<tr><td><b>${escapeHtml(s.label)}</b></td><td>${escapeHtml(titleType(s.type))}</td><td>${Number(s.output).toLocaleString()} ${escapeHtml(s.unit)}</td><td>${formatDate(s.createdAt)}</td><td><button class="small-action" data-export="${s.id}">CSV</button> <button class="small-action delete" data-delete="${s.id}">Delete</button></td></tr>`).join("");
    rows.querySelectorAll("[data-delete]").forEach(b => b.addEventListener("click", async () => {
      if (!confirm("Delete this saved scenario?")) return;
      try { await api(`/api/simulations/${b.dataset.delete}`,{method:"DELETE"}); await loadHistory(); message("Scenario deleted."); } catch(e) { message(e.message,true); }
    }));
    rows.querySelectorAll("[data-export]").forEach(b => b.addEventListener("click", () => {
      const item = data.simulations.find(s=>s.id===b.dataset.export); downloadCSV([item],`watergrid-${item.type}.csv`);
    }));
  } catch(err) { message(err.message,true); }
}
function titleType(type) { return ({hydro:"Micro-hydro",piezo:"Piezoelectric",blue:"Blue energy"})[type] || type; }
function downloadCSV(items, filename) {
  const rows = [["Scenario","Module","Output","Unit","Created","Inputs","Assumptions"]];
  items.forEach(s => rows.push([s.label,titleType(s.type),s.output,s.unit,s.createdAt,JSON.stringify(s.inputs),JSON.stringify(s.assumptions)]));
  const csv = rows.map(row => row.map(v => `"${String(v ?? "").replace(/"/g,'""')}"`).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8"}));
  const a = document.createElement("a"); a.href=url; a.download=filename; a.click(); URL.revokeObjectURL(url);
}
$("#refreshHistory").addEventListener("click", loadHistory);
$("#refreshAdmin").addEventListener("click", loadAdmin);
async function loadAdmin() {
  if(typeof loadAnalytics === "function") loadAnalytics();
  try {
    const [overview, users] = await Promise.all([api("/api/admin/overview"),api("/api/admin/users")]);
    $("#adminUsers").textContent = overview.users; $("#adminStudents").textContent = overview.activeStudents; $("#adminScenarios").textContent = overview.simulations;
    $("#adminRows").innerHTML = overview.recent.length ? overview.recent.map(s=>`<tr><td><b>${escapeHtml(s.label)}</b></td><td>${escapeHtml(titleType(s.type))}</td><td>${Number(s.output).toLocaleString()} ${escapeHtml(s.unit)}</td><td>${escapeHtml(s.userEmail)}</td><td>${formatDate(s.createdAt)}</td></tr>`).join("") : '<tr><td colspan="5" class="empty-cell">No activity recorded.</td></tr>';
  } catch(err) { message(err.message,true); }
}
(async function boot() {
  try { const data = await api("/api/auth/me"); await enterApp(data.user); }
  catch { $("#authView").classList.remove("hidden"); $("#appView").classList.add("hidden"); }
})();

let siteReport=null;
$('#plannerForm').addEventListener('submit',async e=>{e.preventDefault();const f=e.currentTarget;const input=Object.fromEntries(new FormData(f));input.vibration=f.elements.vibration.checked;input.salinity=f.elements.salinity.checked;siteReport=null;$('#plannerExport').classList.add('hidden');const out=$('#plannerOutput');out.textContent='Calculating…';try{const r=await api('/api/planner',{method:'POST',body:JSON.stringify(input)});siteReport={input,result:r};out.replaceChildren();const fmt=v=>v===null?'Not applicable':Number(v).toLocaleString(undefined,{maximumFractionDigits:2});const grid=document.createElement('div');grid.className='metric-grid';for(const [label,value,unit] of [['Usable flow',r.usable,'L/s'],['Estimated power',r.power,'W'],['Daily operating energy',r.daily,'kWh'],['Monthly average',r.monthly,'kWh'],['Annual generation',r.annual,'kWh'],['Annual savings',r.savings,'₹'],['Simple payback',r.payback,'years'],['Avoided emissions',r.avoided,'kg CO₂/year'],['Demand coverage',r.coverage,'%']]){const a=document.createElement('article');a.className='metric';const l=document.createElement('span');l.textContent=label;const b=document.createElement('b');b.textContent=fmt(value);const u=document.createElement('small');u.textContent=unit;a.append(l,b,u);grid.append(a);}out.append(grid);const notes=document.createElement('div');notes.className='callout';for(const t of [r.recommendation,...r.alternatives,...r.assumptions]){const p=document.createElement('p');p.textContent=t;notes.append(p);}out.append(notes);const chart=document.createElement('div');chart.className='callout';const h=document.createElement('h3');h.textContent='Flow sensitivity — annual kWh';chart.append(h);const max=Math.max(1,...r.sensitivity.map(s=>s.annual));for(const s of r.sensitivity){const p=document.createElement('p');p.textContent=fmt(s.flow)+' L/s · '+fmt(s.annual)+' kWh';const bar=document.createElement('div');bar.className='sensitivity-bar';bar.style.width=(s.annual/max*100)+'%';chart.append(p,bar);}out.append(chart);$('#plannerExport').classList.remove('hidden');}catch(err){out.textContent=err.message;}});
$('#plannerExport').addEventListener('click',()=>{if(!siteReport)return;const rows=[['Field','Value'],...Object.entries(siteReport.input),...Object.entries(siteReport.result).map(([k,v])=>[k,typeof v==='object'?JSON.stringify(v):v])];const csv=rows.map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='watergrid-site-analysis.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
