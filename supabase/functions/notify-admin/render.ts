// Arma el correo (HTML y texto) de un aviso. Todo lo que viene de la base se escapa.
export type AdminMail = {
  id: number;
  attempt: number;
  to: string;
  subject: string;
  title: string;
  intro: string;
  rows: [string, string][];
  quote: string | null;
  // Correo al postulante a vendedor (desde 2026-12-15) y a veterinarios y clínicas (desde 2027-01-01)
  audience?: 'admin' | 'seller' | 'vet';
  button?: string;
  steps?: [string, string][];
  outro?: string;
  page?: 'vet' | 'horas'; // agenda: panel del veterinario o «Mis horas» del cliente
  link?: string; // agenda: esa hora o ese panel. Abrirlo solo muestra; se responde con los botones de la página
};

export const ADMIN_URL = 'https://pawmart.cl/admin/';
// Abre la tienda con el Portal de vendedores a la vista.
export const SELLER_PORTAL_URL = 'https://pawmart.cl/#vendedores';
// Abre la tienda en «Clínicas y Veterinarios».
export const VET_URL = 'https://pawmart.cl/#veterinarios';
// Abre «Mis horas», para el cliente que pidió una hora.
export const HOURS_URL = 'https://pawmart.cl/#mis-horas';
const LINK = /^#(hora\/(cliente|veterinario|clinica)\/[0-9a-f-]{36}|panel\/(veterinario|clinica))$/;
export const HELP_EMAIL = 'pawmartchile@gmail.com';

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

