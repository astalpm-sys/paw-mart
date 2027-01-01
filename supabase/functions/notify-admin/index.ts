// Paw Mart · notify-admin
// Envía los avisos que la base dejó en private.admin_email_outbox: al administrador
// y, desde 2026-12-15, al postulante a vendedor con el paso que le falta.
// No recibe datos: cualquier llamada solo hace que revise la cola. El destinatario
// lo pone la base (private.admin_email_settings para el administrador, la cuenta
// del postulante para su correo), nunca la petición.
// Secretos: RESEND_API_KEY (lo guarda el dueño en Supabase). SUPABASE_DB_URL viene
// incluido en todas las Edge Functions.
import postgres from 'npm:postgres@3.4.5';
import { renderEmail, type AdminMail } from './render.ts';

const FROM = 'Paw Mart <avisos@pawmart.cl>';
const BATCH = 10;
// Las respuestas del postulante llegan al correo de ayuda de Paw Mart.
const SELLER_REPLY_TO = 'pawmartchile@gmail.com';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

async function sendOne(apiKey: string, mail: AdminMail): Promise<{ ok: boolean; id?: string; error?: string }> {
  const { html, text } = renderEmail(mail);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `pawmart-admin-${mail.id}-${mail.attempt}`,
      },
      body: JSON.stringify({
        from: FROM, to: [mail.to], subject: mail.subject, html, text,
        ...(mail.audience === 'seller' || mail.audience === 'vet' ? { reply_to: SELLER_REPLY_TO } : {}),
      }),
    });
    const data = await res.json().catch(() => ({}));
    if (res.ok && data?.id) return { ok: true, id: String(data.id) };
    return { ok: false, error: `Resend ${res.status}: ${data?.message ?? data?.name ?? 'sin detalle'}` };
  } catch (e) {
    return { ok: false, error: `Resend no respondió: ${(e as Error).message}` };
  }
}

Deno.serve(async (req) => {
  if (req.method !== 'POST') return json({ ok: true });
  const apiKey = Deno.env.get('RESEND_API_KEY');
  const dbUrl = Deno.env.get('SUPABASE_DB_URL');
  // Sin clave, los avisos quedan en la cola para el próximo intento.
  if (!apiKey) return json({ error: 'Falta el secreto RESEND_API_KEY.' }, 503);
  if (!dbUrl) return json({ error: 'Falta SUPABASE_DB_URL.' }, 500);

  const sql = postgres(dbUrl, { prepare: false, max: 1 });
  let processed = 0, sent = 0;
  try {
    const rows = await sql`select private.admin_email_claim_batch(${BATCH}) as batch`;
    const batch = (rows[0]?.batch ?? []) as AdminMail[];
    for (const mail of batch) {
      if (processed > 0) await new Promise((r) => setTimeout(r, 600)); // Resend: máx. 2 por segundo
      const r = await sendOne(apiKey, mail);
      await sql`select private.admin_email_mark(${mail.id}, ${r.ok}, ${r.id ?? null}, ${r.error ?? null})`;
      processed++;
      if (r.ok) sent++;
    }
    return json({ processed, sent });
  } catch (e) {
    console.error('notify-admin', (e as Error).message);
    return json({ error: 'No se pudo revisar la cola.', processed, sent }, 500);
  } finally {
    await sql.end({ timeout: 5 });
  }
});
