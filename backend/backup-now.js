require('dotenv').config(); const path = require('path'), Database = require('better-sqlite3'), { runBackup } = require('./backup');
const dd = process.env.DATA_DIR || __dirname, db = new Database(path.join(dd, 'carebite.db'), { readonly: true });
runBackup(db, process.env.BACKUP_DIR || path.join(dd, 'backups'), +process.env.BACKUP_KEEP || 20).then(f => { console.log('Backup written:', f); process.exit(0); }).catch(e => { console.error(e); process.exit(1); });
