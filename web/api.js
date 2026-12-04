/** Comunicación segura con el servidor. Nunca se guardan credenciales en localStorage. */
export async function api(path, { method='GET', data, file } = {}) {
  const opts = { method, credentials: 'same-origin', headers: { 'X-Requested-With': 'InvestiGate' } };
  if (data !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(data);
  }
  if (file) {
    const form = new FormData(); form.append('file', file);
    opts.body = form;
  }
  let response;
  try { response = await fetch('/api' + path, opts); }
  catch { throw new Error('No se pudo conectar con el servidor. Verifica que esté iniciado.'); }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 401) document.dispatchEvent(new CustomEvent('auth-expired'));
    throw new Error(typeof body.detail === 'string' ? body.detail : `Error del servidor (${response.status})`);
  }
  return body;
}
export const html = value => String(value ?? '').replace(/[&<>"']/g, x => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
export const formatDate = value => value ? new Date(value.length===10?value+'T12:00:00':value).toLocaleDateString('es-PE',{year:'numeric',month:'short',day:'numeric'}) : '—';
export const classForStatus = value => ({'Aceptada':'ok','Rechazada':'danger','Retirada':'gray','Entrevista':'gold','En revisión':'gold','Enviada':''}[value]||'');
