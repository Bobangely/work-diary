// WDSync — pure decisions for multi-machine file sync.
const WDSync = (() => {
  const changed = (fileModified, lastKnown) => lastKnown != null && fileModified > lastKnown;
  function decideOnFocus({ fileModified, lastKnown, dirty }) {
    if (!changed(fileModified, lastKnown)) return 'none';
    return dirty ? 'ask' : 'reload';
  }
  function decideBeforeWrite({ fileModified, lastKnown }) {
    return changed(fileModified, lastKnown) ? 'ask' : 'write';
  }
  function pruneBackups(dates, keep = 14) {
    const sorted = dates.slice().sort();
    return sorted.slice(0, Math.max(0, sorted.length - keep));
  }
  // Serialises writes and only clears "dirty" when nothing changed while the write was in flight.
  function createSaver(write) {
    let version = 0, savedVersion = 0, inFlight = null;
    const isDirty = () => version !== savedVersion;
    async function flush(getData) {
      if (inFlight) { await inFlight; return flush(getData); }
      if (!isDirty()) return { ok: true };
      const v = version;
      inFlight = (async () => write(getData()))();
      let res;
      try { res = await inFlight; } finally { inFlight = null; }
      if (res && res.ok && savedVersion < v) savedVersion = v;
      return res;
    }
    return { changed: () => { version++; }, flush, isDirty, markSaved: () => { savedVersion = version; } };
  }
  // a day's backup is taken the first time the file opens that day, so a bad file pushed from the other machine later cannot replace it
  function shouldSnapshot(keys, today) { return !keys.includes(today); }
  // after midnight, a page still showing yesterday-as-today moves to the new day; a page showing some other day stays put
  function rollDay(selected, prevToday, nowToday) { return selected === prevToday && prevToday !== nowToday ? nowToday : selected; }
  return { decideOnFocus, decideBeforeWrite, pruneBackups, createSaver, shouldSnapshot, rollDay };
})();
if (typeof module !== 'undefined') module.exports = WDSync;
