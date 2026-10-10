// Copies the CareBite web files (../public) into ./www and writes www/app-config.js with your server address.
// Usage:  set API_URL=https://your-domain.com   (Windows)   or   API_URL=https://your-domain.com node scripts/prepare.js
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', '..', 'public'), dst = path.join(__dirname, '..', 'www');
const api = (process.env.API_URL || process.argv[2] || '').trim().replace(/\/+$/, '');
if (!/^https:\/\/[^\s/]+/.test(api)) { console.error('\nERROR: set API_URL to your HTTPS server address, e.g.  API_URL=https://carebite.example.com\n'); process.exit(1); }
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true, filter: p => !p.includes(path.join('assets', 'meals', 'uploads')) && !p.endsWith('firebase-messaging-sw.js') });
fs.mkdirSync(path.join(dst, 'assets', 'meals', 'uploads'), { recursive: true });
fs.writeFileSync(path.join(dst, 'app-config.js'), "window.CB_API_BASE=" + JSON.stringify(api) + ";\n");
console.log('www ready, API =', api);
