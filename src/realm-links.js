import { SETTLEMENTS } from './map.js';

export function meetingTown(href = location.href) {
  const id = new URL(href).searchParams.get('meet');
  return SETTLEMENTS.find((t) => t.id === id) || null;
}

export function realmLink(path, { town = null, href = location.href } = {}) {
  const here = new URL(href),
    url = new URL(path, here);
  const steward = here.searchParams.get('steward');
  if (steward && /^sha256:[a-f0-9]{64}$/i.test(steward)) url.searchParams.set('steward', steward);
  const meeting = town || meetingTown(href);
  if (SETTLEMENTS.some((t) => t.id === meeting?.id)) url.searchParams.set('meet', meeting.id);
  return url.toString();
}
