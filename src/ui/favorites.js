import { moveFavorite } from '../favorites/order.js';

const icons = {
  edit: '<path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z"/>',
  two: '<rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/>',
  four: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  list: '<path d="M8 5h13M8 12h13M8 19h13"/><circle cx="3.5" cy="5" r=".75"/><circle cx="3.5" cy="12" r=".75"/><circle cx="3.5" cy="19" r=".75"/>'
};
const icon = name => '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + icons[name] + '</svg>';

export function favoritesControls(layout, automatic = false) {
  return '<div class="favorites-tools" role="toolbar" aria-label="Настройка избранного">' +
    '<button id="edit-favorites" class="favorite-tool" aria-label="Изменить порядок" title="Изменить порядок" aria-pressed="false" aria-disabled="' + automatic + '">' + icon('edit') + '</button>' +
    '<fieldset class="layout-options" aria-label="Вид избранного">' +
    [['two', '2 в ряд'], ['four', '4 в ряд'], ['list', 'Список']].map(([id, name]) =>
      '<label title="' + name + '"><input type="radio" name="favorite-layout" value="' + id + '" aria-label="' + name + '"' + (layout === id ? ' checked' : '') + '><span>' + icon(id) + '</span></label>'
    ).join('') + '</fieldset></div>' +
    '<p id="favorites-hint" class="favorites-hint" role="status"' + (automatic ? '>По частоте открытий. Для ручного порядка выключите автоматическое избранное в <a href="#settings">настройках</a>.' : ' hidden>') + '</p>';
}

