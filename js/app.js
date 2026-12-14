const LOCAL_VERSION = '1.0.1';
const WA_PHONE = '393201667156';
const SESSION_KEY = 'giancani_pwa_venditore_v1';

let deferredInstallPrompt = null;
let currentProperty = null;
let pendingSwReg = null;

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatMetriQuadri(s) {
  const txt = String(s || '').trim().replace(/\b(mq\.?|m²|m2)\b/gi, 'metri quadri');
  return txt.replace(/\s+/g, ' ').trim();
}

async function checkAppVersion(manual) {
  const badge = document.getElementById('appVersionBadge');
  const box = document.getElementById('versionInfoBox');
  const banner = document.getElementById('updateBanner');
  const bannerTxt = document.getElementById('updateBannerText');
  if (badge) badge.textContent = `v${LOCAL_VERSION}`;

  try {
    const resp = await fetch(`./version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (!resp.ok) return;
    const info = await resp.json();
    const remoteVer = String(info.version || LOCAL_VERSION).trim();
    const buildDate = String(info.buildDate || '').trim();
    const notes = String(info.changelog || '').trim();

    if (badge) badge.textContent = `v${remoteVer}`;
    if (box) {
      box.innerHTML =
        `Versione installata: <strong>v${LOCAL_VERSION}</strong><br>` +
        `Versione online pubblicata: <strong>v${esc(remoteVer)}</strong>` +
        (buildDate ? ` (${esc(buildDate)})` : '') +
        (notes ? `<div style="margin-top:6px; color:#cbd5e1;">📋 ${esc(notes)}</div>` : '');
    }

    if (remoteVer !== LOCAL_VERSION) {
      if (bannerTxt) bannerTxt.textContent = `🚀 Aggiornamento v${remoteVer} disponibile!`;
      if (banner) banner.style.display = 'flex';
    } else if (manual) {
      if (bannerTxt) bannerTxt.textContent = `✅ App già aggiornata alla v${LOCAL_VERSION}`;
      if (banner) banner.style.display = 'flex';
      setTimeout(() => { if (banner) banner.style.display = 'none'; }, 2600);
    }
  } catch (e) {
    if (box) box.innerHTML = `Versione installata: <strong>v${LOCAL_VERSION}</strong> (modalità offline)`;
  }
}

async function applyAppUpdate() {
  try {
    if (pendingSwReg) await pendingSwReg.update();
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (e) {}
  window.location.reload();
}

window.addEventListener('beforeinstallprompt', (event) => {
  event.preventDefault();
  deferredInstallPrompt = event;
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  const banner = document.getElementById('installBanner');
  if (!isStandalone && banner) banner.style.display = 'flex';
});

async function triggerInstallPrompt() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    try { await deferredInstallPrompt.userChoice; } catch (e) {}
    deferredInstallPrompt = null;
    const banner = document.getElementById('installBanner');
    if (banner) banner.style.display = 'none';
    return;
  }
  const guide = document.getElementById('iosGuideBox');
  const txt = document.getElementById('iosGuideText');
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua);
  if (txt) {
    txt.innerHTML = isIos
      ? '🍏 <strong>Su iPhone (2 secondi):</strong> tocca <strong>Condividi</strong> (⬆️ in basso) e poi <strong>"Aggiungi alla schermata Home"</strong>.'
      : '🤖 <strong>Su Android:</strong> tocca il menu <strong>⋮</strong> del browser in alto a destra e seleziona <strong>"Installa app"</strong> o <strong>"Aggiungi a schermata Home"</strong>.';
  }
  if (guide) guide.style.display = 'flex';
}

function detectIosInstallGuide() {
  const ua = navigator.userAgent || '';
  const isIos = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
  const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone;
  const banner = document.getElementById('installBanner');
  if (isStandalone && banner) banner.style.display = 'none';
  const iosBox = document.getElementById('iosGuideBox');
  if (isIos && !isStandalone && iosBox) {
    iosBox.style.display = 'flex';
  }
}

function fillDemoCredentials() {
  const c = document.getElementById('inpCodice');
  const p = document.getElementById('inpPin');
  if (c) c.value = 'FAV-101';
  if (p) p.value = '2026';
  loginVenditore();
}

async function fetchDataset() {
  const resp = await fetch(`./mock_data.json?t=${Date.now()}`, { cache: 'no-cache' });
  const data = await resp.json();
  if (data && data.apiEndpoint) {
    try {
      const remoteResp = await fetch(data.apiEndpoint, { cache: 'no-store' });
      if (remoteResp.ok) return await remoteResp.json();
    } catch (e) {}
  }
  return data;
}

async function loginVenditore() {
  const codice = (document.getElementById('inpCodice')?.value || '').trim().toUpperCase();
  const pin = (document.getElementById('inpPin')?.value || '').trim();
  const errEl = document.getElementById('loginErr');
  if (errEl) errEl.style.display = 'none';

  if (!codice || !pin) {
    if (errEl) {
      errEl.textContent = 'Inserisci Codice Immobile e PIN.';
      errEl.style.display = 'block';
    }
    return;
  }

  try {
    const dataset = await fetchDataset();
    const rawList = Array.isArray(dataset?.immobili)
      ? dataset.immobili
      : Object.values(dataset?.immobili || {});
    const found = rawList.find(
      (item) => String(item.codice || '').trim().toUpperCase() === codice && String(item.pin || '').trim() === pin
    );

    if (!found) {
      if (errEl) {
        errEl.textContent = 'Codice Immobile o PIN non validi.';
        errEl.style.display = 'block';
      }
      return;
    }

    localStorage.setItem(SESSION_KEY, JSON.stringify({ codice, pin }));
    renderDashboard(found);
  } catch (e) {
    if (errEl) {
      errEl.textContent = 'Impossibile caricare i dati immobile: ' + e.message;
      errEl.style.display = 'block';
    }
  }
}

function logoutVenditore() {
  localStorage.removeItem(SESSION_KEY);
  currentProperty = null;
  const loginView = document.getElementById('loginView');
  const appView = document.getElementById('appView');
  const nav = document.getElementById('bottomNav');
  if (loginView) loginView.style.display = 'block';
  if (appView) appView.style.display = 'none';
  if (nav) nav.style.display = 'none';
  updateWhatsAppLinks('GENERALE');
}

function updateWhatsAppLinks(codice) {
  const msg = encodeURIComponent(
    `Salve Immobiliare Giancani, scrivo dall'Area Venditori in merito all'immobile codice ${codice}.`
  );
  const waUrl = `https://wa.me/${WA_PHONE}?text=${msg}`;
  const fab = document.getElementById('waFloatingBtn');
  const btn = document.getElementById('waContactBtn');
  if (fab) fab.href = waUrl;
  if (btn) btn.href = waUrl;
}

function renderDashboard(imm) {
  currentProperty = imm;
  const loginView = document.getElementById('loginView');
  const appView = document.getElementById('appView');
  const nav = document.getElementById('bottomNav');
  if (loginView) loginView.style.display = 'none';
  if (appView) appView.style.display = 'flex';
  if (nav) nav.style.display = 'grid';

  document.getElementById('propCodeBadge').textContent = `Cod: ${imm.codice}`;
  const photoEl = document.getElementById('propPhoto');
  if (photoEl) {
    photoEl.src = imm.foto || './assets/logo_giancani.png';
    photoEl.onerror = () => { photoEl.src = './assets/logo_giancani.png'; };
  }
  document.getElementById('propTitle').textContent = imm.titolo || 'Immobile in Vendita';
  document.getElementById('propAddress').textContent = imm.indirizzo || '';
  document.getElementById('propPrice').textContent = `💰 ${imm.prezzo || 'Trattativa Riservata'}`;
  document.getElementById('propSurface').textContent = `📐 ${formatMetriQuadri(imm.superficie || '120 metri quadri')}`;

  const fasi = Array.isArray(imm.fasi) && imm.fasi.length
    ? imm.fasi
    : ['Incarico', 'Foto/Video', 'Pubblicazione Portali', 'Visite', 'Proposta', 'Rogito'];
  const curIdx = Math.max(0, Math.min(fasi.length - 1, Number(imm.faseCorrente) || 0));
  document.getElementById('stepsTrack').innerHTML = fasi.map((lbl, idx) => {
    const cls = idx < curIdx ? 'done' : (idx === curIdx ? 'active' : '');
    const icon = idx < curIdx ? '✓' : String(idx + 1);
    return (
      `<div class="step-item">` +
      `<div class="step-dot ${cls}">${icon}</div>` +
      `<span class="step-lbl">${esc(lbl)}</span>` +
      `</div>`
    );
  }).join('');

  const c = imm.contatori || {};
  document.getElementById('cntVisite').textContent = String(c.visiteEffettuate ?? (imm.visite || []).length);
  document.getElementById('cntRichieste').textContent = String(c.richiesteRicevute ?? 0);
  document.getElementById('cntPortali').textContent = String(c.portaliAttivi ?? 8);

  const visite = Array.isArray(imm.visite) ? imm.visite : [];
  document.getElementById('visitsList').innerHTML = visite.length
    ? visite.map((v) => (
      `<div class="visit-item">` +
      `<div class="visit-top"><span>📅 ${esc(v.data)}${v.ora ? ' • ' + esc(v.ora) : ''}</span>` +
      `<span class="visit-badge">${esc(v.esito || 'Visita svolta')}</span></div>` +
      `<div class="muted" style="color:#334155;">${esc(formatMetriQuadri(v.feedback || ''))}</div>` +
      `</div>`
    )).join('')
    : '<p class="muted">Nessuna visita ancora registrata.</p>';

  const docs = Array.isArray(imm.documenti) ? imm.documenti : [];
  document.getElementById('docsList').innerHTML = docs.length
    ? docs.map((d, idx) => (
      `<div class="doc-item">` +
      `<div class="doc-info"><strong>📄 ${esc(d.titolo)}</strong>` +
      `<span>${esc(d.categoria || 'Documento')} • ${esc(d.data || '')} • ${esc(d.formato || 'PDF')}</span></div>` +
      `<button type="button" class="btn-sm" onclick="downloadDoc(${idx})">⬇️ Apri</button>` +
      `</div>`
    )).join('')
    : '<p class="muted">Nessun documento caricato.</p>';

  updateWhatsAppLinks(imm.codice);
}

function downloadDoc(idx) {
  if (!currentProperty || !Array.isArray(currentProperty.documenti)) return;
  const doc = currentProperty.documenti[idx];
  if (!doc) return;
  if (doc.url) {
    window.open(doc.url, '_blank', 'noopener');
    return;
  }
  const content =
    `IMMOBILIARE GIANCANI — SCHEDA DOCUMENTO\n` +
    `Immobile: ${currentProperty.codice} - ${currentProperty.titolo}\n` +
    `Superficie: ${formatMetriQuadri(currentProperty.superficie)}\n` +
    `Documento: ${doc.titolo} (${doc.formato || 'PDF'})\n` +
    `Data: ${doc.data || '-'}\n` +
    `Dettagli: ${formatMetriQuadri(doc.descrizione || '')}\n\n` +
    `— Immobiliare Giancani (Tel/WhatsApp: +39 3201667156)\n`;
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const blobUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = `${currentProperty.codice}_${doc.id || 'documento'}.txt`;
  a.click();
  URL.revokeObjectURL(blobUrl);
}

function switchTab(tabId, btnEl) {
  document.querySelectorAll('.tab-panel').forEach((el) => el.classList.remove('active'));
  const target = document.getElementById(tabId);
  if (target) target.classList.add('active');
  document.querySelectorAll('#bottomNav button').forEach((b) => b.classList.remove('active'));
  if (btnEl) btnEl.classList.add('active');
}

function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('./service-worker.js', { scope: './' }).then((reg) => {
    pendingSwReg = reg;
    reg.update().catch(() => {});
    reg.addEventListener('updatefound', () => {
      const nw = reg.installing;
      if (!nw) return;
      nw.addEventListener('statechange', () => {
        if (nw.state === 'installed' && navigator.serviceWorker.controller) {
          checkAppVersion(false);
        }
      });
    });
  }).catch(() => {});

  navigator.serviceWorker.addEventListener('message', (event) => {
    if (event.data && event.data.type === 'SW_UPDATED') {
      checkAppVersion(false);
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  detectIosInstallGuide();
  checkAppVersion(false);
  registerServiceWorker();
  updateWhatsAppLinks('GENERALE');

  try {
    const saved = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    if (saved && saved.codice && saved.pin) {
      document.getElementById('inpCodice').value = saved.codice;
      document.getElementById('inpPin').value = saved.pin;
      loginVenditore();
    }
  } catch (e) {}
});
