// Prova diária ISOLADA da geometria do painel (opção A do proprietário, 29/11/2026; substitui a prova ao vivo aposentada
// pela governança R109, que usava ADMIN_PIN e gravava em produção).
// - Painel: build local servido em 127.0.0.1 (vite preview). Nenhuma URL de produção é acessada: todo pedido fora de
//   127.0.0.1 é ABORTADO e registrado, e a prova falha se houver algum.
// - Dados: 100% FICTÍCIOS, gerados aqui, com VOLUME ALTO (listas longas, títulos longos) para estressar o layout.
//   Sem PIN, sem sessão real, sem dados pessoais, sem gravação em lugar nenhum.
// - Mesmo detector da prova ao vivo (scripts/panel-live-proof-all.mjs): rolagem da página, rolagem local, conteúdo
//   cortado, elemento fora da área de trabalho e texto sobreposto; mesma matriz de áreas, tamanhos e temas.
// - NÃO prova funcionamento integral em produção: prova só a geometria do código candidato com dados fictícios.
import { chromium } from 'playwright';

const base = process.env.PANEL_BASE || 'http://127.0.0.1:4173';
const SESSION = 'isolated-geometry-session';
const at = '2026-11-29T12:00:00.000Z';
const N = Number(process.env.GEOMETRY_VOLUME || 40);
const long = (s, i) => `${s} ${i + 1}: texto fictício longo para estressar o layout sem rolagem — conferência de quebra de linha e corte`;
const rec = (kind, i, status, extra = {}) => ({ id: `${kind}-${i}`, kind, title: long(kind === 'publication' ? 'Publicação' : kind, i), detail: 'Registro fictício da prova isolada de geometria.', status,
  channel: extra.channel ?? ['bluesky', 'blog', 'youtube', 'instagram'][i % 4], product: 'ZEVANORY', productId: null, valueCents: extra.valueCents ?? null,
  source: 'prova-isolada', sourceKey: `${kind}-${i}`, evidence: ['prova-isolada'], createdAt: at, updatedAt: at, publishedAt: status === 'published' ? at : null });
const list = (kind, statuses, extra) => Array.from({ length: N }, (_, i) => rec(kind, i, statuses[i % statuses.length], extra));
const commercial = {
  generatedAt: at,
  metrics: { leadsToday: 0, contactsToday: 0, creativesInProduction: 3, pendingApproval: 2, publishedToday: 3, salesCentsToday: 0 },
  robot: { state: 'ACTIVE', label: 'ROBÔ: ONLINE · PROVA ISOLADA', reason: 'Dados fictícios.', lastHeartbeatAt: at, externalProspecting: false, publishAdapterReady: true, activeChannels: ['bluesky', 'blog'] },
  leads: list('lead', ['new', 'contacted']), creatives: list('creative', ['approval', 'production', 'approved']),
  publications: list('publication', ['published', 'scheduled', 'failed']), events: list('event', ['research', 'done']),
  support: list('support', ['open', 'closed']), finance: [], evidence: list('evidence', ['confirmed']),
  counts: { leads: N, creatives: N, publications: N, events: N, support: N, finance: 0, evidence: N },
};
const certRuns = Array.from({ length: N }, (_, i) => ({ id: `run-${i}`, target: long('Alvo de certificação', i), status: ['passed', 'failed', 'running'][i % 3], startedAt: at, finishedAt: at, score: 90 + (i % 10), checks: 12, failedChecks: i % 3 === 1 ? 2 : 0, evidence: ['prova-isolada'] }));
const STATUSES = ['proved', 'partial', 'blocked', 'na'];
const cert = (i) => ({ standard: 'ZEES-16', version: '1', profile: 'produto-digital', ready: i % 2 === 0, rootBlocker: i % 2 ? long('Bloqueio raiz fictício', i) : null, evidenceCount: 3,
  summary: { proved: 12, partial: 2, blocked: i % 2 ? 2 : 0, na: 0, external: 0, applicable: 16, applicableControls: 48, provedControls: 40 },
  pillars: Array.from({ length: 16 }, (_, k) => ({ id: 'p' + k, name: long('Pilar', k), shortName: 'P' + (k + 1), status: STATUSES[(i + k) % 4], controls: 3, rationale: long('Justificativa', k), blocker: (i + k) % 4 === 2 ? long('Bloqueio', k) : null, evidence: ['prova-isolada'] })) });
