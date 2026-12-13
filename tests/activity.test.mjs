import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeActivity, applyResourceOpen, rankFavoriteResources } from '../src/activity/usage.js';

test('Автоматическое избранное включено на чистой и существующей установке', () => {
  assert.equal(normalizeActivity().enabled, true);
  assert.equal(normalizeActivity({}).enabled, true);
  assert.equal(normalizeActivity({enabled:false}).enabled, false);
});

test('Пять открытий не добавляют ресурс; шестое добавляет ровно один раз', () => {
  let activity, ids=['manual','hidden'];
  for(let count=1; count<=9; count++) {
    const saved=applyResourceOpen(activity, ids, 'fns');
    assert.equal(saved.activity.counts.get('fns'),count);
    assert.equal(saved.added,count===6);
    assert.deepEqual(saved.ids,count<6?['manual','hidden']:['manual','hidden','fns']);
    activity=saved.activity;ids=saved.ids;
  }
});

test('Ручное избранное не дублируется и не теряет пользовательский порядок', () => {
  const saved=applyResourceOpen({counts:new Map([['fns',5]])},['hidden','fns','manual'],'fns');
  assert.equal(saved.added,false);
  assert.deepEqual(saved.ids,['hidden','fns','manual']);
});

test('Ручное удаление после автоматического добавления не отменяется следующим открытием', () => {
  const saved=applyResourceOpen({counts:new Map([['fns',6]])},['manual'],'fns');
  assert.equal(saved.added,false);
  assert.deepEqual(saved.ids,['manual']);
  assert.equal(saved.activity.counts.get('fns'),7);
});

test('Отключение останавливает подсчёт; включение продолжает накопленный счётчик', () => {
  const disabled=applyResourceOpen({enabled:false,counts:new Map([['fns',5]])},['manual'],'fns');
  assert.equal(disabled.activity.counts.get('fns'),5);
  assert.deepEqual(disabled.ids,['manual']);
  const enabled=applyResourceOpen({...disabled.activity,enabled:true},disabled.ids,'fns');
  assert.equal(enabled.activity.counts.get('fns'),6);
  assert.equal(enabled.added,true);
});

test('Частота сортирует все избранные по убыванию, равные сохраняют ручной порядок', () => {
  const resources=[{id:'fns'},{id:'manual'},{id:'sber'},{id:'vtb'}];
  const activity={counts:new Map([['fns',7],['sber',12],['vtb',7]])};
  assert.deepEqual(rankFavoriteResources(resources,activity).map(r=>r.id),['sber','fns','vtb','manual']);
  assert.deepEqual(resources.map(r=>r.id),['fns','manual','sber','vtb']);
  assert.deepEqual(rankFavoriteResources(resources,{...activity,enabled:false}),resources);
});

test('Счётчики связаны с ID: переименование и смена адреса не меняют приоритет', () => {
  const activity={counts:new Map([['fns',10],['sber',6],['hidden',20]])};
  const resources=[{id:'sber',name:'Банк'},{id:'fns',name:'Новое название',url:'https://new.example/'}];
  assert.equal(rankFavoriteResources(resources,activity)[0].id,'fns');
  assert.equal(rankFavoriteResources([...resources,{id:'hidden'}],activity)[0].id,'hidden');
});

test('Повреждённые счётчики и переполнение не нарушают хранение или сортировку', () => {
  const activity=normalizeActivity({counts:new Map([['a',-1],['b',1.5],['c',NaN],['valid',2],['<bad>',3]])});
  assert.deepEqual([...activity.counts],[['valid',2]]);
  const saved=applyResourceOpen({counts:new Map([['fns',Number.MAX_SAFE_INTEGER]])},[],'fns');
  assert.equal(saved.activity.counts.get('fns'),Number.MAX_SAFE_INTEGER);
  assert.throws(()=>applyResourceOpen(undefined,[],'<invalid>'));
});
