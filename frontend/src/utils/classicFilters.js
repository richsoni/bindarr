import { useSyncExternalStore } from 'react';

// Whether the Cards page shows its filters the 1.0 way: every one at once, in a panel
// under the bar (components/cards/ClassicFilters.jsx), instead of the list of filters.
// Kept on this device, like the look (Settings > Look).
const KEY = 'bindarr_classic_filters';
const listeners = new Set();

export function classicFilters() {
  try { return localStorage.getItem(KEY) === '1'; } catch { return false; }
}

export function setClassicFilters(on) {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch { /* private mode: for this visit only */ }
  listeners.forEach(fn => fn());
}

function subscribe(fn) {
  listeners.add(fn);
  const other = (e) => { if (e.key === KEY) fn(); }; // another tab changed it
  window.addEventListener('storage', other);
  return () => { listeners.delete(fn); window.removeEventListener('storage', other); };
}

export function useClassicFilters() {
  return useSyncExternalStore(subscribe, classicFilters, () => false);
}
