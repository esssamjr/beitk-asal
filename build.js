/* بيتك أسهل — build step
   بيقرا products.csv ويدمجه جوه الصفحة، ويكتب الموقع الجاهز في dist/
   عشان ملف المنتجات نفسه ميبقاش متاح على لينك /products.csv
   التشغيل: node build.js
*/
'use strict';

const fs = require('fs');
const path = require('path');

const root = __dirname;
const out = path.join(root, 'dist');

const csv = fs.readFileSync(path.join(root, 'products.csv'), 'utf8');
let html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
let robots = '';
try { robots = fs.readFileSync(path.join(root, 'robots.txt'), 'utf8'); } catch (e) {}

/* شيل أي سكربت قفل قديم */
html = html.replace(/[ \t]*<script src="gate\.js"><\/script>\s*\n?/g, '');

/* حط المنتجات جوه الصفحة قبل app.js */
const payload = JSON.stringify(csv).replace(/<\//g, '<\\/');
const inline = '<script>window.__PRODUCTS_CSV=' + payload + ';</script>\n';

if (html.indexOf('window.__PRODUCTS_CSV') === -1) {
  if (html.indexOf('<script src="app.js') !== -1) {
    html = html.replace(/([ \t]*)<script src="app\.js/, function (m, indent) {
      return indent + inline + indent + '<script src="app.js';
    });
  } else {
    html = html.replace('</body>', inline + '</body>');
  }
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, 'index.html'), html);
fs.writeFileSync(path.join(out, 'app.js'), app);
fs.writeFileSync(path.join(out, 'style.css'), css);
if (robots) fs.writeFileSync(path.join(out, 'robots.txt'), robots);

/* انسخ مجلد الفيديوهات جوه dist عشان المنتجات تتخدم من نفس الموقع */
const videosDir = path.join(root, 'videos');
if (fs.existsSync(videosDir)) {
  fs.cpSync(videosDir, path.join(out, 'videos'), { recursive: true });
}

/* انسخ الصور المحلية كمان */
if (fs.existsSync(path.join(root, 'images'))) fs.cpSync(path.join(root, 'images'), path.join(out, 'images'), { recursive: true });

/* صفحات منتج قصيرة /p/<slug>/ عشان لينك المنتج يبقى قصير ومقروء */
function parseRows(text) {
  const rows = []; let row = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); cell = ''; rows.push(row); row = []; }
    else if (c === '\r') { /* skip */ }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function slugFromRow(r) {
  const src = String(r[8] || r[2] || '').trim();
  return src.split('/').pop().replace(/\.[a-z0-9]+$/i, '').replace(/-\d+$/, '')
    .toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
}

const withBase = html.replace('<head>', '<head>\n<base href="/">');
const seenSlugs = new Set();
let pageCount = 0;
const rows = parseRows(csv);
for (let i = 1; i < rows.length; i++) {
  const r = rows[i] || [];
  const name = String(r[0] || '').trim();
  if (!name) continue;
  const slug = slugFromRow(r);
  if (!slug || seenSlugs.has(slug)) continue;
  seenSlugs.add(slug);
  const safe = name.replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; });
  let page = withBase
    .replace(/<title>[^<]*<\/title>/, '<title>' + safe + ' — بيتك أسهل</title>')
    .replace(/(<meta property="og:title" content=")[^"]*(")/, '$1' + safe + ' — بيتك أسهل$2');
  const dir = path.join(out, 'p', slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), page);
  pageCount++;
}
console.log('built ' + pageCount + ' product pages under /p/<slug>/');

console.log('copied videos/ into dist');
console.log('built dist/ — index.html ' + html.length + ' bytes, inline csv ' + csv.length + ' chars, products.csv NOT copied');
