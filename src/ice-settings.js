const KEY = 'verdant-uo/turn/1';
const DEFAULT_STUN = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

export function configureRelay(url, username, credential) {
  if (!url) {
    sessionStorage.removeItem(KEY);
    return;
  }
  if (
    !/^turns?:[^\s/@?#]+(?::\d{1,5})?(?:\?transport=(?:udp|tcp))?$/i.test(url) ||
    url.length > 512 ||
    !username ||
    username.length > 512 ||
    !credential ||
    credential.length > 2048
  ) {
    throw new Error('Enter a TURN URL, user name and credential from your provider.');
  }
  sessionStorage.setItem(KEY, JSON.stringify({ urls: url, username, credential }));
}
export function readRelay() {
  try {
    return JSON.parse(sessionStorage.getItem(KEY));
  } catch {
    return null;
  }
}
export function configuredIce() {
  const relay = readRelay();
  return relay ? [...DEFAULT_STUN, relay] : undefined;
}
