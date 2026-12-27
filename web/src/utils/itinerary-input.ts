import type { ClipboardEvent } from 'react';

export const dayPrefix = /^(?:d(?:ay)?\s*(\d+)|第\s*(\d+)\s*[天日])\s*[:.、]?\s*/i;
export const separator = /\s*(?:->|=>|→|⇒|[>—–,、\t]|到|至|\s+to\s+)\s*/i;
export function looksLikeItinerary(text: string) {
  const value = text.normalize('NFKC').trim();
  return /[\n;]/.test(value) || dayPrefix.test(value) || value.split(separator).length >= 3;
}

// A single-line search field strips newlines. Keep them until the user
// confirms the suggestion, without submitting the search on paste.
export function preserveTripRows(event: ClipboardEvent<HTMLInputElement>, change: (value: string) => void) {
  const pasted = event.clipboardData.getData('text/plain').trim();
  if (!/[\r\n]/.test(pasted)) return;
  event.preventDefault();
  const el = event.currentTarget;
  const start = el.selectionStart ?? el.value.length;
  const end = el.selectionEnd ?? start;
  change(el.value.slice(0, start) + pasted.replace(/\r?\n|\r/g, '；') + el.value.slice(end));
}