const bootstrap = {
  dashboard: { systems: [], audits: list('audit', ['passed', 'failed']), improvements: list('improvement', ['open']), incidents: [], policy: { zeroSpend: true, failClosed: true, destructiveActions: false, greenRule: 'FALSE_GREEN=0' }, lastEngineRun: at, certificationRuns: certRuns },
  globalTrust: { schema: 'zpc-global-trust/v2', state: 'GREEN', reasons: [], sha: '0'.repeat(40), evidenceRoot: 'prova-isolada', policyVersion: 'ZEA-10',
    quorum: { basis: 'independent_signers', source: 'fixture', passed: 3, total: 3, required: 2, independentKeys: 3, ok: true, conflicts: 0 }, continuity: { channels: ['zevanory', 'email'], total: 9, required: 3, ok: true },
    zea10: { proven: 10, partial: 0, blocked: 0 }, engines: [{ id: 'ZEES-16', state: 'GREEN' }, { id: 'ZEA-10', state: 'GREEN' }], checkedAt: at, validUntil: '2099-01-01T00:00:00.000Z' },
  operations: { available: true, generatedAt: at, releaseSha: 'prova-isolada', health: { ready: true, live: true, databaseReachable: true, schemaReady: true, requiredTables: 1, requiredMigrations: 1, missingTables: 0, missingMigrations: 0 },
    runtime: { sales: 'blocked', checkout: 'blocked', financial: 'ready', whatsapp: 'blocked' }, control: { globalState: 'GREEN', rootBlocker: '', decision: 'ALLOW' },
    continuity: { quorumOk: true, mode: 'multi-provider', channels: ['web'], whatsappDependencyRequired: false }, channels: [{ name: 'web', scopeStatus: 'ready', releaseGate: 'green', commercialExecution: 'blocked' }],
    zees16: { proven: 16, partial: 0, blocked: 0 }, zea10: { proven: 10, partial: 0, blocked: 0, unknown: 0 } },
  commercial, cfo: null,
  products: [],
  certificationTargets: Array.from({ length: 12 }, (_, i) => ({ id: `t${i}`, name: long('Alvo', i), kind: 'produto', publicUrl: 'https://exemplo.invalid/' + i, certification: cert(i) })),
  summary: { total: 0, salesEnabled: 0, commercialReady: 0, blocked: 0, certified: 0, inCertification: 0, zeesBlocked: 0 },
};
const m = (value, definition) => ({ value, source: 'Prova isolada (fictício)', updatedAt: at, definition, integrity: 'real' });
const commandCenter = { ok: true, sales: null, servedAt: at, snapshot: {
  generatedAt: at, day: at.slice(0, 10), goals: [], revenue: {},
  funnel: { visitors7: m(0, 'Pessoas reais em 7 dias'), views7: m(0, 'Visualizações em 7 dias'), leads7: m(0, 'Leads em 7 dias'), views30: m(0, 'Visualizações em 30 dias'), intents30: m(0, 'Intenção de compra em 30 dias'), sales30: m(0, 'Vendas em 30 dias'), sources: {}, pages: [] },
  acquisition: { reachAt: at, channels: [], youtubeRecent: [], history: [], publications: { expected: 6, published: 3, pct: 50, perChannel: {} }, today: [] },
  autonomy: { runs: null, agenda: [], ownerOnly: [] },
  operations: { probes: [], salesSwitch: { open: false }, checkoutMode: 'hotmart-direct', deploys: [] },
  forecast: { status: 'insufficient', reason: 'Prova isolada: sem histórico de vendas' }, recommendations: [] } };

const routes = {
  products: ['Produtos'], commercial: ['Comercial', 'Resumo'], prospecting: ['Comercial', 'Prospecção'], crm: ['Comercial', 'CRM/Vendas'],
  creatives: ['Conteúdo', 'Criativos'], approvals: ['Conteúdo', 'Aprovações'], publications: ['Conteúdo', 'Publicações'],
  support: ['Atendimento'], finance: ['Financeiro', 'Movimentações'], cfo: ['Financeiro', 'ZEVANORY CFO'], evidence: ['Evidências'],
  operations: ['Sistema', 'Saúde do sistema'], governance: ['Sistema', 'Qualidade e certificação'], channels: ['Sistema', 'Conectar canais'],
};
const only = (process.env.GEOMETRY_ONLY || '').split(',').filter(Boolean);
const sizes = [[1536, 730], [1280, 720], [1366, 768], [1024, 768], [390, 844], [1920, 1080], [1536, 864], [2560, 1440]];
const blocked = [];

