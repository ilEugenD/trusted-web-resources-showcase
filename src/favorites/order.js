// Keep hidden/deleted favorite IDs, and preserve concurrent new favorites.
export function mergeFavoriteOrder(currentIds, visibleOrder) {
  const current = [...new Set(currentIds)];
  const allowed = new Set(current);
  const order = [...new Set(visibleOrder)].filter(id => allowed.has(id));
  const moving = new Set(order);
  let index = 0;
  return current.map(id => moving.has(id) ? order[index++] : id);
}

export function moveFavorite(ids, fromId, toId) {
  const result = [...ids];
  const from = result.indexOf(fromId), to = result.indexOf(toId);
  if (from < 0 || to < 0 || from === to) return result;
  result.splice(to, 0, result.splice(from, 1)[0]);
  return result;
}

export function orderedResources(resources, ids) {
  const map = new Map(resources.map(resource => [resource.id, resource]));
  return [...new Set(ids)].map(id => map.get(id)).filter(Boolean);
}
