import { supabase, API_BASE } from './auth.js';

const rows = new Map();
const recentRequests = [];
const runtimeErrors = [];
const safeMessage = value => String(value || 'Erreur inconnue').replace(/https?:\/\/[^\s]+/g, '[URL]').slice(0, 240);
const pathOf = value => { try { const u = new URL(value, location.href); return u.origin === location.origin ? u.pathname : u.host + u.pathname; } catch { return 'requête'; } };
function record(id, label, status, detail) {
  rows.set(id, { label, status, detail: safeMessage(detail), time: new Date().toLocaleTimeString() });
  render();
}
const originalFetch = window.fetch.bind(window);
window.fetch = async (...args) => {
  const target = args[0] instanceof Request ? args[0].url : args[0];
  const started = Date.now();
  try {
    const response = await originalFetch(...args);
    recentRequests.unshift({ path: pathOf(target), status: response.status, ms: Date.now() - started });
    recentRequests.splice(12);
    return response;
  } catch (error) {
    recentRequests.unshift({ path: pathOf(target), status: 'ÉCHEC', ms: Date.now() - started, error: safeMessage(error.message) });
    recentRequests.splice(12);
    throw error;
  }
};
window.addEventListener('error', event => {
  runtimeErrors.unshift({ type: 'JavaScript', message: safeMessage(event.message), source: pathOf(event.filename || location.href), line: event.lineno || '—', time: new Date().toLocaleTimeString() });
  runtimeErrors.splice(0, 12);
});
window.addEventListener('unhandledrejection', event => {
  runtimeErrors.unshift({ type: 'Promesse', message: safeMessage(event.reason?.message || event.reason), source: 'runtime', line: '—', time: new Date().toLocaleTimeString() });
  runtimeErrors.splice(0, 12);
});

