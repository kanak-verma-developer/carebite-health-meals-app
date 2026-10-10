// Restore a backup:  1) stop the server   2) node restore.js backups/carebite-YYYYMMDDHHMM.db[.enc]   3) start the server
require('dotenv').config(); const fs = require('fs'), path = require('path'), { decryptFile } = require('./backup');
const src = process.argv[2]; if (!src || !fs.existsSync(src)) { console.error('Usage: node restore.js <backup file>'); process.exit(1); }
const dest = path.join(process.env.DATA_DIR || __dirname, 'carebite.db');
let data = src.endsWith('.enc') ? decryptFile(src, process.env.BACKUP_PASSPHRASE || '') : fs.readFileSync(src);
if (fs.existsSync(dest)) fs.copyFileSync(dest, dest + '.before-restore-' + Date.now());
['-wal', '-shm'].forEach(x => { try { fs.unlinkSync(dest + x); } catch (e) {} });
fs.writeFileSync(dest, data); console.log('Restored to', dest, '(old file kept as .before-restore-*)');
