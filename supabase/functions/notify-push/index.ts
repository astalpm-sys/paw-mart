// Paw Mart · notify-push
// Manda al teléfono o computador los avisos de la campanita, a quien los activó en ese equipo.
// No recibe datos: cualquier llamada solo hace que revise la cola (private.push_claim_batch).
// Secretos: PUSH_PUBLIC_KEY y PUSH_PRIVATE_KEY (claves propias de Paw Mart). SUPABASE_DB_URL viene incluido.
import postgres from 'npm:postgres@3.4.5';
import webpush from 'npm:web-push@3.6.7';

type Device = { id: string; endpoint: string; p256dh: string; auth: string };
type Notice = { title: string; body: string | null; link: string | null; tag: string; unread: number; devices: Device[] };

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: true });
  const pub = Deno.env.get('PUSH_PUBLIC_KEY'), priv = Deno.env.get('PUSH_PRIVATE_KEY'), dbUrl = Deno.env.get('SUPABASE_DB_URL');
  if (!pub || !priv || !dbUrl) return json({ error: 'Faltan las claves de avisos.' }, 503);
  const sql = postgres(dbUrl, { prepare: false, max: 1 });
  let sent = 0;
  try {
    const rows = await sql`select private.push_claim_batch(20) as batch`;
    for (const n of (rows[0]?.batch ?? []) as Notice[]) {
      const payload = JSON.stringify({ title: n.title, body: n.body ?? '', link: n.link ?? '', tag: n.tag, unread: n.unread });
      for (const d of n.devices ?? []) {
        try {
          const r = webpush.generateRequestDetails({ endpoint: d.endpoint, keys: { p256dh: d.p256dh, auth: d.auth } }, payload,
            { vapidDetails: { subject: 'https://pawmart.cl', publicKey: pub, privateKey: priv }, TTL: 3600, urgency: 'high' });
          const res = await fetch(r.endpoint, { method: 'POST', headers: r.headers as Record<string, string>, body: r.body, redirect: 'error' });
          if (res.ok) sent++;
          else if (res.status === 404 || res.status === 410) await sql`select private.push_gone(${d.id})`; // ese equipo ya no los recibe
          else console.error('notify-push', res.status);
        } catch (e) { console.error('notify-push', (e as Error).message); }
      }
    }
    return json({ sent });
  } catch (e) {
    console.error('notify-push', (e as Error).message);
    return json({ error: 'No se pudo revisar la cola.', sent }, 500);
  } finally {
    await sql.end({ timeout: 5 });
  }
});