const style = document.createElement('style');
style.textContent = `
.diag-launch{display:block;width:100%;margin-top:16px;padding:12px 14px;border:1px solid rgba(139,201,155,.28);border-radius:10px;background:rgba(139,201,155,.07);color:#b8d7c1;font:600 11px inherit;letter-spacing:.08em;cursor:pointer}
.diag-overlay{position:fixed;inset:0;z-index:10000;display:none;overflow:auto;padding:22px;background:rgba(3,9,13,.94);backdrop-filter:blur(16px);color:#e8eee9;font-family:inherit}
.diag-overlay.open{display:block}.diag-shell{width:min(1100px,100%);margin:20px auto;padding:24px;border:1px solid rgba(139,201,155,.2);border-radius:18px;background:#0c191d;box-shadow:0 24px 90px #0008}
.diag-head{display:flex;justify-content:space-between;align-items:flex-start;gap:16px}.diag-head h2{margin:6px 0;font-size:26px}.diag-sub{color:#91a49c;font-size:13px}.diag-actions{display:flex;gap:8px;flex-wrap:wrap;margin:20px 0}
.diag-actions button{padding:10px 14px;border:1px solid #38514b;border-radius:8px;background:#172a2b;color:#e5eee8;cursor:pointer}.diag-table-wrap{overflow:auto;border:1px solid #263c39;border-radius:12px}
.diag-table{width:100%;border-collapse:collapse;font-size:12px}.diag-table th,.diag-table td{padding:12px;text-align:left;border-bottom:1px solid #243a36;vertical-align:top}.diag-table th{color:#9fb2a8;font-size:10px;letter-spacing:.08em}.diag-table td:nth-child(2){white-space:nowrap;font-weight:700}.diag-ok{color:#8bd1a0}.diag-warn{color:#e7c27e}.diag-bad{color:#f08d82}.diag-detail{color:#a9b9b0;overflow-wrap:anywhere}.diag-section{margin:22px 0 10px;font-size:13px;letter-spacing:.1em;color:#d9bd8d}.diag-foot{margin-top:14px;color:#83968e;font-size:11px;line-height:1.6}.diag-close{font-size:20px!important;padding:6px 12px!important}.diag-report{white-space:pre-wrap;max-height:200px;overflow:auto;padding:12px;background:#071114;border-radius:8px;color:#b8c9c0;font-size:11px}
@media(max-width:600px){.diag-overlay{padding:8px}.diag-shell{padding:16px;margin:8px auto}.diag-head h2{font-size:21px}.diag-table{min-width:600px}}
`;
document.head.append(style);
const launch = document.createElement('button');
launch.className = 'diag-launch';
launch.type = 'button';
launch.textContent = 'DIAGNOSTIC TECHNIQUE · VOIR LES ERREURS';
document.querySelector('.auth-links')?.after(launch);
const overlay = document.createElement('section');
overlay.className = 'diag-overlay';
overlay.innerHTML = `<div class="diag-shell"><div class="diag-head"><div><div class="eyebrow">OUTILS DE DIAGNOSTIC · CHAPEAU DE PAILLE</div><h2>État de la connexion</h2><p class="diag-sub">Tests exécutés depuis ce navigateur. Les secrets et mots de passe ne sont jamais affichés.</p></div><button class="diag-actions diag-close" type="button" aria-label="Fermer">×</button></div><div class="diag-actions"><button type="button" data-run>↻ Relancer les tests</button><button type="button" data-copy>Copier le rapport</button></div><div class="diag-table-wrap"><table class="diag-table"><thead><tr><th>CONTRÔLE</th><th>ÉTAT</th><th>DÉTAIL / ERREUR</th><th>HEURE</th></tr></thead><tbody data-rows></tbody></table></div><h3 class="diag-section">REQUÊTES RÉCENTES</h3><div class="diag-table-wrap"><table class="diag-table"><thead><tr><th>DESTINATION</th><th>HTTP</th><th>DURÉE</th><th>DÉTAIL</th></tr></thead><tbody data-requests></tbody></table></div><h3 class="diag-section">ERREURS JAVASCRIPT</h3><div class="diag-table-wrap"><table class="diag-table"><thead><tr><th>TYPE</th><th>MESSAGE</th><th>SOURCE</th><th>HEURE</th></tr></thead><tbody data-errors></tbody></table></div><p class="diag-foot">Une réponse HTTP 401 sur /api/me sans session est normale : elle confirme que l'API répond et protège la route. Une erreur CORS ou « Failed to fetch » indique généralement un problème d'autorisation d'origine ou de réseau.</p><pre class="diag-report" data-report hidden></pre></div>`;
document.body.append(overlay);
const tbody = overlay.querySelector('[data-rows]');
function render() {
  tbody.innerHTML = [...rows.values()].map(row => {
    const cls = row.status === 'OK' ? 'diag-ok' : row.status === 'À VÉRIFIER' ? 'diag-warn' : 'diag-bad';
    return `<tr><td>${escapeHtml(row.label)}</td><td class="${cls}">${escapeHtml(row.status)}</td><td class="diag-detail">${escapeHtml(row.detail)}</td><td>${escapeHtml(row.time)}</td></tr>`;
  }).join('');
  overlay.querySelector('[data-requests]').innerHTML = recentRequests.map(r => `<tr><td>${escapeHtml(r.path)}</td><td>${escapeHtml(r.status)}</td><td>${r.ms} ms</td><td class="diag-detail">${escapeHtml(r.error || '')}</td></tr>`).join('') || '<tr><td colspan="4">Aucune requête enregistrée pour le moment.</td></tr>';
  overlay.querySelector('[data-errors]').innerHTML = runtimeErrors.map(e => `<tr><td>${escapeHtml(e.type)}</td><td class="diag-detail">${escapeHtml(e.message)}</td><td>${escapeHtml(e.source + ':' + e.line)}</td><td>${escapeHtml(e.time)}</td></tr>`).join('') || '<tr><td colspan="4">Aucune erreur JavaScript capturée.</td></tr>';
}
function escapeHtml(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
launch.addEventListener('click', () => { overlay.classList.add('open'); runTests(); });
overlay.querySelector('.diag-close').addEventListener('click', () => overlay.classList.remove('open'));
overlay.querySelector('[data-run]').addEventListener('click', runTests);
overlay.querySelector('[data-copy]').addEventListener('click', async () => {
  const report = buildReport();
  try { await navigator.clipboard.writeText(report); overlay.querySelector('[data-copy]').textContent = 'Rapport copié ✓'; }
  catch { const pre = overlay.querySelector('[data-report]'); pre.hidden = false; pre.textContent = report; }
});
function buildReport() {
  return ['DIAGNOSTIC CHAPEAU DE PAILLE', 'URL: '+location.href, 'Navigateur: '+navigator.userAgent, 'Date: '+new Date().toISOString(), '', 'CONTRÔLES', ...[...rows.values()].map(r => `${r.label} | ${r.status} | ${r.detail} | ${r.time}`), '', 'REQUÊTES', ...recentRequests.map(r => `${r.path} | ${r.status} | ${r.ms}ms | ${r.error || ''}`), '', 'ERREURS JS', ...runtimeErrors.map(e => `${e.type} | ${e.message} | ${e.source}:${e.line}`)].join('\n');
}
async function runTests() {
  rows.clear();
  record('site','Chargement du module de diagnostic','OK','Le JavaScript du diagnostic est exécuté.');
  record('browser','Navigateur et interface','OK',navigator.userAgent);
  record('webgl','Rendu 3D','À VÉRIFIER',document.querySelector('#scene canvas') ? 'Canvas 3D présent.' : 'Canvas 3D pas encore détecté (ou WebGL indisponible).');
  record('runtime','Erreurs JavaScript','OK',runtimeErrors.length ? runtimeErrors.length+' erreur(s) capturée(s).' : 'Aucune erreur capturée jusqu’ici.');
  try {
    const auth = await supabase.auth.getSession();
    if (auth?.error) record('supabase','Supabase Auth / session','À VÉRIFIER',auth.error.message || 'Session absente ou non récupérable.');
    else if (auth?.data?.session?.access_token) record('supabase','Supabase Auth / session','OK','Session active ; jeton obtenu (valeur masquée).');
    else record('supabase','Supabase Auth / session','À VÉRIFIER','Aucune session active. C’est normal avant la connexion.');
  } catch (error) { record('supabase','Supabase Auth / session','ERREUR',error.message); }
  try {
    const response = await fetch(API_BASE + '/health', { method:'GET', cache:'no-store' });
    record('api-health','API backend · /health',response.ok?'OK':'ERREUR','HTTP '+response.status+' · '+API_BASE.replace(/^https?:\/\//,''));
  } catch (error) { record('api-health','API backend · /health','ERREUR',error.message+' — vérifier réseau et CORS pour '+pathOf(API_BASE)); }
  try {
    const auth = await supabase.auth.getSession();
    if (auth?.error) throw new Error(auth.error.message || 'Impossible de lire la session Supabase Auth.');
    const token = auth?.data?.session?.access_token;
    const headers = token ? { authorization: 'Bearer ' + token } : {};
    const response = await fetch(API_BASE + '/api/me', { method:'GET', headers, cache:'no-store' });
    if (token && response.ok) {
      const payload = await response.json().catch(() => ({}));
      record('api-auth','Route protégée · /api/me','OK','Jeton Supabase Auth accepté · HTTP '+response.status+' · rôle : '+(payload.user?.role || 'non attribué')+' · statut : '+(payload.user?.status || 'inconnu')+'.');
    } else if (token && response.status === 401) {
      record('api-auth','Route protégée · /api/me','ERREUR','Un jeton a été obtenu mais l’API le refuse (HTTP 401). Vérifier la configuration Supabase Auth/JWKS du backend.');
    } else if (!token && response.status === 401) {
      record('api-auth','Route protégée · /api/me','À VÉRIFIER','Aucune session active : HTTP 401 attendu avant connexion. Relancer après connexion.');
    } else if (response.status === 503) {
      record('api-auth','Route protégée · /api/me','ERREUR','HTTP 503 : authentification serveur non configurée.');
    } else {
      record('api-auth','Route protégée · /api/me',response.ok?'À VÉRIFIER':'ERREUR','HTTP '+response.status+(token?' avec jeton':' sans session')+'.');
    }
  } catch (error) { record('api-auth','Route protégée · /api/me','ERREUR',error.message+' — vérifier CORS, réseau et configuration Supabase Auth.'); }
  record('requests','Journal réseau','OK',recentRequests.length+' requête(s) suivie(s).');
  record('runtime','Erreurs JavaScript','OK',runtimeErrors.length ? runtimeErrors.length+' erreur(s) capturée(s) ; voir le tableau ci-dessous.' : 'Aucune erreur JavaScript capturée.');
}
