import fs from 'node:fs/promises';
import path from 'node:path';
import {
  spawnSync
}
from 'node:child_process';
import {
  validateRegistry
}
from '../src/registry/validate.js';
async function walk(dir){
  const out=[];
  for(const e of await fs.readdir(dir,{
    withFileTypes:true
  })){
    const p=path.join(dir,e.name);
    if(e.isDirectory())out.push(...await walk(p));
    else out.push(p);
  }
  return out;
}
const assets=(await walk('public/assets')).map(p=>p.replaceAll('\\','/').slice(7));
const registry=JSON.parse(await fs.readFile('public/data/registry.json','utf8'));
validateRegistry(registry,new Set(assets));
const list=JSON.parse(await fs.readFile('public/data/bundled-assets.json','utf8'));
if(JSON.stringify([...assets].sort())!==JSON.stringify([...list].sort()))throw new Error('Обновите bundled-assets.json');
for(const f of [...await walk('src'),...await walk('scripts'),...await walk('tests')].filter(f=>/\.(js|mjs)$/.test(f))){
  const r=spawnSync(process.execPath,['--check',f],{
    stdio:'inherit'
  });
  if(r.status!==0)process.exit(1);
}
for(const f of await walk('public/content')){
  const text=await fs.readFile(f,'utf8');
  for(const m of text.matchAll(/src="([^"]+)"/g)){
    await fs.access(path.join('public',m[1]));
  }
}
console.log('Реестр, локальные файлы и синтаксис JS: OK. Ресурсов: '+registry.resources.length);
