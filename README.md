# WATERGRID — Complete Water & Energy Analysis Software

WATERGRID is a local-first software project for exploring three water-related energy pathways:
1. Piezoelectric energy harvesting (illustrative model)
2. Micro-hydropower (hydraulic power estimate)
3. Blue energy / salinity gradient (ideal membrane potential estimate)

It includes a browser interface, Express backend, persistent JSON database, user accounts, saved scenarios, CSV exports and an administrator overview. An optional Electron desktop shell opens the same application in a Windows desktop window.

## Important scientific boundary

This is a **software simulation and educational analysis tool**. It does not connect to sensors, measure a real water source, purify water, control pumps or generate electricity.

- Micro-hydro uses `P = ηρgQH`, converting flow from L/s to m³/s.
- Piezoelectric voltage uses an explicitly illustrative coefficient. It is not calibrated to a real piezoelectric component.
- Blue-energy voltage is a simplified ideal Nernst-style membrane potential, not the total voltage or power of a complete RED stack.
- Voltage, power and membrane potential are different quantities and must not be compared as if they were the same unit.

## Requirements

- Node.js 22 LTS recommended
- npm (included with Node.js)
- Windows 10/11 for the included desktop shell

## Setup in VS Code (Windows)

1. Extract the ZIP file.
2. In VS Code, choose **File → Open Folder** and select the folder named `WATERGRID_Complete`.
3. Open **Terminal → New Terminal**.
4. Confirm the terminal is in the folder containing `package.json`. Run `dir` and check that `package.json`, `server.js`, `public`, `lib` and `desktop` are listed.
5. Create your environment file:

   ```powershell
   Copy-Item .env.example .env
   ```

6. Open `.env`. Change `SESSION_SECRET` to a long random value. Change `ADMIN_PASSWORD` to a strong password of at least 12 characters. Keep `.env` private and do not share it.
7. Install dependencies:

   ```powershell
   npm.cmd install
   ```

8. Start the browser version:

   ```powershell
   npm.cmd start
   ```

9. Open `http://localhost:3000` in Chrome or Edge. Keep the terminal open while using the app.

### Initial administrator

On first startup, the server creates the administrator account from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, provided the password is at least 12 characters. Sign in with those values. Create student accounts from the sign-in page.

### Desktop version

After `npm.cmd install` has completed, run:

```powershell
npm.cmd run desktop
```

The desktop shell starts the local server and opens a native application window. Close the desktop window to stop the local server.

Optional Windows portable package:

```powershell
npm.cmd run desktop:pack
```

The packaged application is generated under `dist`. Packaging may require additional downloads and can take several minutes.

## Main features

- Student registration and sign-in
- Password hashing using Node.js `scrypt`
- Server-side validation and calculations
- Saved scenario history in `data/db.json`
- Per-user scenario access and deletion
- CSV export of results
- Methodology and assumptions pages
- Administrator overview and recent activity
- Browser and Electron desktop entry points

## Data and privacy

The database file is created automatically at `data/db.json`. It contains account records (password hashes, not plain-text passwords) and simulation history. Keep this file backed up if you need to preserve local project data. The app binds to `127.0.0.1` and is intended for local demonstration, not public internet deployment. The Express session store is in memory, so users sign in again after the server restarts.

## Troubleshooting

- `npm is not recognized` or PowerShell blocks `npm.ps1`: use `npm.cmd` in the VS Code terminal.
- `ENOENT package.json`: you are in the wrong folder. Use `cd WATERGRID_Complete` if you opened the parent folder.
- `Cannot find module`: run `npm.cmd install` in the folder containing `package.json`.
- Port 3000 is busy: change `PORT=3001` in `.env`, then open `http://localhost:3001`. The included Electron launcher defaults to port 3000; update `desktop/main.cjs` if changing the desktop port.
- Admin page unavailable: sign in with the admin credentials configured in `.env`.

## Project structure

```text
WATERGRID_Complete/
  server.js
  package.json
  .env.example
  README.md
  lib/
    models.js
    store.js
  public/
    index.html
    styles.css
    app.js
  desktop/
    main.cjs
  data/
    (db.json is created on first run)
```


## Public hosting preview (Render)

This project is configured to bind to `0.0.0.0` and use the host-provided `PORT`.

1. Push the project folder to a GitHub repository. Do not upload `.env`, `node_modules`, or `data/db.json`. The included `.gitignore` excludes these.
2. In Render, create **New → Web Service** and connect the repository.
3. Set **Build Command** to `npm install` and **Start Command** to `npm start`.
4. Add environment variables `NODE_ENV=production`, `SESSION_SECRET` (a long random secret), `ADMIN_EMAIL` (an email you control), and `ADMIN_PASSWORD` (at least 12 characters). Do not share these values or commit them to GitHub.
5. Deploy and open the `onrender.com` URL Render gives you.

**Important demo limitation:** the current app stores users and simulation records in `data/db.json` and uses Express's in-memory session store. Render's default filesystem is ephemeral, and its free web services do not include persistent disks. This hosting setup is suitable for a temporary college preview only: accounts and saved scenarios may be lost after a restart/redeploy, and users may need to sign in again. Do not collect real or sensitive personal information. For reliable long-term multi-user hosting, migrate the JSON file store to a managed database (for example, PostgreSQL) and use a persistent session store before treating this as a production service.
