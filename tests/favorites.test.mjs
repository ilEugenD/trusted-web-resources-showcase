import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeFavoriteOrder, moveFavorite, orderedResources } from '../src/favorites/order.js';

test('Перенос карточки вперёд и назад без изменения набора избранного', () => {
  const ids = ['fns', 'sber', 'vtb', 'cbr'];
  const forward = moveFavorite(ids, 'fns', 'cbr');
  assert.deepEqual(forward, ['sber', 'vtb', 'cbr', 'fns']);
  assert.deepEqual(moveFavorite(forward, 'fns', 'sber'), ids);
  assert.deepEqual(ids, ['fns', 'sber', 'vtb', 'cbr']);
});

test('Перестановка сохраняет скрытые ID на своих позициях', () => {
  assert.deepEqual(mergeFavoriteOrder(['fns', 'hidden', 'sber', 'vtb'], ['vtb', 'fns', 'sber']), ['vtb', 'hidden', 'fns', 'sber']);
});

test('Сохранение порядка не теряет одновременно добавленный ресурс', () => {
  assert.deepEqual(mergeFavoriteOrder(['fns', 'sber', 'new'], ['sber', 'fns']), ['sber', 'fns', 'new']);
});

test('Устаревшая перестановка не возвращает удалённый пользователем ресурс', () => {
  assert.deepEqual(mergeFavoriteOrder(['sber', 'vtb'], ['vtb', 'fns', 'sber']), ['vtb', 'sber']);
});

test('Порядок не зависит от расположения ресурсов в импортированном реестре', () => {
  const resources = [{id:'sber'}, {id:'fns'}, {id:'vtb'}];
  assert.deepEqual(orderedResources(resources, ['vtb', 'hidden', 'fns', 'sber']).map(r=>r.id), ['vtb', 'fns', 'sber']);
  assert.deepEqual(orderedResources([...resources,{id:'hidden'}], ['vtb', 'hidden', 'fns', 'sber']).map(r=>r.id), ['vtb', 'hidden', 'fns', 'sber']);
});

test('Некорректная или повторная цель не повреждает порядок', () => {
  const ids=['fns','sber'];
  assert.deepEqual(moveFavorite(ids,'missing','fns'),ids);
  assert.deepEqual(moveFavorite(ids,'fns','fns'),ids);
  assert.deepEqual(mergeFavoriteOrder(ids,['sber','sber','unknown','fns']),['sber','fns']);
});
