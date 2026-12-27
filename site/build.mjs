// Builds the download site into site/dist. Run after `npm run build` in app/.
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const path = (p) => fileURLToPath(new URL(p, import.meta.url));
const QRCode = createRequire(path('../app/package.json'))('qrcode');
const SITE = process.env.SITE_URL ?? 'https://misterpicklestudios.github.io/cleverhour/';
const VERSION = process.env.APP_VERSION ?? 'dev';
// The version is in the file name, so nobody installs an older download by mistake.
const APK = `https://github.com/misterpicklestudios/cleverhour/releases/download/v${VERSION}/clever-hour-${VERSION}.apk`;
const email = process.env.CONTACT_EMAIL;
const CONTACT = email
  ? `Write to <a href="mailto:${email}">${email}</a>.`
  : 'Use <a href="https://github.com/misterpicklestudios/cleverhour/issues">the project page</a>. That page is public, so do not post personal data there.';
const file = process.env.APK_FILE;
// The same version for the first testers, whose app has another id.
const legacy = process.env.LEGACY_APK_FILE && existsSync(process.env.LEGACY_APK_FILE) ? process.env.LEGACY_APK_FILE : null;
const sha = (f) => (f && existsSync(f) ? createHash('sha256').update(readFileSync(f)).digest('hex') : null);

// The code opens this page and starts the right install at once.
const INSTALL = `${SITE}?install`;
const qr = (await QRCode.toString(INSTALL, { type: 'svg', margin: 0, errorCorrectionLevel: 'M', color: { dark: '#231a12', light: '#ffffff' } }))
  .replace('<svg ', '<svg role="img" aria-label="QR code that installs Clever Hour" ');
const values = {
  QR: qr,
  APK,
  VERSION,
  INSTALL,
  SIZE: file && existsSync(file) ? `${(statSync(file).size / 1e6).toFixed(1)} MB` : 'size unknown',
};
rmSync(path('dist'), { recursive: true, force: true });
mkdirSync(path('dist'));
writeFileSync(path('dist/index.html'), readFileSync(path('index.html'), 'utf8').replace(/{{(\w+)}}/g, (_, k) => values[k]));
writeFileSync(path('dist/version.json'), JSON.stringify({ version: VERSION, apk: APK, sha256: sha(file), legacy: legacy ? { apk: APK.replace(/\.apk$/, '-update.apk'), sha256: sha(legacy) } : null, api: process.env.API_URL || null }));
writeFileSync(path('dist/join.html'), readFileSync(path('join.html'), 'utf8').replaceAll('{{API}}', process.env.API_URL || ''));
writeFileSync(path('dist/privacy.html'), readFileSync(path('privacy.html'), 'utf8').replace('{{CONTACT}}', CONTACT));
cpSync(path('../app/public/icon.svg'), path('dist/icon.svg'));
cpSync(path('../app/node_modules/@fontsource-variable/gabarito/files/gabarito-latin-wght-normal.woff2'), path('dist/gabarito.woff2'));
cpSync(path('../app/dist'), path('dist/play'), { recursive: true });

// Service worker for the web version: stores every file, so it also opens without internet.
const play = path('dist/play');
const files = readdirSync(play, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => statSync(`${play}/${f}`).isFile()).sort();
const hash = createHash('sha256');
for (const f of files) hash.update(f).update(readFileSync(`${play}/${f}`));
writeFileSync(`${play}/sw.js`, readFileSync(path('sw.js'), 'utf8')
  .replace('__CACHE__', `clever-hour-${hash.digest('hex').slice(0, 12)}`)
  .replace('__FILES__', JSON.stringify(['./', ...files])));
