import fs from 'node:fs/promises';
import path from 'node:path';
async function walk(dir) {
  const files = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) files.push(...await walk(file));
    else files.push(file.replaceAll('\\', '/').slice('public/'.length));
  }
  return files;
}
await fs.writeFile('public/data/bundled-assets.json', JSON.stringify(await walk('public/assets'), null, 2));
console.log('Список локальных assets обновлён.');
