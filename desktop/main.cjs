const { app, BrowserWindow, dialog } = require("electron");
const { spawn } = require("child_process");
const path = require("path");
const http = require("http");
let serverProcess;
let win;

function waitForServer(url, attempts = 40) {
  return new Promise((resolve, reject) => {
    let count = 0;
    const check = () => {
      const req = http.get(url, res => { res.resume(); resolve(); });
      req.on("error", () => {
        count++;
        if (count >= attempts) return reject(new Error("WATERGRID server did not start."));
        setTimeout(check, 500);
      });
    };
    check();
  });
}
async function createWindow() {
  const root = path.join(__dirname, "..");
  serverProcess = spawn(process.execPath, [path.join(root, "server.js")], {
    cwd: root, env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" }, stdio: "ignore", windowsHide: true
  });
  try {
    await waitForServer("http://127.0.0.1:3000");
    win = new BrowserWindow({
      width: 1440, height: 940, minWidth: 980, minHeight: 680,
      backgroundColor: "#f4f5f1",
      title: "WATERGRID",
      webPreferences: { contextIsolation: true, nodeIntegration: false }
    });
    win.loadURL("http://127.0.0.1:3000");
  } catch (err) {
    dialog.showErrorBox("WATERGRID could not start", err.message);
    app.quit();
  }
}
app.whenReady().then(createWindow);
app.on("window-all-closed", () => { if (serverProcess) serverProcess.kill(); if (process.platform !== "darwin") app.quit(); });
app.on("before-quit", () => { if (serverProcess) serverProcess.kill(); });
