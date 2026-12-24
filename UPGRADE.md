# WATERGRID 2.0 — site feasibility upgrade

Test locally first: npm.cmd install; npm.cmd start. Open http://localhost:3000 and sign in, then select Site feasibility. The sample scenario should show 412.02 W, 1483.272 kWh/year, ₹8000 annual gross savings and 3.125 years simple payback. These are estimates, not measurements.

Render: set SESSION_SECRET to a unique random string of at least 32 characters in Environment (never commit it). Use NODE_ENV=production and your own ADMIN_EMAIL and ADMIN_PASSWORD. Build command: npm install --omit=dev. Start: npm start. Upload contents preserving lib/public/desktop directories. Never upload .env, node_modules or data/db.json. Commit and wait for auto-deploy. Keep the previous commit for rollback.

This upgrade adds a server-side feasibility model, water reserve, annual operating schedule, demand-limited savings, simple payback, emissions, technology screening, sensitivity bars and CSV. Existing three models and accounts are retained. The site report is downloadable but not saved in account history. JSON storage is still ephemeral on free Render; PostgreSQL migration and production security review are pending. Rate limiting is in-memory and session storage remains in-memory. Do not use real student data until reviewed. Desktop packaging and full browser integration have not been tested here.
