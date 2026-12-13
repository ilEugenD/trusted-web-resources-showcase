import {
  readZip
}
from './zip.js';
import {
  assetPath, mergeUpdate
}
from './validate.js';
import {
  snapshot, commitRegistry
}
from '../storage/database.js';
const LIMIT=32*1024*1024, TOTAL=64*1024*1024;
async function inspectImage(bytes,name){
  if(bytes.length>5*1024*1024)throw new Error('Слишком большое изображение');
  let mime;
  const ext=name.split('.').pop().toLowerCase();
  if(ext==='svg'){
    const text=new TextDecoder('utf-8',{
      fatal:true
    }).decode(bytes);
    const doc=new DOMParser().parseFromString(text,'image/svg+xml');
    if(doc.querySelector('parsererror')||doc.documentElement.localName!=='svg'||/<!DOCTYPE|<!ENTITY/i.test(text))throw new Error('Некорректный SVG');
    for(const el of doc.querySelectorAll('*')){
      if(['script','foreignObject','iframe','image','use','style','animate','set','animateTransform','animateMotion'].includes(el.localName))throw new Error('Активный SVG запрещён');
      for(const a of el.attributes)if(/^on/i.test(a.name)||/href/i.test(a.name)||/url\s*\(/i.test(a.value))throw new Error('Внешние ссылки SVG запрещены');
    }
    mime='image/svg+xml';
  }
  else {
    const signatures={
      png:bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71,jpg:bytes[0]===255&&bytes[1]===216,jpeg:bytes[0]===255&&bytes[1]===216,gif:new TextDecoder().decode(bytes.slice(0,3))==='GIF',webp:new TextDecoder().decode(bytes.slice(0,4))==='RIFF'&&new TextDecoder().decode(bytes.slice(8,12))==='WEBP'
    };
    if(!signatures[ext])throw new Error('Тип изображения не соответствует расширению');
    mime=ext==='jpg'?'image/jpeg':'image/'+ext;
  }
  const blob=new Blob([bytes],{
    type:mime
  });
  const url=URL.createObjectURL(blob);
  try{
    await new Promise((resolve,reject)=>{
      const img=new Image();
      img.onload=()=>img.naturalWidth*img.naturalHeight>20000000?reject(new Error('Слишком большое разрешение')):resolve();
      img.onerror=()=>reject(new Error('Поврежденное изображение'));
      img.src=url;
    });
  }
  finally{
    URL.revokeObjectURL(url);
  }
  return blob;
}
export async function importRegistry(file,base,bundled){
  if(!file.size||file.size>LIMIT)throw new Error('Размер файла должен быть от 1 байта до 32 МБ');
  const bytes=new Uint8Array(await file.arrayBuffer());
  let manifest,entries=new Map();
  if(/\.zip$/i.test(file.name)){
    entries=await readZip(bytes);
    const data=entries.get('manifest.json');
    if(!data)throw new Error('В ZIP отсутствует manifest.json');
    manifest=JSON.parse(new TextDecoder('utf-8',{
      fatal:true
    }).decode(data));
    entries.delete('manifest.json');
  }
  else if(/\.json$/i.test(file.name)){
    manifest=JSON.parse(new TextDecoder('utf-8',{
      fatal:true
    }).decode(bytes));
  }
  else throw new Error('Выберите ZIP или JSON');
  const saved=await snapshot();
  const current=saved.state?.registry??base;
  const assets=new Map(saved.assets);
  for(const [name,data] of entries)assets.set(name,await inspectImage(data,name));
  const available=new Set([...bundled,...assets.keys()]);
  const next=mergeUpdate(current,manifest,available);
  // No writes take place before all fields and every supplied image have passed validation.
  await commitRegistry(next,assets,current.registry_version,base.registry_version);
  return {
    registry:next,assets,updated_at:new Date().toISOString()
  };
}
