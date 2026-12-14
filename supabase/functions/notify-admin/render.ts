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
};

export const ADMIN_URL = 'https://pawmart.cl/admin/';

function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function renderEmail(m: AdminMail): { html: string; text: string } {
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
