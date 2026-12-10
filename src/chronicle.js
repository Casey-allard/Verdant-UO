import { DISTRICTS } from './geography.js';

const whole = (n) => Number.isSafeInteger(n) && n >= 0;
const text = (value, max) =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.length <= max &&
  !/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(value);

function counts(value) {
  return (
    value &&
    whole(value.actions) &&
    whole(value.harvests) &&
    whole(value.clears) &&
    value.harvests <= value.actions &&
    value.clears <= value.actions
  );
}

export function validChronicle(value) {
  if (
    !counts(value) ||
    !value.districts ||
    typeof value.districts !== 'object' ||
    Array.isArray(value.districts) ||
    !Array.isArray(value.honors) ||
    value.honors.length > 24 ||
    value.honors.length > value.clears
  )
    return false;
  const totals = { actions: 0, harvests: 0, clears: 0 };
  const entries = Object.entries(value.districts);
  if (entries.length > DISTRICTS * DISTRICTS) return false;
  for (const [district, entry] of entries) {
    const coords = district.split(',').map(Number);
    if (
      coords.length !== 2 ||
      !coords.every((n) => whole(n) && n < DISTRICTS) ||
      coords.join(',') !== district ||
      !counts(entry)
    )
      return false;
    for (const key of Object.keys(totals)) totals[key] += entry[key];
  }
  if (!Object.keys(totals).every((k) => totals[k] === value[k])) return false;
  return value.honors.every(
    (h) =>
      h &&
      text(h.id, 96) &&
      text(h.wave, 80) &&
      text(h.name, 48) &&
      whole(h.at) &&
      typeof h.region === 'string' &&
      Object.hasOwn(value.districts, h.region),
  );
}
