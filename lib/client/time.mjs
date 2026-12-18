// Small helpers for times shown on screen.

/** "in 5 h 12 min", "in 40 min", "in a moment". */
export function untilText(target, now = Date.now()) {
  const minutes = Math.max(0, Math.round((target - now) / 60000));
  if (minutes < 1) return "in a moment";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `in ${rest} min`;
  return rest ? `in ${hours} h ${rest} min` : `in ${hours} h`;
}

/** Groups a list by how long ago each item changed. */
export function groupByAge(items, now = Date.now()) {
  const startOfToday = new Date(now).setHours(0, 0, 0, 0);
  const day = 24 * 60 * 60 * 1000;
  const groups = [
    { label: "Today", items: [] },
    { label: "Yesterday", items: [] },
    { label: "Last 7 days", items: [] },
    { label: "Older", items: [] },
  ];
  for (const item of items) {
    const at = item.updatedAt || 0;
    const index = at >= startOfToday ? 0 : at >= startOfToday - day ? 1 : at >= startOfToday - 7 * day ? 2 : 3;
    groups[index].items.push(item);
  }
  return groups.filter((group) => group.items.length);
}
