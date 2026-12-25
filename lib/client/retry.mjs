/** What to ask again after a failure: a half-written answer at the end is dropped first. */
export function retryList(list) {
  const last = list[list.length - 1];
  const kept = last?.role === "ai" && last.stopped ? list.slice(0, -1) : list;
  return kept[kept.length - 1]?.role === "user" ? kept : null;
}
