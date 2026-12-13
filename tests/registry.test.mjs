import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeUpdate,validateRegistry
}
from '../src/registry/validate.js';
import fs from 'node:fs/promises';
const base=JSON.parse(await fs.readFile(new URL('../public/data/registry.json',import.meta.url)));
const assets=new Set(JSON.parse(await fs.readFile(new URL('../public/data/bundled-assets.json',import.meta.url))));
const id=base.resources[0].id;
const update=(resources=[],deleted_ids=[])=>({
  schema_version:1,registry_version:2,resources,deleted_ids
});
test('Стартовый реестр: все ресурсы и локальные изображения валидны',()=>assert.equal(validateRegistry(base,assets).resources.length,155));
test('Изменение URL сохраняет остальные поля и исходный реестр',()=>{
  const before=structuredClone(base);
  const next=mergeUpdate(base,update([{
    id,url:'https://example.org/new'
  }]),assets);
  assert.deepEqual(next.resources[0],{
    ...base.resources[0],url:'https://example.org/new'
  });
  assert.deepEqual(base,before);
});
test('Отсутствующие ресурсы не удаляются; явное удаление и возврат используют тот же ID',()=>{
  assert.equal(mergeUpdate(base,update(),assets).resources.length,155);
  const removed=mergeUpdate(base,update([],[id]),assets);
  assert.equal(removed.resources.length,154);
  const restored=mergeUpdate(removed,{
    schema_version:1,registry_version:3,resources:[base.resources[0]],deleted_ids:[]
  },assets);
  assert.ok(restored.resources.some(x=>x.id===id));
});
test('Новый ID добавляется',()=>assert.equal(mergeUpdate(base,update([{
  ...base.resources[0],id:'new-resource'
}]),assets).resources.length,156));
for(const [name,payload] of Object.entries({
  old_version:{
    ...update(),registry_version:1
  },bad_schema:{
    ...update(),schema_version:2
  },duplicate:update([{
    id
  },{
    id
  }]),conflict:update([{
    id
  }],[id]),unsafe_url:update([{
    id,url:'javascript:alert(1)'
  }]),missing_asset:update([{
    id,icon:'assets/resources/missing.png'
  }]),unknown_category:update([{
    id,categories:['unknown']
  }]),unknown_fields:{
    ...update(),favorites:[]
  },wrong_base:{
    ...update(),base_registry_version:100
  },incomplete_new:update([{
    id:'new'
  }]),traversal:update([{
    id,icon:'assets/resources/../a.png'
  }])
})){
  test('Отклонение: '+name,()=>assert.throws(()=>mergeUpdate(base,payload,assets)));
}
