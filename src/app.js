import { orderedResources } from './favorites/order.js';
import { normalizeActivity, rankFavoriteResources } from './activity/usage.js';
import { favoritesControls, attachFavorites } from './ui/favorites.js';
import { esc, renderCards } from './ui/resources.js';
import {
  validateRegistry
}
from './registry/validate.js';
import {
  snapshot, read, toggleFavorite, saveFavoriteOrder, saveFavoriteLayout,
  readActivity, recordResourceOpen, saveAutomaticFavorites
}
from './storage/database.js';
import {
  importRegistry
}
from './registry/import.js';
import {
  openResource
}
from './platform/browser.js';
const app=document.querySelector('#app'),drawer=document.querySelector('#drawer'),sections=document.querySelector('#sections');
let base,registry,favorites=new Set(),assets=new Map(),assetURLs=new Map(),bundled=new Set(),updatedAt=null,query='',renderToken=0;
let favoriteLayout = 'two', cleanupFavorites = null;
let activity = normalizeActivity();
function favoriteResources() { return rankFavoriteResources(orderedResources(registry.resources, favorites), activity); }
function favoriteCards(list) { return cards(list).replace('class="grid"', 'class="grid favorites-grid favorites-' + favoriteLayout + '"'); }
function notify(s){
  document.querySelector('#status').textContent=s;
  clearTimeout(notify.timer);
  notify.timer=setTimeout(()=>document.querySelector('#status').textContent='',6000);
}
function useAssets(map){
  for(const u of assetURLs.values())URL.revokeObjectURL(u);
  assets=map;
  assetURLs=new Map([...map].map(([k,b])=>[k,URL.createObjectURL(b)]));
}
const cards = list => renderCards(list, favorites, assetURLs);
function back(){
  return '<a class="back" href="#home">← На главную</a>';
}
function route(){
  return (location.hash.slice(1)||'home').split('/');
}
async function render(){
  cleanupFavorites?.(); cleanupFavorites = null;
  const token=++renderToken;
  const [page,id]=route();
  drawer.close();
  sections.close();
  if(page==='home'){
    app.innerHTML='<section class="hero"><h1>Сельский кабинет доступности государственных и финансовых услуг</h1><img src="assets/ui/hero/home.svg" alt=""></section><form class="search" role="search"><input id="search" type="search" aria-label="Поиск по названию" placeholder="Поиск по названию" value="'+esc(query)+'"><button aria-label="Найти"><img src="assets/ui/search-white.svg" alt=""></button></form><button id="show-sections" class="primary sections-trigger" aria-haspopup="dialog">Разделы</button><div id="home-results"></div>';
    renderHome();
    document.querySelector('.search').onsubmit=e=>{
      e.preventDefault();
      query=document.querySelector('#search').value;
      renderHome();
    };
    document.querySelector('#search').oninput=e=>{
      query=e.target.value;
      renderHome();
    };
  }
  else if(page==='favorites'){
    app.innerHTML=back()+'<h1>Избранное</h1>'+favoritesControls(favoriteLayout,activity.enabled)+favoriteCards(favoriteResources());
    cleanupFavorites=attachFavorites({root:app,layout:favoriteLayout,automatic:activity.enabled,notify,
      onLayout:async layout=>{await saveFavoriteLayout(layout);favoriteLayout=layout;},
      onOrder:async ids=>{favorites=await saveFavoriteOrder(ids);}
    });
  }
  else if(page==='category'){
    const c=registry.categories.find(c=>c.id===id);
    app.innerHTML=back()+'<button id="show-sections" class="primary sections-trigger" aria-haspopup="dialog">Разделы</button><h1>'+esc(c?.name??'Раздел не найден')+'</h1>'+cards(registry.resources.filter(r=>r.categories.includes(id)));
  }
  else if(page==='about'||page==='financial-literacy'){
    const response=await fetch('content/'+page+'.html');
    if(!response.ok)throw new Error('Не удалось открыть локальную страницу');
    const content=await response.text();
    if(token!==renderToken)return;
    app.innerHTML=back()+content;
  }
  else if(page==='settings'){
    app.innerHTML=back()+'<h1>Настройки</h1><section class="settings"><dl><dt>Версия приложения</dt><dd>1.0.0</dd><dt>Версия реестра</dt><dd id="registry-version">'+registry.registry_version+'</dd><dt>Последнее обновление</dt><dd>'+esc(updatedAt?new Date(updatedAt).toLocaleString('ru-RU'):'Стартовый реестр')+'</dd></dl><p>Выберите локальный ZIP или JSON файл обновления. Избранное сохранится.</p><input type="file" id="update-file" accept=".zip,.json,application/zip,application/json" hidden><button class="primary" id="update-registry">Обновить реестр</button><p id="import-result" role="status"></p></section>';
    const settings=document.querySelector('.settings');
    settings.insertAdjacentHTML('afterbegin','<section class="activity-setting" aria-labelledby="activity-title"><label class="activity-toggle" for="automatic-favorites"><span><strong id="activity-title">Автоматическое избранное</strong><span id="activity-state" class="activity-state">'+(activity.enabled?'Включено':'Выключено')+'</span></span><span class="switch-control"><input type="checkbox" role="switch" id="automatic-favorites" aria-describedby="activity-description"'+(activity.enabled?' checked':'')+'><span class="switch-track" aria-hidden="true"></span></span></label><p id="activity-description">После шестого открытия ресурс добавляется в избранное. Чаще открываемые ресурсы показываются первыми. Статистика хранится только на этом устройстве.</p><p class="activity-note">При выключении подсчёт останавливается и доступен ручной порядок. Избранное и накопленная статистика сохраняются.</p></section>');
    const automatic=document.querySelector('#automatic-favorites');
    automatic.onchange=async()=>{
      const previous=activity.enabled;
      automatic.disabled=true;
      try{
        activity=await saveAutomaticFavorites(automatic.checked);
        document.querySelector('#activity-state')?.replaceChildren(document.createTextNode(activity.enabled?'Включено':'Выключено'));
      }catch(err){
        automatic.checked=previous;
        notify('Не удалось сохранить настройку: '+err.message);
      }finally{automatic.disabled=false;}
    };
    const input=document.querySelector('#update-file'),button=document.querySelector('#update-registry');
    button.onclick=()=>input.click();
    input.onchange=async()=>{
      if(!input.files[0])return;
      button.disabled=true;
      const result=document.querySelector('#import-result');
      result.textContent='Проверка обновления…';
      try{
        const saved=await importRegistry(input.files[0],base,bundled);
        registry=saved.registry;
        updatedAt=saved.updated_at;
        useAssets(saved.assets);
        await render();
        notify('Реестр обновлён. Избранное сохранено.');
      }
      catch(e){
        result.textContent='Обновление отклонено: '+e.message;
        button.disabled=false;
        input.value='';
      }
    };
  }
  else app.innerHTML=back()+'<h1>Страница не найдена</h1>';
  document.querySelector('#show-sections')?.addEventListener('click',()=>sections.showModal());
  document.querySelector('#categories').innerHTML=registry.categories.map(c=>'<a href="#category/'+c.id+'">'+esc(c.name)+'</a>').join('');
}
function renderHome(){
  const el=document.querySelector('#home-results');
  if(!el)return;
  const q=query.trim().toLocaleLowerCase('ru');
  el.innerHTML=q?'<h2>Результаты поиска</h2>'+cards(registry.resources.filter(r=>(r.name+' '+(r.description??'')).toLocaleLowerCase('ru').includes(q))):'<div class="section-heading"><h2>Избранное</h2><a href="#favorites">Все избранные →</a></div>'+favoriteCards(favoriteResources().slice(0,6));
}
document.querySelector('#menu').onclick=()=>drawer.showModal();
for(const dialog of [drawer,sections]){
  dialog.querySelector('[data-close]').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{
    if(e.target===dialog){
      const r=dialog.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close();
    }
  });
  dialog.addEventListener('click',e=>{
    if(e.target.closest('a'))dialog.close();
  });
}
let touch=null;
document.addEventListener('touchstart',e=>{
  const t=e.touches[0];
  touch={
    x:t.clientX,y:t.clientY
  };
},{
  passive:true
});
document.addEventListener('touchend',e=>{
  if(!touch)return;
  const t=e.changedTouches[0];
  if(e.defaultPrevented || e.target.closest('.favorites-grid.is-reordering')) {touch=null;return;}
  if(touch.x<=28&&t.clientX-touch.x>70&&Math.abs(t.clientY-touch.y)<60&&!sections.open&&!drawer.open)drawer.showModal();
  else if(drawer.open&&touch.x-t.clientX>70&&Math.abs(t.clientY-touch.y)<60)drawer.close();
  touch=null;
},{
  passive:true
});
document.addEventListener('click',async e=>{
  const heart=e.target.closest('[data-favorite]');
  if(heart){
    heart.disabled=true;
    try{
      favorites=await toggleFavorite(heart.dataset.favorite);
      if(route()[0]==='home')renderHome();
      else await render();
    }
    catch(err){
      notify('Не удалось сохранить избранное: '+err.message);
      heart.disabled=false;
    }
    return;
  }
  const a=e.target.closest('a');
  if(a&&(/^https?:/.test(a.getAttribute('href')??''))){
    e.preventDefault();
    const resourceId=a.closest('.resource')?.dataset.resourceId;
    try{
      await openResource(a.href);
    }
    catch(err){
      notify('Не удалось открыть сайт: '+err.message);
      return;
    }
    if(resourceId&&registry.resources.some(resource=>resource.id===resourceId)){
      try{
        const saved=await recordResourceOpen(resourceId);
        activity=saved.activity;
        favorites=saved.ids;
        if(route()[0]==='home')renderHome();
        else if(['favorites','category'].includes(route()[0]))await render();
        if(saved.added)notify('Ресурс добавлен в избранное после шестого открытия.');
      }catch(err){
        notify('Сайт открыт, но статистика не сохранена: '+err.message);
      }
    }
  }
});
window.addEventListener('hashchange',()=>{
  query='';
  render().catch(e=>notify(e.message));
  window.scrollTo(0,0);
});
async function start(){
  const r=await fetch('data/registry.json');
  if(!r.ok)throw new Error('Стартовый реестр недоступен');
  base=await r.json();
  const a=await fetch('data/bundled-assets.json');
  bundled=new Set(await a.json());
  validateRegistry(base,bundled);
  const saved=await snapshot();
  registry=saved.state?.registry??base;
  updatedAt=saved.state?.updated_at??null;
  useAssets(saved.assets);
  validateRegistry(registry,new Set([...bundled,...assets.keys()]));
  favorites=new Set(await read('favorites','ids')??[]);
  const layout=await read('favorites','layout');
  favoriteLayout=['two','four','list'].includes(layout)?layout:'two';
  activity=await readActivity();
  await render();
  if(window.Capacitor?.isNativePlatform()){
    const {
      App
    }
    =await import('@capacitor/app');
    await App.addListener('backButton',()=>{
      if(drawer.open)drawer.close();
      else if(sections.open)sections.close();
      else if(route()[0]!=='home')location.hash='home';
      else App.exitApp();
    });
  }
}
start().catch(e=>{
  app.textContent='Не удалось запустить приложение: '+e.message;
});
