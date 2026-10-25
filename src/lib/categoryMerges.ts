// One category per name. Each install seeds its own starter categories, and sync
// brings back the ones from earlier installs, so "Food & drinks" could appear twice. Pure.
import { nameKey } from './parties';

type CategoryLike = { id: string; name: string; direction: string };

/**
 * [merge this, into this] pairs: categories with the same name (ignoring case and
 * punctuation) and the same direction become the one used by the most payments.
 */
export function categoryMerges(list: readonly CategoryLike[], counts: Readonly<Record<string, number>>): [string, string][] {
  const groups = new Map<string, CategoryLike[]>();
  for (const category of list) {
    const key = `${category.direction}|${nameKey(category.name)}`;
    groups.set(key, [...(groups.get(key) ?? []), category]);
  }
  const merges: [string, string][] = [];
  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const target = group.reduce((best, c) => ((counts[c.id] ?? 0) > (counts[best.id] ?? 0) ? c : best));
    for (const c of group) if (c !== target) merges.push([c.id, target.id]);
  }
  return merges;
}
