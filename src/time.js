// Time of day in Dhaka: same model as the GitHub profile banner (github-profile/assets/make_assets.py).
export const LAT = 23.81;
export const LON = 90.41;
const DHAKA_OFFSET_H = 6; // no DST in Bangladesh

/** Current Dhaka wall-clock time as { date (UTC-based Date for the day), hours (float) }. */
export function dhakaNow(now = new Date()) {
  const ms = now.getTime() + DHAKA_OFFSET_H * 3600e3;
  const d = new Date(ms);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth(), day: d.getUTCDate(),
           hours: d.getUTCHours() + d.getUTCMinutes() / 60 + d.getUTCSeconds() / 3600 };
}

function dayOfYear(y, m, d) {
  return Math.round((Date.UTC(y, m, d) - Date.UTC(y, 0, 0)) / 864e5);
}

/** Approximate sunrise and sunset in Dhaka local hours (within ~15 minutes). */
export function sunTimes(y, m, d) {
  const decl = (-23.44 * Math.cos((2 * Math.PI * (dayOfYear(y, m, d) + 10)) / 365) * Math.PI) / 180;
  const half = (Math.acos(-Math.tan((LAT * Math.PI) / 180) * Math.tan(decl)) * 180) / Math.PI / 15;
  const noon = 12 + ((90 - LON) * 4) / 60;
  return { rise: noon - half, set: noon + half, decl };
}

/** Sun arc position p (0..1, null at night), elevation (-1 night .. 0 horizon .. 1 high), phase name. */
export function skyState(y, m, d, t) {
  const { rise, set, decl } = sunTimes(y, m, d);
  const noon = (rise + set) / 2;
  let p = null;
  let elev;
  if (t >= rise && t <= set) {
    p = (t - rise) / (set - rise);
    elev = Math.sin(Math.PI * p);
  } else {
    const gap = Math.min((((rise - t) % 24) + 24) % 24, (((t - set) % 24) + 24) % 24);
    elev = -Math.min(gap / 1.25, 1);
  }
  let phase;
  if (elev < -0.6) phase = 'night';
  else if (elev < 0.3) phase = t < noon ? 'sunrise' : 'sunset';
  else phase = t < noon - 1.5 ? 'morning' : t < noon + 1.5 ? 'noon' : 'afternoon';
  // night progress 0..1 from sunset to sunrise, for the moon's arc
  const nightLen = 24 - (set - rise);
  const q = p === null ? ((((t - set) % 24) + 24) % 24) / nightLen : null;
  const maxElev = ((90 - LAT) * Math.PI) / 180 + decl; // noon altitude of the sun
  return { p, q, elev, phase, morning: t < noon, maxElev };
}

/** 0 = new moon, 0.5 = full (mean synodic month from the 2000-01-06 18:14 UTC new moon). */
export function moonPhase(now = new Date()) {
  const ref = Date.UTC(2000, 0, 6, 18, 14);
  return ((((now.getTime() - ref) / 864e5 / 29.530588853) % 1) + 1) % 1;
}

/** Direction of a body moving along an arc from east (+x) through the south sky (+z) to west (-x). */
export function arcDirection(s, maxElev) {
  const th = Math.PI * s;
  const x = Math.cos(th);
  const r = Math.sin(th);
  return [x, r * Math.sin(maxElev), r * Math.cos(maxElev)];
}

export function fmtHours(t) {
  const h = Math.floor(t) % 24;
  const mm = Math.floor((t - Math.floor(t)) * 60);
  return `${String(h).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
}
