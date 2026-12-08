// Talking to the Serverless endpoints + a shared clock.

export const tg = (window.Telegram && window.Telegram.WebApp) || null;
export const inTelegram = !!(tg && tg.initData);

const DEV_NAMES = ['Mila', 'Kai', 'Noor', 'Leo', 'Yuki', 'Sasha', 'Ari', 'Zed', 'Nova', 'Rio', 'Ivy', 'Dex'];

function devUser() {
  // Local development only (outside Telegram there is no signed initData).
  // ?dev=Name forces a name; each browser profile gets its own id.
  let u = null;
  try { u = JSON.parse(localStorage.getItem('club.devUser') || 'null'); } catch { /* storage blocked */ }
  if (!u) {
    u = {
      id: 100000 + Math.floor(Math.random() * 900000),
      first_name: DEV_NAMES[Math.floor(Math.random() * DEV_NAMES.length)],
    };
    try { localStorage.setItem('club.devUser', JSON.stringify(u)); } catch { /* ignore */ }
  }
  const forced = new URLSearchParams(location.search).get('dev');
  if (forced) u = { ...u, first_name: forced.slice(0, 20), username: forced.replace(/\W/g, '').slice(0, 20) + '_dev' };
  return u;
}

export function call(name, input = {}) {
  if (inTelegram && tg.Serverless && typeof tg.Serverless.call === 'function') {
    return new Promise((resolve, reject) => {
      tg.Serverless.call(name, input, (err, result) => (err ? reject(err) : resolve(result)));
    });
  }
  // Dev fallback: same request shape the platform uses (POST /api/<name>).
  return fetch('/api/' + name, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Dev-User': encodeURIComponent(JSON.stringify(devUser())),
    },
    body: JSON.stringify(input),
  }).then(async (res) => {
    let body = null;
    try { body = await res.json(); } catch { /* not JSON */ }
    if (!body || !body.ok) {
      const e = new Error((body && body.description) || `HTTP ${res.status}`);
      e.type = body && body.error_type;
      e.status = res.status;
      e.parameters = body && body.parameters;
      throw e;
    }
    return body.result;
  });
}

// Estimates server time from request round trips (keeps the sample with the
// lowest round-trip time, which is the most accurate).
export class Clock {
  constructor() {
    this.offset = Date.now() - performance.now();
    this.samples = [];
    this.synced = false;
  }

  now() { return performance.now() + this.offset; }

  sample(t0, t1, serverT) {
    const rtt = t1 - t0;
    this.samples.push({ rtt, off: serverT - (t0 + t1) / 2 });
    if (this.samples.length > 12) this.samples.shift();
    const best = this.samples.reduce((a, b) => (a.rtt <= b.rtt ? a : b));
    if (!this.synced) {
      this.offset = best.off;
      this.synced = true;
    } else {
      const d = best.off - this.offset;
      this.offset += Math.abs(d) > 1000 ? d : d * 0.3;
    }
  }
}

export async function timedCall(clock, name, input) {
  const t0 = performance.now();
  const result = await call(name, input);
  const t1 = performance.now();
  if (result && typeof result.t === 'number') clock.sample(t0, t1, result.t);
  return result;
}