async function mock(page) {
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url());
    if (u.hostname !== '127.0.0.1') { blocked.push(u.hostname); return route.abort(); }
    const p = u.pathname;
    const json = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
    if (/\/api\/admin\/bootstrap$/.test(p)) return json(200, bootstrap);
    if (/\/api\/owner\/command-center$/.test(p)) return json(200, commandCenter);
    if (/\/global-trust\.json$/.test(p)) return json(200, bootstrap.globalTrust);
    if (/\/api\/commercial\/funnel$/.test(p)) return json(200, { ok: true, summary: null, readiness: { status: 'AGUARDAR', headline: 'Dados fictícios.', nextMilestone: 'Prova isolada.', metrics: { visitors: 0, paid: 0, conversionLow: 0, maxCpc: 0, refunded: 0, revenue: 0 }, criteria: [{ id: 'c1', label: 'Vendas reais', ok: false, detail: 'Fictício' }] } });
    if (/\/api\/sales\/(state|switch)$/.test(p)) return json(200, { ok: true, requested: false, open: false, switchedAt: null, preflightFresh: true, preflight: { ok: true, at, checks: [] } });
    if (/\/api\/commercial\/stream$/.test(p)) return route.fulfill({ status: 200, contentType: 'text/event-stream; charset=utf-8', body: 'event: commercial-update\ndata: {"seq":1}\n\n' });
    if (/\/api\/_session_verify$/.test(p)) return json(200, { valid: true });
    if (/\/api\/admin\/overview$/.test(p)) return json(200, { elapsedMs: 5, sources: Object.fromEntries(['health', 'status', 'control', 'continuity', 'inventory'].map((k) => [k, { ok: true, elapsedMs: 1, error: null }])), operations: bootstrap.operations, summary: { total: 0, salesEnabled: 0, commercialReady: 0, blocked: 0 } });
    if (/\/api\/auth\/turnstile-config$/.test(p)) return json(200, { enabled: false, sitekey: null, action: 'zpc_owner_login' });
    if (/\/api\/_auth_diagnostic$/.test(p)) return json(200, { secretValid: true, locked: false, sessionRoundtrip: true, bootstrapOk: true });
    if (/\/api\//.test(p)) return json(404, { error: 'isolated_not_mocked' });
    return route.continue();
  });
}
async function go(page, width, key) {
  // Sem o menu lateral (até 1199px no layout de 3 colunas), a navegação é pelo seletor de área, com as mesmas opções.
  if (width <= 960 || !(await page.getByRole('navigation', { name: 'Áreas do ZEVANORY' }).isVisible())) { const sel = page.getByLabel('Selecionar área do Control Center'); await sel.waitFor({ state: 'visible', timeout: 15000 }); await sel.selectOption(key); return; }
  const nav = page.getByRole('navigation', { name: 'Áreas do ZEVANORY' });
  const [primary, sub] = routes[key];
  await nav.getByRole('button', { name: primary, exact: true }).click();
  if (sub) await nav.getByRole('button', { name: sub, exact: true }).click();
}

