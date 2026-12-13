import { mergeFavoriteOrder } from '../favorites/order.js';
import { normalizeActivity, applyResourceOpen } from '../activity/usage.js';
const DB='selsky-kabinet-v1';
let connection;
export function database(){
  return connection??=new Promise((resolve,reject)=>{
    const r=indexedDB.open(DB,1);
    r.onupgradeneeded=()=>{
      r.result.createObjectStore('state');
      r.result.createObjectStore('assets');
      r.result.createObjectStore('favorites');
    };
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
  });
}
export async function read(store,key){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const r=db.transaction(store).objectStore(store).get(key);
    r.onsuccess=()=>resolve(r.result);
    r.onerror=()=>reject(r.error);
  });
}
export async function snapshot(){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['state','assets']);
    const state=t.objectStore('state').get('registry');
    const keys=t.objectStore('assets').getAllKeys();
    const values=t.objectStore('assets').getAll();
    t.oncomplete=()=>resolve({
      state:state.result,assets:new Map(keys.result.map((k,i)=>[k,values.result[i]]))
    });
    t.onerror=()=>reject(t.error);
  });
}
export async function commitRegistry(registry,assets,expectedVersion,initialVersion){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const t=db.transaction(['state','assets'],'readwrite');
    let conflict=false;
    const s=t.objectStore('state');
    const r=s.get('registry');
    r.onsuccess=()=>{
      if((r.result?.registry.registry_version??initialVersion)!==expectedVersion){
        conflict=true;
        t.abort();
        return;
      }
      for(const [key,value] of assets)t.objectStore('assets').put(value,key);
      s.put({
        registry,updated_at:new Date().toISOString()
      },'registry');
    };
    t.oncomplete=resolve;
    t.onabort=()=>reject(new Error(conflict?'Реестр изменился в другом окне. Повторите импорт.':'Обновление не сохранено. Текущий реестр сохранён.'));
    t.onerror=()=>reject(t.error);
  });
}
export async function toggleFavorite(id){
  const db=await database();
  return new Promise((resolve,reject)=>{
    const t=db.transaction('favorites','readwrite'),s=t.objectStore('favorites');
    const r=s.get('ids');
    let ids;
    r.onsuccess=()=>{
      ids=new Set(r.result??[]);
      ids.has(id)?ids.delete(id):ids.add(id);
      s.put([...ids],'ids');
    };
    t.oncomplete=()=>resolve(ids);
    t.onerror=()=>reject(t.error);
  });
}

export async function saveFavoriteOrder(visibleOrder) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('favorites', 'readwrite');
    const store = tx.objectStore('favorites');
    const request = store.get('ids');
    let ordered;
    request.onsuccess = () => {
      ordered = mergeFavoriteOrder(request.result ?? [], visibleOrder);
      store.put(ordered, 'ids');
    };
    tx.oncomplete = () => resolve(new Set(ordered));
    tx.onabort = () => reject(tx.error ?? new Error('Порядок не сохранён'));
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveFavoriteLayout(layout) {
  if (!['two', 'four', 'list'].includes(layout)) throw new Error('Неверный вид избранного');
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('favorites', 'readwrite');
    tx.objectStore('favorites').put(layout, 'layout');
    tx.oncomplete = resolve;
    tx.onabort = () => reject(tx.error ?? new Error('Вид не сохранён'));
    tx.onerror = () => reject(tx.error);
  });
}

export async function readActivity() {
  return normalizeActivity(await read('favorites', 'activity'));
}

export async function saveAutomaticFavorites(enabled) {
  if (typeof enabled !== 'boolean') throw new Error('Неверное значение настройки');
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('favorites', 'readwrite');
    const store = tx.objectStore('favorites');
    const request = store.get('activity');
    let activity;
    request.onsuccess = () => {
      activity = normalizeActivity(request.result);
      activity.enabled = enabled;
      store.put(activity, 'activity');
    };
    tx.oncomplete = () => resolve(activity);
    tx.onabort = () => reject(tx.error ?? new Error('Настройка не сохранена'));
    tx.onerror = () => reject(tx.error);
  });
}

export async function recordResourceOpen(id) {
  const db = await database();
  return new Promise((resolve, reject) => {
    // Serialize counting, threshold addition, manual favorites and preference changes.
    const tx = db.transaction('favorites', 'readwrite');
    const store = tx.objectStore('favorites');
    const savedActivity = store.get('activity');
    const savedIds = store.get('ids');
    let result;
    savedIds.onsuccess = () => {
      try {
        result = applyResourceOpen(savedActivity.result, savedIds.result ?? [], id);
        if (result.activity.enabled) {
          store.put(result.activity, 'activity');
          if (result.added) store.put(result.ids, 'ids');
        }
      } catch (error) {
        result = { error };
        tx.abort();
      }
    };
    tx.oncomplete = () => resolve({ ...result, ids: new Set(result.ids) });
    tx.onabort = () => reject(result?.error ?? tx.error ?? new Error('Открытие не сохранено'));
    tx.onerror = () => reject(tx.error);
  });
}
