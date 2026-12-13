import {attachFavorites, favoritesControls} from '/src/ui/favorites.js';
const fixture = document.querySelector('#fixture'), result = document.querySelector('#result');
const pause = ms => new Promise(resolve => setTimeout(resolve, ms));
const check = (condition, text) => { if (!condition) throw new Error(text); };
function touch(element, type, x, y) {
  const event = new Event(type, { bubbles:true, cancelable:true });
  Object.defineProperty(event,'touches',{value:type==='touchend'?[]:[{clientX:x,clientY:y}]});
  element.dispatchEvent(event); return event;
}
document.querySelector('#run').onclick = async () => {
  let cleanup;
  result.textContent = 'Проверка…';
  try {
    fixture.innerHTML = favoritesControls('two') + '<div class="grid favorites-grid favorites-two"><article class="resource" data-resource-id="a"><div class="resource-image">A</div></article><article class="resource" data-resource-id="b"><div class="resource-image">B</div></article></div>';
    const first = fixture.querySelector('.resource'), grid = first.parentElement;
    let saved = null;
    cleanup = attachFavorites({root:fixture,layout:'two',onLayout:async()=>{},onOrder:async ids=>{saved=ids;},notify:message=>{throw Error(message);}});
    fixture.querySelector('#edit-favorites').click();
    check(grid.classList.contains('is-reordering'),'Режим не включён');
    let rect = first.getBoundingClientRect();
    const x=rect.left+rect.width/2,y=rect.top+rect.height/2;
    const start=touch(first,'touchstart',x,y);
    check(!start.defaultPrevented,'touchstart блокирует прокрутку');
    check(!document.querySelector('.drag-ghost'),'Захват начат без удержания');
    const move=touch(first,'touchmove',x,y-50);
    check(!move.defaultPrevented,'Обычный свайп блокируется');
    await pause(600);
    check(!document.querySelector('.drag-ghost'),'Движение не отменило таймер удержания');
    touch(first,'touchend',x,y-50);
    check([...grid.children].map(el=>el.dataset.resourceId).join('')==='ab','Свайп изменил порядок');
    check(getComputedStyle(first).touchAction==='pan-y','CSS запрещает вертикальный свайп');
    touch(first,'touchstart',x,y);
    await pause(550);
    check(!!document.querySelector('.drag-ghost'),'Удержание не захватило карточку');
    const target=grid.children[1].getBoundingClientRect();
    const drag=touch(first,'touchmove',target.left+target.width/2,target.top+target.height/2);
    check(drag.defaultPrevented,'Перенос не блокирует прокрутку');
    touch(first,'touchend',target.left,target.top);
    await pause(20);
    check(saved?.join('')==='ba','Новый порядок не сохранён');
    check(!document.querySelector('.drag-ghost'),'Захват не завершён');
    result.textContent='PASS: свайп не блокируется; захват только после удержания; свайп не меняет порядок; перетаскивание сохраняет новый порядок.';
  } catch (error) { result.textContent='FAIL: '+error.message; }
  finally { cleanup?.(); }
};
