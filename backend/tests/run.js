// Starts a throw-away server (temp database, demo accounts) and runs the end-to-end tests against it.
const { spawn } = require('child_process'); const fs = require('fs'); const os = require('os'); const path = require('path');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'carebite-test-')); const port = 3900 + Math.floor(Math.random() * 90);
const env = Object.assign({}, process.env, { PORT: port, DATA_DIR: dir, UPLOAD_DIR: path.join(dir, 'uploads'), BACKUP_DIR: path.join(dir, 'backups'), NODE_ENV: 'development', SEED_DEMO: '1', JWT_SECRET: 'test-secret-test-secret-test-secret-123', ADMIN_PASSWORD: 'CareBite@Admin2026', ADMIN_PHONE: '9876500003', AI_API_KEY: '' });
const srv = spawn(process.execPath, ['server.js'], { cwd: path.join(__dirname, '..'), env, stdio: 'ignore' });
setTimeout(() => { const t = spawn(process.execPath, [path.join(__dirname, 'e2e.js'), 'http://localhost:' + port], { stdio: 'inherit', env });
  t.on('exit', code => { srv.kill(); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) {} process.exit(code); }); }, 3500);
