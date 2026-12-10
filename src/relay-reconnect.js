// Upstream connect() rotates the signing session and closes every RTC channel.
// Reopen only the subscription socket after a provider outage. Its upstream
// handlers retain the original session fence, bounded reassembler and verifier.
export function retainStitchSubscription(mesh, unavailable) {
  const initial = mesh.ws;
  if (!initial) return () => {};
  const { url, onmessage: receive, onopen: opened } = initial;
  let active = initial;
  let timer;
  let delay = 1000;
  let stopped = false;
  function schedule() {
    if (stopped || timer) return;
    unavailable();
    timer = setTimeout(() => {
      timer = null;
      if (stopped || mesh.closed) return;
      try {
        mesh.admission.reserve('refresh', { requests: 1 });
        const next = new WebSocket(url);
        if (active) {
          // Fence the old provider before closing it so a delayed event cannot
          // modify the new socket's status or schedule a second attempt.
          active.onopen = active.onmessage = active.onerror = active.onclose = null;
          active.close();
        }
        active = mesh.ws = next;
        next.onopen = opened;
        next.onmessage = receive;
        watch(next);
      } catch {
        schedule();
      }
    }, delay);
    delay = Math.min(30000, delay * 2);
  }
  function watch(socket) {
    socket.addEventListener('open', () => {
      if (socket === active) delay = 1000;
    });
    const lost = () => {
      if (socket === active) schedule();
    };
    socket.onerror = socket.onclose = lost;
  }
  watch(initial);
  return () => {
    stopped = true;
    clearTimeout(timer);
  };
}
