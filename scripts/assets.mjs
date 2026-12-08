import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';

const types = {
  'index.html': 'text/html; charset=utf-8',
  'about.html': 'text/html; charset=utf-8',
  'about.css': 'text/css; charset=utf-8',
  'about.js': 'text/javascript; charset=utf-8',
  'why-nefio.html': 'text/html; charset=utf-8',
  'why-nefio.css': 'text/css; charset=utf-8',
  'why-nefio.js': 'text/javascript; charset=utf-8',
  'page-motion.js': 'text/javascript; charset=utf-8',
  'about-nfc.jpg': 'image/jpeg',
  'about-nfc-demo.gif': 'image/gif',
  'about-nfc-still.jpg': 'image/jpeg',
  'calculator.html': 'text/html; charset=utf-8',
  'calculator.css': 'text/css; charset=utf-8',
  'calculator.js': 'text/javascript; charset=utf-8',
  'order-pricing.js': 'text/javascript; charset=utf-8',
  'app.js': 'text/javascript; charset=utf-8',
  'documents.js': 'text/javascript; charset=utf-8',
  'documents.css': 'text/css; charset=utf-8',
  'document-preview.css': 'text/css; charset=utf-8',
  'document-print.js': 'text/javascript; charset=utf-8',
  'icons.svg': 'image/svg+xml',
  'styles.css': 'text/css; charset=utf-8',
  'menu-template.json': 'application/json; charset=utf-8',
  'service-template.json': 'application/json; charset=utf-8',
  'moka.jpg': 'image/jpeg',
  'coffe1/cover.jpg': 'image/jpeg',
  'coffe1/logo.png': 'image/png',
  'barbershop/cover.jpg': 'image/jpeg',
  'barbershop/logo.png': 'image/png',
  'orangery/cover.jpg': 'image/jpeg',
  'orangery/logo.png': 'image/png',
  'krug/cover.jpg': 'image/jpeg',
  'harats/cover.svg': 'image/svg+xml',
  'krug/logo.png': 'image/png',
};

export function readAssets() {
  const assets = Object.fromEntries(Object.entries(types).map(([name, type]) => {
    const file = readFileSync(new URL('../public/' + name, import.meta.url));
    return [name, type.startsWith('image/') ? { type, base64: file.toString('base64') } : { type, text: file.toString('utf8') }];
  }));
  const iconsVersion = createHash('sha256').update(assets['icons.svg'].base64, 'base64').digest('hex').slice(0, 12);
  for (const page of ['app.js', 'about.html', 'calculator.html', 'why-nefio.html']) {
    assets[page].text = assets[page].text.replaceAll('/assets/icons.svg#', `/assets/icons.svg?v=${iconsVersion}#`);
  }
  for (const name of ['about-nfc-demo.gif', 'about-nfc-still.jpg']) {
    const version = createHash('sha256').update(assets[name].base64, 'base64').digest('hex').slice(0, 12);
    const url = '/assets/' + name;
    assets['about.html'].text = assets['about.html'].text.replace(url, url + '?v=' + version);
  }
  const version = (name) => createHash('sha256').update(assets[name].text).digest('hex').slice(0, 12);
  for (const name of ['about.js', 'app.js']) {
    assets[name].text = assets[name].text.replace('./page-motion.js', './page-motion.js?v=' + version('page-motion.js'));
  }
  assets['calculator.js'].text = assets['calculator.js'].text.replace('./order-pricing.js', './order-pricing.js?v=' + version('order-pricing.js'));
  assets['app.js'].text = assets['app.js'].text.replace('./documents.js', './documents.js?v=' + version('documents.js'));
  for (const name of ['app.js', 'styles.css', 'documents.css', 'about.css', 'about.js', 'calculator.css', 'calculator.js', 'why-nefio.css', 'why-nefio.js']) {
    const path = '/assets/' + name;
    const versionedPath = path + '?v=' + version(name);
    for (const page of ['index.html', 'about.html', 'calculator.html', 'why-nefio.html']) {
      assets[page].text = assets[page].text.replace(path, versionedPath);
    }
  }
  return assets;
}
