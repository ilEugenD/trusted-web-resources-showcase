export const esc=s=>String(s).replace(/[&<>"']/g,c=>({
  '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
}
[c]));

export function renderCards(list, favorites, assetURLs){
  return list.length?'<div class="grid">'+list.map(r=>'<article class="resource" data-resource-id="'+r.id+'"><a class="resource-link" data-url="'+esc(r.url)+'" href="'+esc(r.url)+'"><span class="resource-image"><img loading="lazy" src="'+esc(assetURLs.get(r.icon)??r.icon)+'" alt=""></span><span class="resource-name">'+esc(r.name)+'</span></a><button class="heart" data-favorite="'+r.id+'" aria-label="'+esc((favorites.has(r.id)?'Убрать из избранного: ':'Добавить в избранное: ')+r.name)+'" aria-pressed="'+favorites.has(r.id)+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S2 15 2 8a5 5 0 0 1 10-1A5 5 0 0 1 22 8c0 7-10 13-10 13Z"/></svg></button></article>').join('')+'</div>':'<p class="empty">Здесь пока нет ресурсов.</p>';
}
