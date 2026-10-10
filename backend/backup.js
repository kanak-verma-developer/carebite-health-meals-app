// Safe, consistent backups of the CareBite database (+ uploaded meal photos list). Used by server.js every few hours and by `npm run backup`.
// Set BACKUP_PASSPHRASE to encrypt backups (AES-256-GCM). Restore with: node restore.js <backup-file>
const fs = require('fs'), path = require('path'), crypto = require('crypto');
function encryptFile(file, pass) {
  const salt = crypto.randomBytes(16), iv = crypto.randomBytes(12), key = crypto.scryptSync(pass, salt, 32);
  const c = crypto.createCipheriv('aes-256-gcm', key, iv), data = Buffer.concat([c.update(fs.readFileSync(file)), c.final()]);
  fs.writeFileSync(file + '.enc', Buffer.concat([Buffer.from('CBK1'), salt, iv, c.getAuthTag(), data])); fs.unlinkSync(file); return file + '.enc';
}
function decryptFile(file, pass) {
  const b = fs.readFileSync(file); if (b.slice(0, 4).toString() !== 'CBK1') throw new Error('Not a CareBite backup');
  const key = crypto.scryptSync(pass, b.slice(4, 20), 32), d = crypto.createDecipheriv('aes-256-gcm', key, b.slice(20, 32)); d.setAuthTag(b.slice(32, 48));
  return Buffer.concat([d.update(b.slice(48)), d.final()]);
}
async function runBackup(db, dir, keep) {
  fs.mkdirSync(dir, { recursive: true });
  const d = new Date(), stamp = d.toISOString().replace(/[-:T]/g, '').slice(0, 12), out = path.join(dir, 'carebite-' + stamp + '.db');
  await db.backup(out); let final = out;
  if (process.env.BACKUP_PASSPHRASE) final = encryptFile(out, process.env.BACKUP_PASSPHRASE);
  const files = fs.readdirSync(dir).filter(f => /^carebite-\d+\.db(\.enc)?$/.test(f)).sort();
  files.slice(0, Math.max(0, files.length - (keep || 20))).forEach(f => { try { fs.unlinkSync(path.join(dir, f)); } catch (e) {} });
  return final;
}
module.exports = { runBackup, decryptFile };