const browser = await chromium.launch({ headless: true });
const failures = [];
let checks = 0;
for (const [width, height] of sizes) for (const theme of ['dark', 'light']) {
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: theme, reducedMotion: 'reduce' });
  await context.addInitScript(({ s, theme }) => { localStorage.setItem('arbm_admin_session', s); localStorage.setItem('zpc_theme', theme); }, { s: SESSION, theme });
  const page = await context.newPage();
  await mock(page);
  if (process.env.GEOMETRY_DEBUG) { page.on('pageerror', (e) => console.log('PAGEERROR ' + String(e).slice(0, 300))); page.on('console', (m) => m.type() === 'error' && console.log('CONSOLE ' + m.text().slice(0, 200))); page.on('requestfailed', (r) => console.log('REQFAIL ' + r.url().slice(0, 120))); }
  await page.goto(base + '/', { waitUntil: 'networkidle', timeout: 45000 });
  try { await page.getByRole('navigation', { name: 'Perguntas da Central de Comando' }).waitFor({ timeout: 30000 }); }
  catch { if (process.env.GEOMETRY_DEBUG) await page.screenshot({ path: process.env.GEOMETRY_DEBUG }); throw new Error('painel não abriu a Central de Comando com os dados fictícios'); }
  for (const key of Object.keys(routes)) {
    if (only.length && !only.includes(key)) continue;
    try { await go(page, width, key); } catch (e) { failures.push({ size: width + 'x' + height, theme, view: key, issues: ['NAVIGATION'] }); if (process.env.GEOMETRY_SHOT_DIR) { console.log('NAVERR ' + key + ' ' + String(e.message).split('\n')[0].slice(0, 200)); await page.screenshot({ path: `${process.env.GEOMETRY_SHOT_DIR}/nav-${key}-${width}x${height}-${theme}.png` }); } continue; }
    await page.waitForTimeout(500);
    checks++;
    const r = await page.evaluate(() => {
      const de = document.documentElement, out = [];
      if (de.scrollHeight > innerHeight + 1 || de.scrollWidth > innerWidth + 1) out.push('PAGE_SCROLL');
      const root = document.querySelector('main');
      if (!root) return ['NO_WORKSPACE'];
      const all = [...root.querySelectorAll('*')].filter(el => { const b = el.getBoundingClientRect(); const s = getComputedStyle(el); const inClosed = el.closest('details:not([open])') && !el.closest('summary'); return !inClosed && b.width > 0 && b.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'; });
      const rootBox = root.getBoundingClientRect();
      for (const el of all) {
        const s = getComputedStyle(el), b = el.getBoundingClientRect();
        if ((['auto', 'scroll'].includes(s.overflowY) && el.scrollHeight > el.clientHeight + 1) || (['auto', 'scroll'].includes(s.overflowX) && el.scrollWidth > el.clientWidth + 1)) out.push('LOCAL_SCROLL:' + el.className);
        if (['hidden', 'clip'].includes(s.overflowY) && el.scrollHeight > el.clientHeight + 1 && !el.matches('.ccBar')) out.push('CLIPPED:' + el.className);
        if (b.right > rootBox.right + 1 || b.bottom > rootBox.bottom + 1 || b.left < rootBox.left - 1) out.push('OUTSIDE:' + el.className);
      }
      const texts = all.filter(el => el.children.length === 0 && (el.textContent || '').trim()).map(el => ({ el, b: el.getBoundingClientRect() }));
      for (let i = 0; i < texts.length; i++) for (let j = i + 1; j < texts.length; j++) {
        const a = texts[i].b, c = texts[j].b;
        const ix = Math.min(a.right, c.right) - Math.max(a.left, c.left), iy = Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top);
        if (ix > 2 && iy > 2) out.push('OVERLAP:' + texts[i].el.className + '|' + texts[j].el.className);
      }
      return [...new Set(out)].slice(0, 12);
    });
    if (r.length) { failures.push({ size: width + 'x' + height, theme, view: key, issues: r }); if (process.env.GEOMETRY_SHOT_DIR) await page.screenshot({ path: `${process.env.GEOMETRY_SHOT_DIR}/${key}-${width}x${height}-${theme}.png` }); }
  }
  await context.close();
}
await browser.close();
const byView = Object.entries(failures.reduce((acc, f) => (acc[f.view] = (acc[f.view] || 0) + 1, acc), {}));
console.log('PANEL_GEOMETRY_ISOLATED_SUMMARY=' + JSON.stringify({ checks, failures: failures.length, byView, blockedHosts: [...new Set(blocked)], volume: N }));
for (const f of failures.slice(0, 20)) console.log('GEOMETRY_FAIL ' + JSON.stringify(f));
if (blocked.length) { console.log('PANEL_GEOMETRY_ISOLATED=FAIL isolamento: pedido fora de 127.0.0.1'); process.exit(1); }
if (failures.length) { console.log('PANEL_GEOMETRY_ISOLATED=FAIL'); process.exit(1); }
console.log('PANEL_GEOMETRY_ISOLATED=PASS checks=' + checks);
