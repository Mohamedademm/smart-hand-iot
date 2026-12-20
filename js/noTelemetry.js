// MediaPipe envoie des journaux d'usage à Google (odml.pa.googleapis.com). La CSP les bloque déjà ; ce filtre les
// court-circuite avant le réseau pour éviter l'erreur rouge dans la console. Aucune autre requête n'est touchée.
const BLOCKED_HOSTS = ['odml.pa.googleapis.com'];

export function isTelemetryUrl(input) {
  try {
    const url = new URL(typeof input === 'string' ? input : input?.url ?? String(input), 'https://example.invalid');
    return BLOCKED_HOSTS.includes(url.hostname);
  } catch { return false; }
}

export function installNoTelemetry(target = globalThis) {
  if (!target.fetch || target.fetch.__noTelemetry) return false;
  const original = target.fetch.bind(target);
  const wrapped = (input, init) => (isTelemetryUrl(input)
    ? Promise.resolve(new Response(null, { status: 204 }))
    : original(input, init));
  wrapped.__noTelemetry = true;
  target.fetch = wrapped;
  return true;
}

installNoTelemetry();
