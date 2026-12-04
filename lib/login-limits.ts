/**
 * Login throttling rules. The tight limit is per phone+IP, so one attacker
 * cannot lock a real user out from a different network. Looser per-phone and
 * per-IP ceilings still slow distributed guessing and credential stuffing.
 */
export const LOGIN_WINDOW_SECONDS = 900;
export function loginRateLimits(phone: string, ip: string) {
  return [
    { key: `login:pair:${phone}:${ip}`, limit: 8 },
    { key: `login:phone:${phone}`, limit: 40 },
    { key: `login:ip:${ip}`, limit: 60 },
  ] as const;
}
