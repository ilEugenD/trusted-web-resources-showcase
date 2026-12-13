import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from '../src/vendor/jszip.js';
import {
  readZip
}
from '../src/registry/zip.js';
async function zip(entries){
  const z=new JSZip();
  for(const [k,v] of Object.entries(entries))z.file(k,v);
  return z.generateAsync({
    type:'uint8array',compression:'DEFLATE'
  });
}
test('ZIP: manifest и локальные assets распаковываются с проверкой CRC',async()=>{
  const files=await readZip(await zip({
    'manifest.json':'{"schema_version":1}','assets/resources/new.svg':'<svg/>'
  }));
  assert.equal(new TextDecoder().decode(files.get('manifest.json')),'{"schema_version":1}');
});
test('ZIP: отсутствующий manifest отклоняется',async()=>assert.rejects(()=>zip({
  'assets/resources/a.png':'x'
}).then(readZip)));
test('ZIP: выход из папки отклоняется',async()=>assert.rejects(()=>zip({
  'manifest.json':'{}','../x.png':'x'
}).then(readZip)));
test('ZIP: повреждённый архив отклоняется',async()=>assert.rejects(()=>readZip(new Uint8Array([1,2,3]))));
test('ZIP: неверный CRC отклоняется',async()=>{
  const bytes=await zip({
    'manifest.json':'{}'
  });
  const v=new DataView(bytes.buffer);
  for(let i=0;
  i<bytes.length-46;
  i++)if(v.getUint32(i,true)===0x02014b50){
    v.setUint32(i+16,123,true);
    break;
  }
  await assert.rejects(()=>readZip(bytes));
});
