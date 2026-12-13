const own = (v) => v && Object.getPrototypeOf(v) === Object.prototype;
const fail = (s) => {
  throw new Error(s);
};
export const validId = (v) => typeof v === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(v);
export function assetPath(v) {
  return typeof v === 'string' && /^assets\/(resources|ui)\/[a-zA-Z0-9_./-]+\.(png|jpg|jpeg|webp|gif|svg)$/i.test(v) && !v.split('/').some(x => x === '..' || x === '.' || !x);
}
export function safeUrl(v) {
  try {
    const u=new URL(v);
    return ['https:','http:'].includes(u.protocol) && !u.username && !u.password;
  }
  catch {
    return false;
  }
}
function keys(o, allowed) {
  if (!own(o) || Object.keys(o).some(k=>!allowed.includes(k))) fail('Неизвестные поля или неверный объект');
}
function text(v,max=300) {
  return typeof v==='string' && v.trim().length>0 && v.length<=max;
}
export function validateRegistry(r, available) {
  keys(r,['schema_version','registry_version','categories','resources','deleted_ids']);
  if(r.schema_version!==1 || !Number.isSafeInteger(r.registry_version) || r.registry_version<1) fail('Неподдерживаемая схема или версия реестра');
  if(!Array.isArray(r.categories)||!r.categories.length||r.categories.length>100||!Array.isArray(r.resources)||r.resources.length>5000||!Array.isArray(r.deleted_ids)) fail('Неверные списки реестра');
  const cats=new Set(),ids=new Set();
  for(const c of r.categories){
    keys(c,['id','name']);
    if(!validId(c.id)||cats.has(c.id)||!text(c.name)) fail('Некорректный раздел');
    cats.add(c.id);
  }
  for(const x of r.resources){
    keys(x,['id','name','url','categories','icon','description']);
    if(!validId(x.id)||ids.has(x.id)||!text(x.name)||!safeUrl(x.url)||x.url.length>2048||!Array.isArray(x.categories)||!x.categories.length||new Set(x.categories).size!==x.categories.length||x.categories.some(c=>!cats.has(c))||!assetPath(x.icon)||!available.has(x.icon)||(x.description!==undefined&&!text(x.description,3000))) fail('Некорректный ресурс: '+x.id);
    ids.add(x.id);
  }
  if(new Set(r.deleted_ids).size!==r.deleted_ids.length||r.deleted_ids.some(id=>!validId(id)||ids.has(id))) fail('Некорректные deleted_ids');
  return r;
}
export function mergeUpdate(current, update, available) {
  keys(update,['schema_version','registry_version','base_registry_version','categories','resources','deleted_ids']);
  if(update.schema_version!==1||!Number.isSafeInteger(update.registry_version)||update.registry_version<=current.registry_version) fail('Версия обновления должна быть выше текущей');
  if(update.base_registry_version!==undefined&&update.base_registry_version!==current.registry_version) fail('Обновление предназначено для другой версии');
  if(!Array.isArray(update.resources)||!Array.isArray(update.deleted_ids)||update.resources.length>5000) fail('Нужны resources и deleted_ids');
  const map=new Map(current.resources.map(x=>[x.id,x])), seen=new Set();
  for(const patch of update.resources){
    keys(patch,['id','name','url','categories','icon','description']);
    if(!validId(patch.id)||seen.has(patch.id)||update.deleted_ids.includes(patch.id)) fail('Повторный или конфликтующий ID');
    seen.add(patch.id);
    map.set(patch.id,{
      ...map.get(patch.id),...patch
    });
  }
  if(new Set(update.deleted_ids).size!==update.deleted_ids.length||update.deleted_ids.some(id=>!validId(id))) fail('Неверные deleted_ids');
  for(const id of update.deleted_ids) map.delete(id);
  return validateRegistry({
    schema_version:1,registry_version:update.registry_version,categories:update.categories??current.categories,resources:[...map.values()],deleted_ids:[]
  },available);
}
