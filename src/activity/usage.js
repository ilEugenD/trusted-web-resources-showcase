import { validId } from '../registry/validate.js';

export const FAVORITE_OPEN_THRESHOLD = 6;

export function normalizeActivity(value) {
  const entries = value?.counts instanceof Map ? value.counts : [];
  return {
    enabled: value?.enabled !== false,
    counts: new Map([...entries].filter(([id, count]) =>
      validId(id) && Number.isSafeInteger(count) && count > 0))
  };
}

export function applyResourceOpen(value, currentIds, id) {
  if (!validId(id)) throw new Error('Некорректный ресурс');
  const activity = normalizeActivity(value);
  const ids = [...new Set(currentIds)];
  if (!activity.enabled) return { activity, ids, added: false };
  const count = Math.min((activity.counts.get(id) ?? 0) + 1, Number.MAX_SAFE_INTEGER);
  activity.counts.set(id, count);
  // Add on crossing the threshold, so removing a favorite remains the user's choice.
  const added = count === FAVORITE_OPEN_THRESHOLD && !ids.includes(id);
  if (added) ids.push(id);
  return { activity, ids, added };
}

export function rankFavoriteResources(resources, value) {
  const activity = normalizeActivity(value);
  if (!activity.enabled) return resources;
  // Stable ties preserve the independently stored manual order.
  return resources.map((resource, index) => ({ resource, index }))
    .sort((a, b) => (activity.counts.get(b.resource.id) ?? 0) -
      (activity.counts.get(a.resource.id) ?? 0) || a.index - b.index)
    .map(item => item.resource);
}