// Own only listeners belonging to this screen; cleanup on every route change.
export function attachFavorites({ root, layout, onLayout, onOrder, notify, automatic = false }) {
  const grid = root.querySelector('.favorites-grid');
  const button = root.querySelector('#edit-favorites');
  const hint = root.querySelector('#favorites-hint');
  const abort = new AbortController();
  const options = { signal: abort.signal };
  let editing = false, pending = null, drag = null, timer = null, suppressUntil = 0;
  let frame = null, busy = false, destroyed = false, generation = 0;
  const currentOrder = () => [...grid.querySelectorAll('.resource')].map(el => el.dataset.resourceId);

  function setEditing(value) {
    editing = value;
    grid?.classList.toggle('is-reordering', value);
    button.setAttribute('aria-label', value ? 'Завершить изменение порядка' : 'Изменить порядок');
    button.title = value ? 'Завершить изменение порядка' : 'Изменить порядок';
    hint.hidden = !value;
    button.setAttribute('aria-pressed', String(value));
    hint.textContent = value ? 'Свайп — прокрутка. Удержание карточки — перенос. Карандаш — завершить.' : '';
  }

  function clearPending() { clearTimeout(timer); timer = null; pending = null; }

  function dragAt(x, y) {
    if (!drag) return;
    drag.x = x; drag.y = y;
    drag.ghost.style.left = (x - drag.offsetX) + 'px';
    drag.ghost.style.top = (y - drag.offsetY) + 'px';
    const target = document.elementFromPoint(x, y)?.closest('.resource');
    if (!target || target === drag.element || target.parentElement !== grid) return;
    const ids = currentOrder();
    const next = moveFavorite(ids, drag.element.dataset.resourceId, target.dataset.resourceId);
    const anchor = next[next.indexOf(drag.element.dataset.resourceId) + 1];
    const sibling = [...grid.children].find(el => el.dataset.resourceId === anchor);
    grid.insertBefore(drag.element, sibling ?? null);
  }

  function autoScroll() {
    if (!drag) return;
    const top = root.closest('body')?.querySelector('.header')?.getBoundingClientRect().bottom ?? 0;
    const distance = drag.y < top + 64 ? -10 : drag.y > window.innerHeight - 80 ? 10 : 0;
    if (distance) { window.scrollBy(0, distance); dragAt(drag.x, drag.y); }
    frame = requestAnimationFrame(autoScroll);
  }

  function startDrag(item, x, y) {
    if (busy || drag) return;
    const rect = item.getBoundingClientRect();
    const ghost = item.cloneNode(true);
    ghost.classList.add('drag-ghost');
    ghost.setAttribute('aria-hidden', 'true');
    ghost.inert = true;
    ghost.style.width = rect.width + 'px';
    const preview = document.createElement('div');
    preview.className = 'favorites-grid favorites-' + layout + ' drag-layer';
    preview.append(ghost); document.body.append(preview);
    drag = { element: item, ghost, preview, offsetX: x - rect.left, offsetY: y - rect.top, before: currentOrder(), x, y };
    item.classList.add('drag-source');
    document.body.classList.add('favorite-dragging');
    suppressUntil = Date.now() + 700;
    dragAt(x, y); autoScroll();
  }

  async function finish(cancelled = false) {
    clearPending();
    if (!drag) return;
    const finished = drag;
    drag = null; cancelAnimationFrame(frame);
    finished.preview.remove(); finished.element.classList.remove('drag-source');
    document.body.classList.remove('favorite-dragging');
    suppressUntil = Date.now() + 700;
    const restore = () => {
      for (const id of finished.before) {
        const el = [...grid.children].find(el => el.dataset.resourceId === id);
        if (el) grid.append(el);
      }
    };
    if (cancelled) { restore(); return; }
    const next = currentOrder();
    if (next.join('|') === finished.before.join('|')) return;
    busy = true; const ownGeneration = ++generation;
    try { await onOrder(next); if (!destroyed && ownGeneration === generation) hint.textContent = 'Порядок сохранён. Свайп — прокрутка; удержание — перенос.'; }
    catch (error) { if (!destroyed) { restore(); notify('Не удалось сохранить порядок: ' + error.message); } }
    finally { busy = false; }
  }

  function begin(item, x, y) {
    if (!item || busy || drag) return;
    clearPending();
    pending = { item, x, y };
    timer = setTimeout(() => {
      if (!pending) return;
      const value = pending; clearPending();
      setEditing(true); startDrag(value.item, value.x, value.y);
    }, 500);
  }

  button.addEventListener('click', () => {
    if (automatic) { notify('Для ручного порядка выключите автоматическое избранное в настройках.'); return; }
    if (!busy && !drag) setEditing(!editing);
  }, options);
  if (!grid) button.disabled = true;
  root.querySelectorAll('[name="favorite-layout"]').forEach(input => input.addEventListener('change', async () => {
    if (busy || drag) { input.checked = false; root.querySelector('[value="' + layout + '"]').checked = true; return; }
    clearPending(); busy = true; const previous = layout; layout = input.value;
    const radios = [...root.querySelectorAll('[name="favorite-layout"]')];
    radios.forEach(radio => radio.disabled = true);
    if (grid) { grid.classList.remove('favorites-' + previous); grid.classList.add('favorites-' + layout); }
    try { await onLayout(layout); }
    catch (error) {
      layout = previous;
      grid?.classList.remove('favorites-' + input.value); grid?.classList.add('favorites-' + previous);
      root.querySelector('[value="' + previous + '"]').checked = true;
      notify('Не удалось сохранить вид: ' + error.message);
    } finally { busy = false; radios.forEach(radio => radio.disabled = false); }
  }, options));

  if (grid && !automatic) {
    grid.addEventListener('contextmenu', event => event.preventDefault(), options);
    grid.addEventListener('dragstart', event => event.preventDefault(), options);
    grid.addEventListener('click', event => {
      if (editing || Date.now() < suppressUntil) { event.preventDefault(); event.stopPropagation(); }
    }, { ...options, capture: true });
    grid.addEventListener('touchstart', event => {
      if (event.touches.length !== 1 || (!editing && event.target.closest('button'))) return;
      const touch = event.touches[0];
      // Do not cancel touchstart: a normal swipe must still scroll while editing.
      begin(event.target.closest('.resource'), touch.clientX, touch.clientY);
    }, { ...options, passive: false });
    grid.addEventListener('touchmove', event => {
      if (event.touches.length !== 1) { finish(true); return; }
      const touch = event.touches[0];
      if (drag) { event.preventDefault(); dragAt(touch.clientX, touch.clientY); }
      else if (pending && Math.hypot(touch.clientX - pending.x, touch.clientY - pending.y) > 10) clearPending();
    }, { ...options, passive: false });
    grid.addEventListener('touchend', event => {
      if (drag) { event.preventDefault(); finish(); } else clearPending();
    }, { ...options, passive: false });
    grid.addEventListener('touchcancel', () => finish(true), options);
    grid.addEventListener('mousedown', event => {
      if (event.button !== 0 || (!editing && event.target.closest('button'))) return;
      begin(event.target.closest('.resource'), event.clientX, event.clientY);
      if (editing) event.preventDefault();
    }, options);
    document.addEventListener('mousemove', event => {
      if (drag) { event.preventDefault(); dragAt(event.clientX, event.clientY); }
      else if (pending && Math.hypot(event.clientX - pending.x, event.clientY - pending.y) > 10) clearPending();
    }, options);
    document.addEventListener('mouseup', () => { if (drag) finish(); else clearPending(); }, options);
    grid.addEventListener('keydown', event => {
      if (!editing || !event.altKey || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key) || busy) return;
      const item = event.target.closest('.resource'); if (!item) return;
      event.preventDefault();
      const ids = currentOrder(), from = ids.indexOf(item.dataset.resourceId);
      const cols = layout === 'four' ? 4 : layout === 'two' ? 2 : 1;
      const step = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : event.key === 'ArrowUp' ? -cols : cols;
      const target = ids[from + step]; if (!target) return;
      const rect = item.getBoundingClientRect();
      startDrag(item, rect.left + rect.width / 2, rect.top + rect.height / 2);
      const next = moveFavorite(ids, item.dataset.resourceId, target);
      for (const id of next) grid.append([...grid.children].find(el => el.dataset.resourceId === id));
      finish();
    }, options);
  }
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && editing) { finish(true); setEditing(false); } }, options);
  window.addEventListener('blur', () => finish(true), options);
  return () => { destroyed = true; clearPending(); finish(true); abort.abort(); };
}