// Correo al postulante: pasos numerados y botón al Portal de vendedores.
function renderSellerEmail(m: AdminMail): { html: string; text: string } {
  const steps = (m.steps ?? []).map(([t, d], i) =>
    `<tr><td style="vertical-align:top;padding:8px 12px 8px 0"><div style="width:28px;height:28px;border-radius:14px;background:#0f766e;color:#ffffff;font-weight:bold;font-size:15px;line-height:28px;text-align:center">${i + 1}</div></td>` +
    `<td style="vertical-align:top;padding:8px 0"><div style="font-weight:bold;color:#101828;font-size:15px">${esc(t)}</div>` +
    `<div style="color:#344054;font-size:14px;line-height:1.45;margin-top:2px">${esc(d)}</div></td></tr>`).join('');
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<div style="background:#ffffff;border-radius:12px;padding:24px">
<div style="font-size:13px;color:#0f766e;font-weight:bold;margin-bottom:8px">Paw Mart · Portal de vendedores</div>
<h1 style="font-size:20px;margin:0 0 8px;color:#101828">${esc(m.title)}</h1>
<p style="margin:0 0 12px;color:#344054;line-height:1.5">${esc(m.intro)}</p>
<div style="border:2px solid #f59e0b;background:#fffbeb;border-radius:10px;padding:8px 14px">
<table style="border-collapse:collapse">${steps}</table>
</div>
<p style="margin:24px 0 0"><a href="${SELLER_PORTAL_URL}" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:bold">Ir al Portal de vendedores</a></p>
${m.outro ? `<p style="margin:16px 0 0;color:#344054;line-height:1.5">${esc(m.outro)}</p>` : ''}
<p style="margin:12px 0 0;font-size:13px;color:#667085">¿Dudas? Escríbenos a <a href="mailto:${HELP_EMAIL}" style="color:#0f766e">${HELP_EMAIL}</a> o responde este correo.</p>
</div>
<p style="font-size:12px;color:#98a2b3;text-align:center;margin:16px 0 0">Recibes este correo porque se pidió una cuenta de vendedor en Paw Mart con esta dirección. Si no fuiste tú, puedes ignorarlo.</p>
</div></body></html>`;
  const text = [
    m.title, '', m.intro, '',
    ...(m.steps ?? []).map(([t, d], i) => `${i + 1}. ${t}: ${d}`),
    '', `Portal de vendedores: ${SELLER_PORTAL_URL}`,
    ...(m.outro ? ['', m.outro] : []),
    '', `¿Dudas? Escríbenos a ${HELP_EMAIL} o responde este correo.`,
    '', 'Recibes este correo porque se pidió una cuenta de vendedor en Paw Mart con esta dirección. Si no fuiste tú, puedes ignorarlo.',
  ].join('\n');
  return { html, text };
}

// Resultado de la revisión, al veterinario o clínica.
function renderVetEmail(m: AdminMail): { html: string; text: string } {
  const client = m.page === 'horas';
  const url = m.link && LINK.test(m.link) ? `https://pawmart.cl/${m.link}` : client ? HOURS_URL : VET_URL;
  const why = client
    ? 'Recibes este correo porque pediste una hora veterinaria en Paw Mart con esta cuenta. Si no fuiste tú, respóndenos.'
    : 'Recibes este correo porque inscribiste una ficha de veterinario o clínica en Paw Mart con esta dirección. Si no fuiste tú, respóndenos y la revisamos.';
  const rows = (m.rows ?? []).map(([k, v]) =>
    `<tr><td style="padding:5px 12px 5px 0;color:#667085;vertical-align:top;white-space:nowrap">${esc(k)}</td><td style="padding:5px 0;color:#101828">${esc(v)}</td></tr>`).join('');
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<div style="background:#ffffff;border-radius:12px;padding:24px">
<div style="font-size:13px;color:#4b342e;font-weight:bold;margin-bottom:8px">Paw Mart · ${client ? 'Servicios veterinarios' : 'Clínicas y Veterinarios'}</div>
<h1 style="font-size:20px;margin:0 0 8px;color:#101828">${esc(m.title)}</h1>
<p style="margin:0 0 12px;color:#344054;line-height:1.5">${esc(m.intro)}</p>
${rows ? `<table style="border-collapse:collapse;font-size:14px;line-height:1.4">${rows}</table>` : ''}
${m.quote ? `<blockquote style="margin:16px 0;padding:10px 14px;border-left:3px solid #f59e0b;background:#fffbeb;color:#344054;line-height:1.5">${esc(m.quote).replace(/\n/g, '<br>')}</blockquote>` : ''}
${m.outro ? `<p style="margin:12px 0 0;color:#344054;line-height:1.5">${esc(m.outro)}</p>` : ''}
<p style="margin:24px 0 0"><a href="${url}" style="display:inline-block;background:#4b342e;color:#ffffff;text-decoration:none;padding:11px 20px;border-radius:8px;font-weight:bold">${esc(m.button ?? 'Ver mi panel')}</a></p>
<p style="margin:12px 0 0;font-size:13px;color:#667085">¿Dudas? Escríbenos a <a href="mailto:${HELP_EMAIL}" style="color:#4b342e">${HELP_EMAIL}</a> o responde este correo.</p>
</div>
<p style="font-size:12px;color:#98a2b3;text-align:center;margin:16px 0 0">${why}</p>
</div></body></html>`;
  const text = [
    m.title, '', m.intro,
    ...(rows ? ['', ...(m.rows ?? []).map(([k, v]) => `${k}: ${v}`)] : []),
    ...(m.quote ? ['', `«${m.quote}»`] : []),
    ...(m.outro ? ['', m.outro] : []),
    '', `${m.button ?? 'Ver mi panel'}: ${url}`,
    '', `¿Dudas? Escríbenos a ${HELP_EMAIL} o responde este correo.`, '', why,
  ].join('\n');
  return { html, text };
}

export function renderEmail(m: AdminMail): { html: string; text: string } {
  if (m.audience === 'vet') return renderVetEmail(m);
  if (m.audience === 'seller') return renderSellerEmail(m);
  const rows = (m.rows ?? []).map(([k, v]) =>
    `<tr><td style="padding:6px 12px 6px 0;color:#667085;vertical-align:top;white-space:nowrap">${esc(k)}</td>` +
    `<td style="padding:6px 0;color:#101828">${esc(v).replace(/\n/g, '<br>')}</td></tr>`).join('');
  const quote = m.quote
    ? `<blockquote style="margin:16px 0;padding:10px 14px;border-left:3px solid #f59e0b;background:#fffbeb;color:#344054">${esc(m.quote).replace(/\n/g, '<br>')}</blockquote>`
    : '';
  const html = `<!doctype html><html lang="es"><body style="margin:0;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
<div style="max-width:560px;margin:0 auto;padding:24px 16px">
<div style="background:#ffffff;border-radius:12px;padding:24px">
<div style="font-size:13px;color:#7c3aed;font-weight:bold;margin-bottom:8px">Paw Mart · Aviso para el administrador</div>
<h1 style="font-size:20px;margin:0 0 8px;color:#101828">${esc(m.title)}</h1>
<p style="margin:0 0 16px;color:#344054;line-height:1.5">${esc(m.intro)}</p>
${rows ? `<table style="border-collapse:collapse;font-size:14px;line-height:1.4">${rows}</table>` : ''}
${quote}
<p style="margin:24px 0 0"><a href="${ADMIN_URL}" style="display:inline-block;background:#7c3aed;color:#ffffff;text-decoration:none;padding:10px 18px;border-radius:8px;font-weight:bold">Abrir el panel</a></p>
<p style="margin:12px 0 0;font-size:13px;color:#667085">Panel de administrador: <a href="${ADMIN_URL}" style="color:#7c3aed">${ADMIN_URL}</a></p>
</div>
<p style="font-size:12px;color:#98a2b3;text-align:center;margin:16px 0 0">Recibes este correo porque administras Paw Mart.</p>
</div></body></html>`;
  const text = [
    m.title, '', m.intro, '',
    ...(m.rows ?? []).map(([k, v]) => `${k}: ${String(v).replace(/\n/g, '\n  ')}`),
    ...(m.quote ? ['', `«${m.quote}»`] : []),
    '', `Panel de administrador: ${ADMIN_URL}`,
  ].join('\n');
  return { html, text };
}
