import { FitList } from './FitList';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ExternalLink,
  LogIn,
  LogOut,
  PackagePlus,
  Pencil,
  RadioTower,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  LayoutDashboard,
  Megaphone,
  Sparkles,
  Headphones,
  CircleDollarSign,
  FileCheck2,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import { api, OWNER_OAUTH_BASE } from './api';
import { OwnerChatDock, type OwnerChatDockHandle } from './OwnerChatWidget';
import CommercialWorkspace from './CommercialWorkspace';
import CfoWorkspace from './CfoWorkspace';
import CommandCenter from './CommandCenter';
import type { CommercialSection, CommercialWorkspaceData } from './commercial-model';
import type { CfoWorkspaceData } from './cfo-model';

type PrimaryArea = 'overview' | 'products' | 'commercial' | 'content' | 'support' | 'finance' | 'evidence' | 'system';

type SystemItem = {
  id: string;
  name: string;
  domain: string;
  status: 'healthy' | 'attention' | 'integration';
  score: number;
  lastAudit: string;
  gate: string;
  evidence: string[];
  sha?: string;
  source?: string;
  availability?: number | null;
  latencyMs?: number | null;
  ci?: string;
};

type AuditItem = {
  id: string;
  system: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  createdAt: string;
};

type Improvement = {
  id: string;
  system: string;
  priority: 'P0' | 'P1' | 'P2';
  title: string;
  reason: string;
  state: 'proposed' | 'validated' | 'blocked';
};

type Incident = {
  id: string;
  system: string;
  severity: 'warning' | 'critical';
  title: string;
  detail: string;
  createdAt: string;
  state: 'open' | 'watching' | 'resolved';
  occurrences?: number;
  lastSeenAt?: string;
};

type GlobalTrust = {
  schema?: string;
  state: string;
  reasons?: string[];
  sha: string | null;
  evidenceRoot: string | null;
  policyVersion: string | null;
  quorum: { passed: number | null; total: number | null; required: number | null; ok?: boolean; basis?: string; conflicts?: number };
  continuity?: { channels: string[]; total: number; required: number | null; ok: boolean };
  zea10: { proven: number; partial: number; blocked: number };
  engines: Array<{ id: string; state: string }>;
  checkedAt: string | null;
  validUntil?: string | null;
};

// Display state of the trust strip. Anything not proven live is never shown as GREEN:
// a document without the v2 schema, without validity, expired, or of another release is SEM PROVA.
export type TrustView = { key: 'green' | 'degraded' | 'blocked' | 'noproof' | 'loading'; label: string; reason: string };
export function trustView(trust: GlobalTrust | null, loading: boolean, now = Date.now()): TrustView {
  if (!trust) return loading ? { key: 'loading', label: 'CARREGANDO', reason: '' } : { key: 'noproof', label: 'SEM PROVA', reason: 'fonte de confiança indisponível' };
  const until = Date.parse(String(trust.validUntil || ''));
  if (trust.schema !== 'zpc-global-trust/v2') return { key: 'noproof', label: 'SEM PROVA', reason: 'artefato sem prova viva' };
  if (!Number.isFinite(until) || now > until) return { key: 'noproof', label: 'SEM PROVA', reason: 'prova expirada' };
  if (!/^[0-9a-f]{40}$/.test(String(trust.sha || ''))) return { key: 'noproof', label: 'SEM PROVA', reason: 'prova sem SHA' };
  const reason = (trust.reasons || []).join(', ');
  if (trust.state === 'GREEN') return { key: 'green', label: 'GREEN', reason: '' };
  if (trust.state === 'DEGRADED') return { key: 'degraded', label: 'DEGRADED', reason };
  if (trust.state === 'BLOCKED') return { key: 'blocked', label: 'BLOCKED', reason };
  return { key: 'noproof', label: 'SEM PROVA', reason: reason || 'estado desconhecido' };
}

type OperationalSnapshot = {
  available: boolean;
  generatedAt: string | null;
  releaseSha: string | null;
  health: { ready: boolean; live: boolean; databaseReachable: boolean; schemaReady: boolean; requiredTables: number; requiredMigrations: number; missingTables: number; missingMigrations: number; };
  runtime: { sales: string; checkout: string; financial: string; whatsapp: string };
  control: { globalState: string; rootBlocker: string; decision: string };
  continuity: { quorumOk: boolean; mode: string; channels: string[]; whatsappDependencyRequired: boolean };
  channels: Array<{ name: string; scopeStatus: string; releaseGate: string; commercialExecution: string }>;
  zees16: { proven: number; partial: number; blocked: number };
  zea10: { proven: number; partial: number; blocked: number; unknown: number };
};

type Dashboard = {
  systems: SystemItem[];
  audits: AuditItem[];
  improvements: Improvement[];
  incidents: Incident[];
  policy: {
    zeroSpend: boolean;
    failClosed: boolean;
    destructiveActions: boolean;
    greenRule: string;
  };
  lastEngineRun: string;
  certificationRuns?: Array<{
    id: string;
    targetId: string;
    targetName: string;
    status: 'running' | 'complete' | 'failed';
    releaseFingerprint: string;
    sourceSha: string;
    startedAt: string;
    finishedAt: string | null;
    completedPillars: number;
    currentPillar: string | null;
  }>;
};

const EMPTY_DASHBOARD: Dashboard = {
  systems: [],
  audits: [],
  improvements: [],
  incidents: [],
  policy: { zeroSpend: true, failClosed: true, destructiveActions: false, greenRule: 'Somente com evidencia reproduzivel' },
  lastEngineRun: '',
  certificationRuns: [],
};

type ProductStatus = 'draft' | 'validation' | 'ready' | 'blocked' | 'archived';

type ProductAudit = {
  engineering: number | null;
  infrastructure: number | null;
  ux: number | null;
  observability: number | null;
  lastAuditedAt: string | null;
};

type CertificationStatus = 'proved' | 'partial' | 'blocked' | 'na' | 'external';
type CertificationPillar = { id: string; name: string; shortName: string; status: CertificationStatus; controls: number; rationale: string; blocker: string | null; evidence: string[] };
type ProductCertification = {
  standard: string;
  version: string;
  profile: string;
  ready: boolean;
  rootBlocker: string | null;
  evidenceCount: number;
  summary: { proved: number; partial: number; blocked: number; na: number; external: number; applicable: number; applicableControls: number; provedControls: number };
  pillars: CertificationPillar[];
};

type Product = {
  id: string;
  name: string;
  slug: string;
  category: string;
  description: string;
  publicUrl: string;
  priceCents: number | null;
  currency: 'BRL';
  checkoutUrl: string;
  deliveryModel: string;
  channels: string[];
  status: ProductStatus;
  salesEnabled: boolean;
  gates: {
    legal: boolean;
    payment: boolean;
    fulfillment: boolean;
    support: boolean;
  };
  audit: ProductAudit;
  auditOverall: number | null;
  auditStatus: 'pending' | 'audited';
  notes: string;
  createdAt: string;
  updatedAt: string;
  commercialReady: boolean;
  blockers: string[];
  certification: ProductCertification;
};

type ProductSummary = {
  total: number;
  salesEnabled: number;
  commercialReady: number;
  blocked: number;
  certified: number;
  inCertification: number;
  zeesBlocked: number;
};

type FastOverviewSource = { ok: boolean; elapsedMs: number; error: string | null };
type FastOverview = {
  elapsedMs: number;
  sources: {
    health: FastOverviewSource;
    status: FastOverviewSource;
    control: FastOverviewSource;
    continuity: FastOverviewSource;
    inventory: FastOverviewSource;
  };
  operations: OperationalSnapshot;
  summary: Pick<ProductSummary, 'total' | 'salesEnabled' | 'commercialReady' | 'blocked'>;
};

type CertificationTarget = {
  id: string;
  name: string;
  kind: string;
  publicUrl: string;
  certification: ProductCertification;
};

type ProductForm = {
  name: string;
  slug: string;
  category: string;
  description: string;
  publicUrl: string;
  price: string;
  checkoutUrl: string;
  deliveryModel: string;
  channels: string;
  status: ProductStatus;
  salesEnabled: boolean;
  gates: {
    legal: boolean;
    payment: boolean;
    fulfillment: boolean;
    support: boolean;
  };
  audit: {
    engineering: string;
    infrastructure: string;
    ux: string;
    observability: string;
  };
  notes: string;
};

const emptyForm: ProductForm = {
  name: '',
  slug: '',
  category: 'Produto digital',
  description: '',
  publicUrl: '',
  price: '',
  checkoutUrl: '',
  deliveryModel: 'Digital',
  channels: '',
  status: 'draft',
  salesEnabled: false,
  gates: { legal: false, payment: false, fulfillment: false, support: false },
  audit: { engineering: '', infrastructure: '', ux: '', observability: '' },
  notes: '',
};

function formatMoney(cents: number | null) {
  if (cents === null) return 'Preco pendente';
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
}

function statusLabel(status: ProductStatus) {
  return {
    draft: 'Rascunho',
    validation: 'Em validacao',
    ready: 'Pronto',
    blocked: 'Bloqueado',
    archived: 'Arquivado',
  }[status];
}

function certificationStatusLabel(status: CertificationStatus) {
  return { proved: 'PROVADO', partial: 'PARCIAL', blocked: 'BLOQUEADO', na: 'N/A JUSTIFICADO', external: 'EXTERNO' }[status];
}

function certificationProfileLabel(profile: string) {
  return ({ AI_AGENTIC_PLATFORM: 'AI / AGENTIC PLATFORM', COMMERCE_CONTROL_PLANE: 'COMMERCE CONTROL PLANE', SAAS_TRANSACTIONAL: 'SAAS TRANSACIONAL', DIGITAL_CONTENT: 'PRODUTO DIGITAL' } as Record<string, string>)[profile] || profile;
}

function LoginScreen({ onSuccess, restoringSession = false }: { onSuccess: (token: string) => void; restoringSession?: boolean }) {
  const [passphrase, setPassphrase] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [turnstileEnabled, setTurnstileEnabled] = useState(false);
  const [turnstileConfigLoading, setTurnstileConfigLoading] = useState(true);
  const [turnstileToken, setTurnstileToken] = useState('');
  const containerRef = useRef<HTMLDivElement | null>(null);
  const widgetIdRef = useRef<string | null>(null);
  useEffect(() => {
    let active = true;
    let script: HTMLScriptElement | null = null;
    const load = async () => {
      try {
        // Uses the same /control prefix and host routing as all panel API calls.
        const res = await api.get<{ enabled: boolean; sitekey: string | null; action: string }>('/api/auth/turnstile-config');
        const config = res.data;
        if (!active) return;
        if (config.enabled !== true) { setTurnstileEnabled(false); return; }
        // Once the server confirms enabled=true, never bypass the widget client-side.
        setTurnstileEnabled(true);
        if (!config.sitekey || config.action !== 'zpc_owner_login') throw new Error('Proteção anti-robô incompleta.');
        const render = () => {
          if (!active || !containerRef.current || widgetIdRef.current) return;
          const ts = (window as any).turnstile;
          if (!ts || typeof ts.render !== 'function') return;
          widgetIdRef.current = String(ts.render(containerRef.current, {
            sitekey: config.sitekey, action: 'zpc_owner_login', language: 'pt-BR',
            callback: (token: string) => { if (active) setTurnstileToken(token); },
            'expired-callback': () => { if (active) setTurnstileToken(''); },
            'error-callback': () => { if (active) { setTurnstileToken(''); setError('Verificação anti-robô indisponível.'); } },
          }));
        };
        const existing = document.querySelector<HTMLScriptElement>('script[data-zpc-turnstile]');
        if (existing) { if ((window as any).turnstile) render(); else existing.addEventListener('load', render, { once: true }); return; }
        script = document.createElement('script');
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        script.async = true;
        script.dataset.zpcTurnstile = '1';
        script.onload = render;
        script.onerror = () => { if (active) setError('Não foi possível carregar a proteção anti-robô.'); };
        document.head.appendChild(script);
      } catch (e) {
        if (active) {
          // Only a successful enabled=true response can require a token locally.
          // Worker Siteverify remains authoritative and rejects no-token when enforced.
          setError('Não foi possível consultar a proteção anti-robô. O servidor verificará sua tentativa.');
        }
      } finally { if (active) setTurnstileConfigLoading(false); }
    };
    void load();
    return () => {
      active = false;
      const ts = (window as any).turnstile;
      if (widgetIdRef.current && ts?.remove) ts.remove(widgetIdRef.current);
      widgetIdRef.current = null;
      if (script) script.onload = null;
    };
  }, []);
  const login = async () => {
    if (Array.from(passphrase).length < 12 || Array.from(passphrase).length > 256) {
      setError('Digite uma frase-senha com pelo menos 12 caracteres.');
      return;
    }
    if (turnstileEnabled && !turnstileToken) {
      setError('Complete a verificação anti-robô para entrar.');
      return;
    }
    setBusy(true);
    setError('');
    try {
      const response = await api.post('/api/pin/login', { pin: passphrase, turnstileToken: turnstileToken || undefined });
      const token = response.data.sessionToken as string;
      localStorage.setItem('arbm_admin_session', token);
      onSuccess(token);
    } catch (err: any) {
      const message = String(err?.response?.data?.error || err?.response?.data?.message || 'Não foi possível entrar.');
      setError(message);
    } finally {
      setBusy(false);
      if (turnstileEnabled) {
        setTurnstileToken('');
        const ts = (window as any).turnstile;
        if (widgetIdRef.current && ts?.reset) ts.reset(widgetIdRef.current);
      }
    }
  };

  return (
    <main className='loginShell' aria-busy={restoringSession}>
      <section className='loginCard'>
        <ShieldCheck size={34} />
        <p className='eyebrow'>ZEVANORY · ACESSO ADMINISTRATIVO</p>
        <h1>ZEVANORY</h1>
        <p>Controle de produtos, governança e certificação. Use sua frase-senha administrativa.</p>
        <input
          className='pinInput'
          type='password'
          inputMode='text'
          autoComplete='current-password'
          maxLength={256}
          value={passphrase}
          onChange={event => setPassphrase(event.target.value)}
          onKeyDown={event => { if (event.key === 'Enter') void login(); }}
          aria-label='Frase-senha administrativa (12 caracteres ou mais)'
        />
        <div className='turnstileMount' ref={containerRef} aria-label='Verificação anti-robô' />
        <button className='primary' onClick={login} disabled={busy || (turnstileEnabled && !turnstileToken) || Array.from(passphrase).length < 12}>
          <LogIn size={17} />
          {busy ? 'Entrando...' : 'Entrar'}
        </button>
        {turnstileConfigLoading && <p role='status'>Verificando proteção anti-robô...</p>}
        {error && <div className='errorbox'>{error}</div>}
      </section>
    </main>
  );
}

function OwnerChannelConnections({ sessionToken }: { sessionToken: string }) {
  type Channel = 'youtube' | 'pinterest' | 'tiktok';
  const LABEL: Record<Channel, string> = { youtube: 'YouTube', pinterest: 'Pinterest', tiktok: 'TikTok' };
  type Status = { connected: boolean; connectedAt: string | null; lastFailure?: string | null };
  const [status, setStatus] = useState<Record<Channel, Status | null>>({ youtube: null, pinterest: null, tiktok: null });
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const refresh = async (channel: Channel) => {
    try {
      const { data } = await api.post('/api/owner/oauth/ticket', { sessionToken, channel, action: 'status' });
      setStatus(previous => ({ ...previous, [channel]: { connected: data.connected === true, connectedAt: data.connectedAt || null, lastFailure: data.lastFailure?.reason || null } }));
    } catch { setStatus(previous => ({ ...previous, [channel]: null })); }
  };
  useEffect(() => {
    void refresh('youtube'); void refresh('pinterest'); void refresh('tiktok');
    // The panel is never considered connected merely because a redirect returned.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionToken]);
  const perform = async (channel: Channel, action: 'start' | 'disconnect') => {
    setBusy(channel); setMessage('');
    try {
      const { data } = await api.post('/api/owner/oauth/ticket', { sessionToken, channel, action });
      if (action === 'start') {
        const target = new URL(String(data.url || ''));
        if (target.origin !== new URL(OWNER_OAUTH_BASE).origin || target.pathname !== new URL(OWNER_OAUTH_BASE + channel + '/start').pathname)
          throw Error('Redirecionamento não autorizado');
        window.location.assign(target.toString());
        return;
      }
      setMessage('Vínculo local desconectado. A revogação no provedor deve ser feita nas configurações da conta.');
      await refresh(channel);
    } catch { setMessage('A ação não foi confirmada. Verifique a configuração da conexão e a sessão administrativa.'); }
    finally { setBusy(null); }
  };
  const notice = new URLSearchParams(window.location.search).get('oauth_result');
  return <section className='ownerChannels' aria-label='Conectar canais'>
    <header><h2>Conectar canais</h2><p>Autorize diretamente no provedor. O painel nunca recebe tokens.</p></header>
    <div className='ownerChannelCards'>
      {(['youtube', 'pinterest', 'tiktok'] as const).map(channel => <article className='ownerChannelCard' key={channel}>
        <h3>{LABEL[channel]}</h3>
        <p role='status'>{status[channel] === null ? 'Estado não verificado' : status[channel]?.connected ? 'Conectado em ' + new Date(status[channel]!.connectedAt || '').toLocaleString('pt-BR') : 'Não conectado' + (status[channel]?.lastFailure ? ' · última falha: ' + status[channel]!.lastFailure : '')}</p>
        <button className='primary' disabled={busy !== null} onClick={() => void perform(channel, 'start')}>Conectar {LABEL[channel]}</button>
        {status[channel]?.connected && <button className='secondary' disabled={busy !== null} onClick={() => void perform(channel, 'disconnect')}>Desconectar</button>}
        <button className='secondary' disabled={busy !== null} onClick={() => void refresh(channel)}>Atualizar status</button>
      </article>)}
    </div>
    {notice === 'connected' && <p role='status'>Consentimento recebido. Confirme o estado atualizado de cada canal.</p>}
    {notice === 'provider_unverified' && <p role='alert'>O provedor não confirmou a conexão. Nenhum canal foi marcado como conectado.</p>}
    {message && <p role='status'>{message}</p>}
  </section>;
}

function App() {
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [, setSalesStateLabel] = useState('Estado indisponível');
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const { data } = await api.get('/api/sales/state');
        if (!active) return;
        const state = String(data?.state ?? data?.sales_state ?? '').toLowerCase();
        setSalesStateLabel(state === 'open' || state === 'enabled' || state === 'active' ? 'Vendas abertas' : state === 'closed' || state === 'paused' || state === 'disabled' ? 'Vendas pausadas' : 'Estado indisponível');
      } catch { if (active) setSalesStateLabel('Estado indisponível'); }
    };
    void load();
    const refresh = window.setInterval(() => { void load(); }, 60000);
    return () => { active = false; window.clearInterval(refresh); };
  }, []);
  const [globalTrust, setGlobalTrust] = useState<GlobalTrust | null>(null);
  const [globalTrustLoading, setGlobalTrustLoading] = useState(true);
  const [canonicalSha, setCanonicalSha] = useState<string | null>(null);
  const [canonicalShaLoading, setCanonicalShaLoading] = useState(true);
  const [, setFastOverview] = useState<FastOverview | null>(null);
  const [fastOverviewLoading, setFastOverviewLoading] = useState(true);
  const [commercial, setCommercial] = useState<CommercialWorkspaceData | null>(null);
  const [cfo, setCfo] = useState<CfoWorkspaceData | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [certificationTargets, setCertificationTargets] = useState<CertificationTarget[]>([]);
  const [view, setView] = useState<'overview' | 'products' | 'operations' | 'governance' | 'channels' | 'cfo' | CommercialSection>('overview');
  // Celular e tablet (até 900px): o Epaminondas é a 1ª área do seletor e ocupa a área de trabalho; no computador fica fixo na coluna.
  const [chatArea, setChatArea] = useState(false);
  const [filter, setFilter] = useState<'all' | 'selling' | 'blocked' | 'archived'>('all');
  const [productPage, setProductPage] = useState(0);
  // Live commercial truth for the product views: official catalog price and the hourly proof that
  // the buy path is open (site checkout + Hotmart). The legacy product registry is not the switch.
  const [liveTruth, setLiveTruth] = useState<{ prices: Record<string, number>; open: Record<string, boolean>; at: string | null } | null>(null);
  const [expandedPillarIds, setExpandedPillarIds] = useState<Set<string>>(() => new Set());
  const [incidentPage, setIncidentPage] = useState(0);
  const [incidentFit, setIncidentFit] = useState(99);
  const [certTargetFit, setCertTargetFit] = useState(99);
  // Phones show one operations feed at a time (three stacked panels do not fit 390x844).
  const [opsFeed, setOpsFeed] = useState<'incidents' | 'audits'>('incidents');
  const [auditFit, setAuditFit] = useState(99);
  const [auditPage, setAuditPage] = useState(0);
  const [governancePage, setGovernancePage] = useState(0);
  const [certTargetPage, setCertTargetPage] = useState(0);
  const [governanceSectionPage, setGovernanceSectionPage] = useState<'summary' | 'pillars'>('summary');
  const [governanceMode, setGovernanceMode] = useState<'certification' | 'sources'>('certification');
  const [selectedTargetId, setSelectedTargetId] = useState('');
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyForm);
  const [formOpen, setFormOpen] = useState(false);
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sessionToken, setSessionToken] = useState(() => localStorage.getItem('arbm_admin_session') || '');
  const [authState, setAuthState] = useState<'checking' | 'signedout' | 'ready'>(sessionToken ? 'checking' : 'signedout');
  const loadGeneration = useRef(0);
  // A failed action belongs to the screen where it happened: leaving the screen clears it.
  useEffect(() => { setError(''); }, [view]);
  const bootstrapController = useRef<AbortController | null>(null);
  const ownerChatRef = useRef<OwnerChatDockHandle>(null);
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    const saved = localStorage.getItem('zpc_theme');
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  });
  const [viewportWidth, setViewportWidth] = useState(() => window.innerWidth);
  const [viewportHeight, setViewportHeight] = useState(() => window.innerHeight);
  const shellDashboard = dashboard ?? EMPTY_DASHBOARD;
  const bootstrapPending = dashboard === null;
  const surfacePending = view === 'overview' ? fastOverviewLoading : bootstrapPending;
  const primaryArea: PrimaryArea =
    view === 'overview' ? 'overview' :
    view === 'products' ? 'products' :
    (['commercial', 'prospecting', 'crm'] as const).includes(view as any) ? 'commercial' :
    (['creatives', 'approvals', 'publications'] as const).includes(view as any) ? 'content' :
    view === 'support' ? 'support' :
    (['finance', 'cfo'] as const).includes(view as any) ? 'finance' :
    view === 'evidence' ? 'evidence' : 'system';
  const navigatePrimary = (area: PrimaryArea) => {
    const defaults: Record<PrimaryArea, typeof view> = {
      overview: 'overview',
      products: 'products',
      commercial: 'commercial',
      content: 'creatives',
      support: 'support',
      finance: 'finance',
      evidence: 'evidence',
      system: 'operations',
    };
    setView(defaults[area]);
  };

  useEffect(() => {
    const onResize = () => {
      setViewportWidth(window.innerWidth);
      setViewportHeight(window.innerHeight);
    };
    window.addEventListener('resize', onResize, { passive: true });
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const loadGlobalTrustLive = async () => {
    if (!globalTrust) setGlobalTrustLoading(true);
    try {
      const response = await fetch(`/global-trust.json?t=${Date.now()}`, { cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`trust_http_${response.status}`);
      const trust = await response.json() as GlobalTrust;
      setGlobalTrust(trust);
      return trust;
    } catch {
      // Never keep painting the previous reading when the live read fails (owner audit 13/10).
      setGlobalTrust(null);
      return null;
    } finally {
      setGlobalTrustLoading(false);
    }
  };

  const loadCanonicalVersion = async () => {
    setCanonicalShaLoading(true);
    try {
      const response = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error(`version_http_${response.status}`);
      const payload = await response.json() as { sha?: string };
      const sha = String(payload.sha || '').trim().toLowerCase();
      if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('version_sha_invalid');
      setCanonicalSha(sha);
    } catch {
      setCanonicalSha(null);
    } finally {
      setCanonicalShaLoading(false);
    }
  };

  const loadFastOverview = async (token = sessionToken) => {
    if (!token) return;
    setFastOverviewLoading(true);
    try {
      const response = await api.post('/api/admin/overview', { sessionToken: token });
      setFastOverview(response.data as FastOverview);
    } catch {
      setFastOverview(null);
    } finally {
      setFastOverviewLoading(false);
    }
  };

  const load = async (token = sessionToken) => {
    const generation = ++loadGeneration.current;
    bootstrapController.current?.abort();
    const controller = new AbortController();
    bootstrapController.current = controller;
    if (!token) {
      setAuthState('signedout');
      return;
    }
    try {
      setError('');
      const response = await api.post('/api/admin/bootstrap', { sessionToken: token }, { signal: controller.signal });
      if (controller.signal.aborted || generation !== loadGeneration.current) return;
      setDashboard(response.data.dashboard);
      // The edge fallback runtime does not carry commercial/CFO workspaces; keep the last good ones.
      if (response.data.commercial) setCommercial(response.data.commercial);
      if (response.data.cfo) setCfo(response.data.cfo);
      setProducts(response.data.products);
      setCertificationTargets(response.data.certificationTargets ?? []);
      setAuthState('ready');
      if (Number(response.data.snapshotAgeMs || 0) > 60000) {
        window.setTimeout(() => { if (generation === loadGeneration.current) void load(token); }, 20000);
      }
    } catch (cause) {
      if (controller.signal.aborted || generation !== loadGeneration.current) return;
      const status = Number((cause as { response?: { status?: number } })?.response?.status || 0);
      if (status !== 401 && status !== 403) {
        // Transient backend failure: keep the session and the last good data; retry shortly.
        window.setTimeout(() => { if (generation === loadGeneration.current) void load(token); }, 10000);
        return;
      }
      localStorage.removeItem('arbm_admin_session');
      setSessionToken('');
      setAuthState('signedout');
    }
  };

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('zpc_theme', theme);
  }, [theme]);

  useEffect(() => {
    if (sessionToken) {
      void loadCanonicalVersion();
      void loadGlobalTrustLive();
      void loadFastOverview(sessionToken);
    }
    void load(sessionToken);
    return () => {
      ++loadGeneration.current;
      bootstrapController.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (authState !== 'ready') return;
    // P0 cota Neon: só atualiza com o painel visível (aba em segundo plano não acorda o banco).
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void loadGlobalTrustLive(); }, 30000);
    return () => window.clearInterval(timer);
  }, [authState]);

  useEffect(() => {
    if (!formOpen) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const dialog = document.querySelector<HTMLElement>('.modal[role="dialog"]');
    const focusable = () => Array.from(dialog?.querySelectorAll<HTMLElement>(
      'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), a[href]',
    ) ?? []).filter(element => element.offsetParent !== null);
    focusable()[0]?.focus();

    const onDialogKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setFormOpen(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const items = focusable();
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onDialogKeyDown);
    return () => {
      document.removeEventListener('keydown', onDialogKeyDown);
      previous?.focus();
    };
  }, [formOpen]);


  const logout = async () => {
    // Epaminondas: encerra a sessão do chat no servidor ANTES de limpar a do painel (sem passe novo depois disso).
    try { await ownerChatRef.current?.endSession(); } catch { /* sem confirmação: a sessão do chat vence em até 5 min */ }
    ++loadGeneration.current;
    bootstrapController.current?.abort();
    try {
      if (sessionToken) await api.post('/api/pin/logout', { sessionToken });
    } catch {
      // Local session is still cleared.
    }
    localStorage.removeItem('arbm_admin_session');
    setSessionToken('');
    setAuthState('signedout');
    setDashboard(null);
    setGlobalTrust(null);
    setGlobalTrustLoading(true);
    setCanonicalSha(null);
    setCanonicalShaLoading(true);
    setFastOverview(null);
    setFastOverviewLoading(true);
    setCommercial(null);
    setCfo(null);
  };

  const handleLogin = (token: string) => {
    setSessionToken(token);
    setAuthState('ready');
    void loadCanonicalVersion();
    void loadGlobalTrustLive();
    void loadFastOverview(token);
    void load(token);
  };

  // A 401 is only "sessão expirada" when the edge itself says so; then the panel signs out
  // instead of keeping "PIN ADMIN ATIVO" next to an error.
  const sessionStillValid = async () => {
    try { return (await api.post('/api/_session_verify', { sessionToken })).data?.valid === true; } catch { return true; }
  };
  const runGovernance = async (path: string) => {
    setBusy(true);
    setError('');
    try {
      await api.post(path, { sessionToken });
      await load();
    } catch (err: any) {
      if (err?.response?.status === 401 && !(await sessionStillValid())) {
        await logout();
        return;
      }
      const reason = String(err?.message || '');
      const detail = String(err?.response?.data?.error || reason || '').slice(0, 160);
      setError(/fonte_externa_indisponivel/.test(reason)
        ? 'A telemetria externa (ARBM) não respondeu agora. Nada foi alterado; o estado real da ZEVANORY está na Central de Comando (Visão Geral → Operação).'
        : `A operação não foi concluída e nada foi alterado (fail-closed). Motivo informado pelo servidor: ${detail || 'sem detalhe'}. O estado real da ZEVANORY está na Central de Comando (Visão Geral → Operação).`);
    } finally {
      setBusy(false);
    }
  };

  const runCertification = async () => {
    if (!selectedCertificationTarget) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/api/certification/run', { sessionToken, targetId: selectedCertificationTarget.id });
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'A certificação não foi concluída. O sistema permaneceu fail-closed.');
    } finally {
      setBusy(false);
    }
  };

  const runCertificationBatch = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post('/api/certification/run-batch', { sessionToken });
      await load();
    } catch (err: any) {
      setError(err?.response?.data?.error || 'A certificação em lote não foi concluída. O sistema permaneceu fail-closed.');
    } finally {
      setBusy(false);
    }
  };

  const togglePillarDetails = (pillarId: string) => {
    setExpandedPillarIds(current => {
      const next = new Set(current);
      if (next.has(pillarId)) next.delete(pillarId);
      else next.add(pillarId);
      return next;
    });
  };

  const openNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setFormOpen(true);
    setError('');
  };

  const openEdit = (product: Product) => {
    setEditing(product);
    setForm({
      name: product.name,
      slug: product.slug,
      category: product.category,
      description: product.description,
      publicUrl: product.publicUrl,
      price: product.priceCents === null ? '' : (product.priceCents / 100).toFixed(2).replace('.', ','),
      checkoutUrl: product.checkoutUrl,
      deliveryModel: product.deliveryModel,
      channels: product.channels.join(', '),
      status: product.status,
      salesEnabled: product.salesEnabled,
      gates: { ...product.gates },
      audit: {
        engineering: product.audit.engineering === null ? '' : String(product.audit.engineering),
        infrastructure: product.audit.infrastructure === null ? '' : String(product.audit.infrastructure),
        ux: product.audit.ux === null ? '' : String(product.audit.ux),
        observability: product.audit.observability === null ? '' : String(product.audit.observability),
      },
      notes: product.notes,
    });
    setFormOpen(true);
    setError('');
  };

  const saveProduct = async () => {
    const normalizedPrice = form.price.trim().replace(',', '.');
    const numericPrice = normalizedPrice === '' ? null : Number(normalizedPrice);
    if (numericPrice !== null && (!Number.isFinite(numericPrice) || numericPrice < 0)) {
      setError('Informe um preco valido ou deixe o campo vazio.');
      return;
    }

    const parseAudit = (value: string) => value.trim() === '' ? null : Number(value.replace(',', '.'));
    const audit = {
      engineering: parseAudit(form.audit.engineering),
      infrastructure: parseAudit(form.audit.infrastructure),
      ux: parseAudit(form.audit.ux),
      observability: parseAudit(form.audit.observability),
      lastAuditedAt: editing?.audit.lastAuditedAt ?? null,
    };
    const invalidAudit = [audit.engineering, audit.infrastructure, audit.ux, audit.observability]
      .some(value => value !== null && (!Number.isFinite(value) || value < 1 || value > 10));
    if (invalidAudit) {
      setError('As notas de auditoria devem estar entre 1 e 10, ou ficar vazias enquanto pendentes.');
      return;
    }

    const payload = {
      name: form.name,
      slug: form.slug.trim().toLowerCase(),
      category: form.category,
      description: form.description,
      publicUrl: form.publicUrl,
      priceCents: numericPrice === null ? null : Math.round(numericPrice * 100),
      checkoutUrl: form.checkoutUrl,
      deliveryModel: form.deliveryModel,
      channels: form.channels.split(',').map(item => item.trim()).filter(Boolean),
      status: form.status,
      salesEnabled: form.salesEnabled,
      gates: form.gates,
      audit,
      notes: form.notes,
    };

    setBusy(true);
    setError('');
    try {
      if (editing) {
        await api.post('/api/products/update', { ...payload, id: editing.id, sessionToken });
      } else {
        await api.post('/api/products/create', { ...payload, sessionToken });
      }
      setFormOpen(false);
      setEditing(null);
      setForm(emptyForm);
      await load();
    } catch {
      setError(
        form.salesEnabled
          ? 'Venda bloqueada pelo gate comercial/ZEES. Para ativar, o produto precisa estar Pronto, com comercial completo e certificacao ZEES-16 integralmente PROVADA.'
          : 'Nao foi possivel salvar o produto. Revise nome, slug e campos informados.',
      );
    } finally {
      setBusy(false);
    }
  };

  const archiveProduct = async (product: Product) => {
    if (!window.confirm(`Arquivar ${product.name}? A venda sera desligada e o registro sera preservado.`)) return;
    setBusy(true);
    setError('');
    try {
      await api.post('/api/products/archive', { id: product.id, sessionToken });
      await load();
    } catch {
      setError('Nao foi possivel arquivar o produto.');
    } finally {
      setBusy(false);
    }
  };

  const activeProducts = useMemo(() => products.filter(product => !['arbm-sist','zevanory-one','arbm-one-system','arbm-one'].includes(product.slug)), [products]);
  const activeSummary = useMemo<ProductSummary>(() => ({
    total: activeProducts.length,
    salesEnabled: activeProducts.filter(product => product.salesEnabled).length,
    commercialReady: activeProducts.filter(product => product.commercialReady).length,
    blocked: activeProducts.filter(product => !product.commercialReady && product.status !== 'archived').length,
    certified: activeProducts.filter(product => product.certification.ready).length,
    inCertification: activeProducts.filter(product => !product.certification.ready && product.status !== 'archived').length,
    zeesBlocked: activeProducts.filter(product => product.certification.summary.blocked > 0).length,
  }), [activeProducts]);
  const visibleProducts = useMemo(() => activeProducts.filter(product => {
    if (filter === 'selling') return product.salesEnabled;
    if (filter === 'blocked') return !product.commercialReady && product.status !== 'archived';
    if (filter === 'archived') return product.status === 'archived';
    return true;
  }), [activeProducts, filter]);
  // Short screens (owner matrix 1280x720, 1024x768) show one full-width card per page.
  const productPageSize = viewportWidth <= 900 || viewportHeight <= 800 ? 1 : 2;
  const productPageCount = Math.max(1, Math.ceil(visibleProducts.length / productPageSize));
  const safeProductPage = Math.min(productPage, productPageCount - 1);
  const pagedProducts = visibleProducts.slice(safeProductPage * productPageSize, (safeProductPage + 1) * productPageSize);
  const operationsPageSize = viewportWidth <= 620 ? 1 : viewportWidth <= 900 ? 2 : 4;
  // Repeated runs append identical records; show each finding once with its count and last time.
  // Retired systems (ARBM ONE/SIST) are certified elsewhere and stay out of this queue.
  const dedupeRecords = <T extends { system: string; title: string; detail: string; createdAt?: string; occurrences?: number; lastSeenAt?: string; state?: string }>(list: T[], byDetail = true) => {
    const groups = new Map<string, T & { count: number; lastAt: string }>();
    for (const item of list) {
      if (['ARBM ONE', 'ARBM SIST'].includes(String(item.system))) continue;
      if (item.state === 'resolved') continue;
      // Grouped by system+title; the server sends the real occurrence total per active incident.
      const key = byDetail ? `${item.system}|${item.title}|${item.detail}` : `${item.system}|${item.title}`;
      const at = String(item.lastSeenAt || item.createdAt || '');
      const n = Math.max(1, Math.trunc(Number(item.occurrences) || 1));
      const prev = groups.get(key);
      if (!prev) groups.set(key, { ...item, count: n, lastAt: at });
      else { prev.count += n; if (at > prev.lastAt) { prev.lastAt = at; prev.detail = item.detail; } }
    }
    return [...groups.values()].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  };
  const operationIncidents = useMemo(() => dedupeRecords(dashboard?.incidents ?? [], false), [dashboard]);
  const operationAudits = useMemo(() => dedupeRecords(dashboard?.audits ?? []), [dashboard]);
  const incidentPageSize = Math.max(1, Math.min(operationsPageSize, incidentFit));
  const auditPageSize = Math.max(1, Math.min(operationsPageSize, auditFit));
  const incidentPageCount = Math.max(1, Math.ceil(operationIncidents.length / incidentPageSize));
  const safeIncidentPage = Math.min(incidentPage, incidentPageCount - 1);
  const pagedIncidents = operationIncidents.slice(safeIncidentPage * incidentPageSize, (safeIncidentPage + 1) * incidentPageSize);
  const auditPageCount = Math.max(1, Math.ceil(operationAudits.length / auditPageSize));
  const safeAuditPage = Math.min(auditPage, auditPageCount - 1);
  const pagedAudits = operationAudits.slice(safeAuditPage * auditPageSize, (safeAuditPage + 1) * auditPageSize);

  // Company isolation (owner audit 13/10, Mission 4): ARBM products are independent projects. They are
  // not ZEVANORY certification targets, so they never appear as ZEVANORY P01 PARCIAL / P02 BLOQUEADO.
  // Nothing is deleted: the catalog and any approved offer stay untouched; only the scope is separated.
  const isExternalCertificationTarget = (name: string) => /^ARBM\b/i.test(String(name || '').trim());
  const externalCertificationTargets = useMemo(() => certificationTargets.filter(target => isExternalCertificationTarget(target.name)), [certificationTargets]);
  const activeCertificationTargets = useMemo(() => certificationTargets.filter(target => !['ZEVANORY ONE'].includes(target.name) && !isExternalCertificationTarget(target.name)), [certificationTargets]);
  const selectedCertificationTarget = useMemo(
    () => activeCertificationTargets.find(target => target.id === selectedTargetId) ?? activeCertificationTargets[0] ?? null,
    [activeCertificationTargets, selectedTargetId],
  );
  // No-scroll overview: render only the approval rows that fit the card; the rest is one click away.
  useEffect(() => {
    if (!sessionToken) return;
    let alive = true;
    const loadTruth = () => api.post<any>('/api/owner/command-center', { sessionToken }).then(({ data }) => {
      if (!alive) return;
      const snap = data?.snapshot;
      const prices: Record<string, number> = {};
      for (const p of snap?.catalog?.products || []) prices[p.slug] = Number(p.price);
      if (snap?.catalog?.subscription?.slug) prices[snap.catalog.subscription.slug] = Number(snap.catalog.subscription.price);
      const siteOpen = snap?.operations?.salesSwitch?.open === true && (snap?.operations?.buyFlow || []).length > 0 && snap.operations.buyFlow.every((b: any) => b.state === 'checkout');
      const open: Record<string, boolean> = {};
      for (const slug of Object.keys(prices)) {
        const hm = (snap?.operations?.hotmart || []).find((h: any) => h.slug === slug);
        open[slug] = siteOpen || Boolean(hm && hm.http === 200 && !hm.blockedText);
      }
      setLiveTruth({ prices, open, at: snap?.generatedAt || null });
    }).catch(() => {});
    loadTruth();
    const id = window.setInterval(loadTruth, 120000);
    return () => { alive = false; window.clearInterval(id); };
  }, [sessionToken]);

  const compactGovernance = viewportWidth <= 1100 || viewportHeight <= 900;
  // Paginação MEDIDA (como as demais listas): até 6 por página, menos quando nomes longos não cabem na área de trabalho.
  const certTargetPageSize = compactGovernance ? 1 : Math.max(1, Math.min(6, certTargetFit));
  const certTargetPageCount = Math.max(1, Math.ceil(activeCertificationTargets.length / certTargetPageSize));
  const safeCertTargetPage = Math.min(certTargetPage, certTargetPageCount - 1);
  const pagedCertificationTargets = activeCertificationTargets.slice(safeCertTargetPage * certTargetPageSize, (safeCertTargetPage + 1) * certTargetPageSize);
  const governancePageSize = viewportWidth <= 620 ? 1 : 2;
  const governancePageCount = selectedCertificationTarget ? Math.max(1, Math.ceil(selectedCertificationTarget.certification.pillars.length / governancePageSize)) : 1;
  const safeGovernancePage = Math.min(governancePage, governancePageCount - 1);
  const governancePillars = selectedCertificationTarget?.certification.pillars.slice(
    safeGovernancePage * governancePageSize,
    (safeGovernancePage + 1) * governancePageSize,
  ) ?? [];
  const openCertification = (product: Product) => {
    setSelectedTargetId(`product:${product.id}`);
    setGovernanceMode('certification');
    setGovernancePage(0);
    setView('governance');
  };

  // Session restoration never blocks PIN entry; protected content still requires ready.
  if (authState !== 'ready') return <LoginScreen onSuccess={handleLogin} restoringSession={authState === 'checking'} />;
  return (
    <div className={chatArea ? 'zpcAppShell hasOwnerChat chatArea' : 'zpcAppShell hasOwnerChat'}>
      <header className='topbar premiumShellTopbar' aria-label='Ações globais'>
        <div className='zpcSidebarBrand' aria-label='ZEVANORY'><img src='/brand/favicon.svg' alt='' width={32} height={32} />ZEVANORY</div>
        <div className='actions zpcHeaderActions'>
          <a
            className='secondary linkButton'
            href='/solucoes'
            target='_blank'
            rel='noreferrer'
            aria-label='Abrir página pública de vendas ZEVANORY'
            title='Abrir página pública de vendas ZEVANORY'
          >
            <ExternalLink size={17} />
            Página de vendas
          </a>
          <button
            className='secondary themeToggle'
            onClick={() => setTheme(current => current === 'dark' ? 'light' : 'dark')}
            aria-label={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
            title={theme === 'dark' ? 'Ativar tema claro' : 'Ativar tema escuro'}
          >
            {theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            {theme === 'dark' ? 'Tema claro' : 'Tema escuro'}
          </button>
          <span className='adminChip'><ShieldCheck size={15} />ACESSO ADMINISTRATIVO ATIVO</span>
          {view === 'products' && <button className='primary' onClick={openNew}><PackagePlus size={17} />Novo produto</button>}
          <button className='secondary' onClick={logout}><LogOut size={17} />Sair</button>
        </div>
      </header>

      {primaryArea === 'system' && (() => {
        const tv = trustView(globalTrust, globalTrustLoading);
        const g = tv.key !== 'noproof' && tv.key !== 'loading' ? globalTrust : null;
        const dash = tv.key === 'loading' ? 'CARREGANDO' : 'SEM PROVA';
        return <section className={'trustStrip ' + tv.key} aria-label='Estado global ZEVANORY' title={[tv.reason && 'Motivo: ' + tv.reason, canonicalSha ? 'Build do painel: ' + canonicalSha.slice(0, 12) : canonicalShaLoading ? 'Build do painel: carregando' : ''].filter(Boolean).join(' · ') || undefined}>
        <div className='trustState'>
          <ShieldCheck size={16} />
          <span>TRUST CHAIN</span>
          <strong>{tv.label}</strong>
        </div>
        <div title={g?.continuity ? `Canais de continuidade: ${g.continuity.channels.length}/${g.continuity.total} · mín ${g.continuity.required ?? '—'}` : undefined}><small>Quórum independente</small><b>{g ? (g.quorum.ok ? `${g.quorum.passed}/${g.quorum.total} · min ${g.quorum.required}` : 'NÃO PROVADO') : dash}</b></div>
        <div><small>ZEA-10 global</small><b>{g ? `${g.zea10.proven}/10 provados` : dash}</b></div>
        <div><small>SHA da prova</small><b>{g && g.sha ? g.sha.slice(0, 12) : dash}</b></div>
        <div><small>Motores</small><b>{g && g.engines.length ? `${g.engines.filter(item => item.state === 'GREEN').length}/${g.engines.length} GREEN` : dash}</b></div>
      </section>;
      })()}

      <nav className='zpcNavigation' aria-label='Áreas do ZEVANORY'>
        <div className='zpcNavGroup'>
          <button className={primaryArea === 'overview' ? 'tab active' : 'tab'} aria-pressed={primaryArea === 'overview'} onClick={() => navigatePrimary('overview')}><LayoutDashboard size={16} />Visão Geral</button>
          <button className={primaryArea === 'products' ? 'tab active' : 'tab'} aria-pressed={primaryArea === 'products'} onClick={() => navigatePrimary('products')}><ShoppingBag size={16} />Produtos</button>
          <button className={primaryArea === 'commercial' ? 'tab active' : 'tab'} aria-pressed={primaryArea === 'commercial'} onClick={() => navigatePrimary('commercial')}><Megaphone size={16} />Comercial</button>
          {primaryArea === 'commercial' && <div className='zpcNavSubmenu' aria-label='Subáreas comerciais'>
            <button className='zpcNavSubitem' aria-current={view === 'commercial' ? 'page' : undefined} onClick={() => setView('commercial')}>Resumo</button>
            <button className='zpcNavSubitem' aria-current={view === 'prospecting' ? 'page' : undefined} onClick={() => setView('prospecting')}>Prospecção</button>
            <button className='zpcNavSubitem' aria-current={view === 'crm' ? 'page' : undefined} onClick={() => setView('crm')}>CRM/Vendas</button>
          </div>}
          <button className={primaryArea === 'content' ? 'tab active' : 'tab'} aria-pressed={primaryArea === 'content'} onClick={() => navigatePrimary('content')}><Sparkles size={16} />Conteúdo</button>
          {primaryArea === 'content' && <div className='zpcNavSubmenu' aria-label='Subáreas de conteúdo'>
            <button className='zpcNavSubitem' aria-current={view === 'creatives' ? 'page' : undefined} onClick={() => setView('creatives')}>Criativos</button>
            <button className='zpcNavSubitem' aria-current={view === 'approvals' ? 'page' : undefined} onClick={() => setView('approvals')}>Aprovações</button>
            <button className='zpcNavSubitem' aria-current={view === 'publications' ? 'page' : undefined} onClick={() => setView('publications')}>Publicações</button>
          </div>}
          <button className={primaryArea === 'support' ? 'tab active' : 'tab'} aria-pressed={primaryArea === 'support'} onClick={() => navigatePrimary('support')}><Headphones size={16} />Atendimento</button>
          <button className={primaryArea === 'finance' ? 'tab active' : 'tab'} aria-pressed={primaryArea === 'finance'} onClick={() => navigatePrimary('finance')}><CircleDollarSign size={16} />Financeiro</button>
          {primaryArea === 'finance' && <div className='zpcNavSubmenu' aria-label='Subáreas financeiras'>
            <button className='zpcNavSubitem' aria-current={view === 'finance' ? 'page' : undefined} onClick={() => setView('finance')}>Movimentações</button>
            <button className='zpcNavSubitem' aria-current={view === 'cfo' ? 'page' : undefined} onClick={() => setView('cfo')}>ZEVANORY CFO</button>
          </div>}
          <button className={primaryArea === 'evidence' ? 'tab active' : 'tab'} aria-pressed={primaryArea === 'evidence'} onClick={() => navigatePrimary('evidence')}><FileCheck2 size={16} />Evidências</button>
          <button className={primaryArea === 'system' ? 'tab active' : 'tab'} aria-pressed={primaryArea === 'system'} onClick={() => navigatePrimary('system')}><RadioTower size={16} />Sistema</button>
          {primaryArea === 'system' && <div className='zpcNavSubmenu' aria-label='Subáreas do sistema'>
            <button className='zpcNavSubitem' aria-current={view === 'operations' ? 'page' : undefined} onClick={() => setView('operations')}>Saúde do sistema</button>
            <button className='zpcNavSubitem' aria-current={view === 'governance' ? 'page' : undefined} onClick={() => setView('governance')}>Qualidade e certificação</button>
            <button className='zpcNavSubitem' aria-current={view === 'channels' ? 'page' : undefined} onClick={() => setView('channels')}>Conectar canais</button>
          </div>}
        </div>
        {(() => {
          // Indicador da situação operacional: só a prova global de confiança já carregada (global-trust.json), sem estado fictício.
          const tv = trustView(globalTrust, globalTrustLoading);
          const label = tv.key === 'green' ? 'Sistema operacional' : tv.key === 'degraded' ? 'Sistema com alerta' : tv.key === 'blocked' ? 'Sistema bloqueado' : tv.key === 'loading' ? 'Verificando o sistema' : 'Sem prova de estado';
          const detail = tv.key === 'green' ? 'Prova de confiança válida' : tv.key === 'loading' ? 'Lendo a prova de confiança' : tv.reason || 'Prova de confiança indisponível';
          return <button type='button' className={'zpcNavStatus ' + tv.key} onClick={() => navigatePrimary('system')} title={detail} aria-label={label + ': ' + detail}>
            <ShieldCheck size={20} aria-hidden='true' />
            <span><b>{label}</b><small>{detail}</small></span>
            <i aria-hidden='true' />
          </button>;
        })()}
      </nav>

      <label className='areaSelectWrap'>
        <span>Área do Control Center</span>
        <select value={chatArea ? 'owner-chat' : view} onChange={event => { const value = event.target.value; if (value === 'owner-chat') { setChatArea(true); return; } setChatArea(false); setView(value as typeof view); }} aria-label='Selecionar área do Control Center'>
          <option value='owner-chat'>Epaminondas (chat)</option>
          <option value='overview'>Visão Geral</option>
          <option value='products'>Produtos</option>
          <optgroup label='Comercial'>
            <option value='commercial'>Resumo comercial</option>
            <option value='prospecting'>Prospecção</option>
            <option value='crm'>CRM/Vendas</option>
          </optgroup>
          <optgroup label='Conteúdo'>
            <option value='creatives'>Criativos</option>
            <option value='approvals'>Aprovações</option>
            <option value='publications'>Publicações</option>
          </optgroup>
          <option value='support'>Atendimento</option>
          <optgroup label='Financeiro'>
            <option value='finance'>Movimentações</option>
            <option value='cfo'>ZEVANORY CFO</option>
          </optgroup>
          <option value='evidence'>Evidências</option>
          <optgroup label='Sistema'>
            <option value='operations'>Saúde do sistema</option>
            <option value='governance'>Qualidade e certificação</option>
            <option value='channels'>Conectar canais</option>
          </optgroup>
        </select>
      </label>

      <main
        className={`zpcWorkspace shell shell-${view}`}
        data-compact-governance={compactGovernance ? 'true' : 'false'}
        data-bootstrap-ready={surfacePending ? 'false' : 'true'}
      >
      {surfacePending && (
        <section className='bootstrapSkeleton' role='status' aria-live='polite' aria-label='Carregando dados do painel'>
          <div className='skeletonLine wide' />
          <div className='skeletonLine medium' />
          <div className='skeletonCards' aria-hidden='true'>
            <span /><span /><span /><span />
          </div>
        </section>
      )}
      {primaryArea === 'commercial' && (
        <nav className='workspaceSubnav' aria-label='Seções comerciais'>
          <button className={view === 'commercial' ? 'filter active' : 'filter'} onClick={() => setView('commercial')}>Resumo comercial</button>
          <button className={view === 'prospecting' ? 'filter active' : 'filter'} onClick={() => setView('prospecting')}>Prospecção</button>
          <button className={view === 'crm' ? 'filter active' : 'filter'} onClick={() => setView('crm')}>CRM/Vendas</button>
        </nav>
      )}
      {primaryArea === 'content' && (
        <nav className='workspaceSubnav' aria-label='Seções de conteúdo'>
          <button className={view === 'creatives' ? 'filter active' : 'filter'} onClick={() => setView('creatives')}>Criativos</button>
          <button className={view === 'approvals' ? 'filter active' : 'filter'} onClick={() => setView('approvals')}>Aprovações</button>
          <button className={view === 'publications' ? 'filter active' : 'filter'} onClick={() => setView('publications')}>Publicações</button>
        </nav>
      )}
      {primaryArea === 'finance' && (
        <nav className='workspaceSubnav' aria-label='Seções financeiras'>
          <button className={view === 'finance' ? 'filter active' : 'filter'} onClick={() => setView('finance')}>Movimentações</button>
          <button className={view === 'cfo' ? 'filter active' : 'filter'} onClick={() => setView('cfo')}>ZEVANORY CFO</button>
        </nav>
      )}
      {primaryArea === 'system' && (
        <nav className='workspaceSubnav' aria-label='Seções do sistema'>
          <button className={view === 'operations' ? 'filter active' : 'filter'} onClick={() => setView('operations')}>Saúde do sistema</button>
          <button className={view === 'governance' ? 'filter active' : 'filter'} onClick={() => setView('governance')}>Qualidade e certificação</button>
          <button className={view === 'channels' ? 'filter active' : 'filter'} onClick={() => setView('channels')}>Conectar canais</button>
        </nav>
      )}
      {error && <div className='errorbox globalError'>{error}</div>}

      {(['commercial','creatives','approvals','publications','prospecting','crm','support','finance','evidence'] as const).includes(view as CommercialSection) && (
        <CommercialWorkspace
          section={view as CommercialSection}
          data={commercial}
          sessionToken={sessionToken}
          onRefresh={() => load()}
        />
      )}

      {view === 'cfo' && <CfoWorkspace data={cfo} />}
      {view === 'channels' && <OwnerChannelConnections sessionToken={sessionToken} />}

      {view === 'overview' && (
        <CommandCenter
          sessionToken={sessionToken}
          events={commercial?.events ?? []}
          onOpen={target => setView(target)}
        />
      )}

      {view === 'products' && (
        <>
          <section className='metrics'>
            {/* Distinct universes, never mixed: the official sales catalog (hourly buy-path proof),
                internal projects that are not sold, and the internal ZEES engineering certification. */}
            <div className='metric' title={liveTruth?.at ? `Prova horária do caminho de compra · ${new Date(liveTruth.at).toLocaleString('pt-BR')}` : 'Prova horária ainda não lida'}><span>Catálogo oficial à venda</span><strong>{liveTruth ? `${Object.values(liveTruth.open).filter(Boolean).length}/${Object.keys(liveTruth.prices).length}` : 'N/D'}</strong></div>
            <div className='metric' title='Cadastros do painel que não estão no catálogo oficial de vendas'><span>Projetos internos (não vendidos)</span><strong>{liveTruth ? activeProducts.filter(product => !(product.slug in liveTruth.prices)).length : 'N/D'}</strong></div>
            <div className='metric' title='Padrão interno de engenharia ZEES-16; não é condição para vender'><span>Certificação ZEES concluída</span><strong>{activeSummary.certified}/{activeSummary.total}</strong></div>
            <div className='metric' title='Todos os cadastros ativos do painel'><span>Cadastros no painel</span><strong>{activeSummary.total}</strong></div>
          </section>

          <section className='toolbar'>
            <div>
              <p className='kicker'>PORTFOLIO CENTRAL</p>
              <h2>Produtos e programas</h2>
            </div>
            <div className='toolbarControls'>
              <div className='filters'>
                <button className={filter === 'all' ? 'filter active' : 'filter'} onClick={() => { setFilter('all'); setProductPage(0); }}>Todos</button>
                <button className={filter === 'selling' ? 'filter active' : 'filter'} onClick={() => { setFilter('selling'); setProductPage(0); }}>Em venda</button>
                <button className={filter === 'blocked' ? 'filter active' : 'filter'} onClick={() => { setFilter('blocked'); setProductPage(0); }}>Pendentes</button>
                <button className={filter === 'archived' ? 'filter active' : 'filter'} onClick={() => { setFilter('archived'); setProductPage(0); }}>Arquivados</button>
              </div>
              <label className='productFilterSelect'>
                <span>Filtrar produtos</span>
                <select
                  value={filter}
                  aria-label='Filtrar produtos'
                  onChange={event => { setFilter(event.target.value as typeof filter); setProductPage(0); }}
                >
                  <option value='all'>Todos</option>
                  <option value='selling'>Em venda</option>
                  <option value='blocked'>Pendentes</option>
                  <option value='archived'>Arquivados</option>
                </select>
              </label>
              {productPageCount > 1 && <div className='pagination' aria-label='Paginação de produtos'>
                <button className='filter' onClick={() => setProductPage(Math.max(0, safeProductPage - 1))} disabled={safeProductPage === 0}>‹</button>
                <span>{safeProductPage + 1}/{productPageCount}</span>
                <button className='filter' onClick={() => setProductPage(Math.min(productPageCount - 1, safeProductPage + 1))} disabled={safeProductPage >= productPageCount - 1}>›</button>
              </div>}
            </div>
          </section>

          <section className='productGrid' data-single={productPageSize === 1 ? 'true' : undefined}>
            {pagedProducts.map(product => (
              <article className={product.status === 'archived' ? 'productCard archived' : 'productCard'} key={product.id}>
                <div className='productHead'>
                  <div>
                    <p className='productCategory'>{product.category}</p>
                    <h3>{product.name}</h3>
                  </div>
                  {(() => {
                    const official = Boolean(liveTruth && product.slug in liveTruth.prices);
                    if (liveTruth && !official) return <span className='saleBadge off' title='Fora do catálogo oficial de vendas'>PROJETO INTERNO</span>;
                    const on = official ? liveTruth!.open[product.slug] === true : product.salesEnabled;
                    return <span className={on ? 'saleBadge on' : 'saleBadge off'} title={official ? `Prova horária do caminho de compra (site e Hotmart) · ${liveTruth?.at ? new Date(liveTruth.at).toLocaleString('pt-BR') : ''}` : 'Cadastro interno'}>{on ? 'À VENDA' : 'VENDA OFF'}</span>;
                  })()}
                </div>
                <p className='productDescription productDescriptionPrimary'>{product.description || 'Sem descricao administrativa.'}</p>
                <div className='productFacts'>
                  <span><b>{liveTruth && liveTruth.prices[product.slug] ? formatMoney(liveTruth.prices[product.slug] * 100) : liveTruth ? 'Não vendido' : formatMoney(product.priceCents)}</b><small>{liveTruth && liveTruth.prices[product.slug] ? 'Preço oficial' : 'Preço'}</small></span>
                  <span><b>{liveTruth?.open[product.slug] ? 'À venda' : liveTruth && !(product.slug in liveTruth.prices) ? 'Projeto interno' : statusLabel(product.status)}</b><small>Status</small></span>
                  <span><b>{product.deliveryModel || 'N/D'}</b><small>Entrega</small></span>
                </div>
                <button
                  className='productDisclosureToggle secondary compact'
                  type='button'
                  onClick={() => setDetailProduct(product)}
                >
                  <span title='Padrão interno de engenharia; não decide se o produto pode ser vendido'>Engenharia ZEES {product.certification.summary.proved}/{product.certification.summary.applicable} · {product.certification.summary.blocked} pendentes</span>
                  <strong>Ver detalhes</strong>
                </button>
                {(() => {
                  // Lifecycle, each stage with its own proof: a checkout that opens does not mean the
                  // product passed the internal engineering certification, and vice versa.
                  const official = Boolean(liveTruth && product.slug in liveTruth.prices);
                  const stages: [string, boolean, string][] = [
                    ['Cadastro', true, 'Registrado no painel'],
                    ['Validado', official, official ? 'Na fonte oficial única (nome, preço e garantia conferidos a cada mudança)' : 'Fora do catálogo oficial'],
                    ['ZEES', product.certification.ready, `Certificação interna de engenharia: ${product.certification.summary.proved}/${product.certification.summary.applicable}`],
                    ['Publicado', official && Boolean(product.publicUrl), official ? 'Página pública no ar' : 'Sem página de venda'],
                    ['À venda', Boolean(liveTruth?.open[product.slug]), liveTruth?.open[product.slug] ? 'Caminho de compra aberto na prova horária' : 'Não habilitado para venda'],
                  ];
                  return <div className='gateRow' aria-label='Etapas do produto'>{stages.map(([label, ok, why]) => <span key={label} className={ok ? 'gate ok' : 'gate'} title={why}>{label}</span>)}</div>;
                })()}
                <div className='productActions'>
                  <button className='secondary compact' aria-label='Abrir certificação' title='Certificação' onClick={() => openCertification(product)}><ShieldCheck size={14} />Certificação</button>
                  <button className='secondary compact' aria-label='Editar produto' title='Editar' onClick={() => openEdit(product)}><Pencil size={14} />Editar</button>
                  {product.publicUrl && <a className='secondary compact linkButton' aria-label='Abrir página pública do produto' title='Página pública' href={product.publicUrl} target='_blank' rel='noreferrer'><ExternalLink size={14} />Pagina</a>}
                  {product.status !== 'archived' && <button className='ghost compact' aria-label='Arquivar produto' title='Arquivar' onClick={() => archiveProduct(product)} disabled={busy}><Archive size={14} />Arquivar</button>}
                </div>
              </article>
            ))}
          </section>
        </>
      )}

      {view === 'operations' && (
        <section className='opsGrid'>
          <div className='panel'>
            <div className='panelhead'>
              <div><p className='kicker'>ACOES PROTEGIDAS</p><h2>Motor operacional</h2></div>
              <div className='actions'>
                <button className='secondary compact' onClick={() => runGovernance('/api/telemetry/refresh')} disabled={busy}><RadioTower size={15} />Telemetria</button>
                <button className='primary compact' onClick={() => runGovernance('/api/audit/run')} disabled={busy}><RefreshCw size={15} className={busy ? 'spin' : ''} />Auditoria</button>
              </div>
            </div>
            <div className='operationSummary'>
              {viewportWidth <= 700
                ? <><button type='button' className={opsFeed === 'incidents' ? 'filter active' : 'filter'} aria-pressed={opsFeed === 'incidents'} onClick={() => setOpsFeed('incidents')}>Incidentes <b>{operationIncidents.length}</b></button>
                    <button type='button' className={opsFeed === 'audits' ? 'filter active' : 'filter'} aria-pressed={opsFeed === 'audits'} onClick={() => setOpsFeed('audits')}>Auditorias <b>{operationAudits.length}</b></button></>
                : <><span>Incidentes <b>{operationIncidents.length}</b></span>
                    <span>Auditorias <b>{operationAudits.length}</b></span></>}
              <span>Melhorias <b>{shellDashboard.improvements.length}</b></span>
            </div>
          </div>
          {(viewportWidth > 700 || opsFeed === 'incidents') && <div className='panel'>
            <div className='panelhead'><div><p className='kicker'>INCIDENTES</p><h2>Fila operacional</h2></div><div className='opsPager'>{incidentPageCount > 1 && <><button className='secondary compact' onClick={() => setIncidentPage(Math.max(0, safeIncidentPage - 1))} disabled={safeIncidentPage === 0}>‹</button><strong>{safeIncidentPage + 1}/{incidentPageCount}</strong><button className='secondary compact' onClick={() => setIncidentPage(Math.min(incidentPageCount - 1, safeIncidentPage + 1))} disabled={safeIncidentPage >= incidentPageCount - 1}>›</button></>}<AlertTriangle size={20} /></div></div>
            <FitList className='feed' total={operationIncidents.length} max={operationsPageSize} onFit={setIncidentFit}>
              {operationIncidents.length === 0
                ? <div className='empty'>Nenhum incidente registrado.</div>
                : pagedIncidents.map(item => (
                  <article className={`feeditem ${item.severity}`} key={item.id}>
                    <div><strong>{item.title}</strong><p>{item.system} · {item.detail}{item.count > 1 ? ` · registrado ${item.count} vezes, última em ${item.lastAt ? new Date(item.lastAt).toLocaleString('pt-BR') : 'data desconhecida'}` : ''}</p></div>
                    <span className='state proposed'>{item.state === 'watching' ? 'EM OBSERVAÇÃO' : item.state === 'open' ? 'ABERTO' : item.state}</span>
                  </article>
                ))}
            </FitList>
          </div>}
          {(viewportWidth > 700 || opsFeed === 'audits') && <div className='panel'>
            <div className='panelhead'><div><p className='kicker'>AUDITORIA</p><h2>Achados recentes</h2></div><div className='opsPager'>{auditPageCount > 1 && <><button className='secondary compact' onClick={() => setAuditPage(Math.max(0, safeAuditPage - 1))} disabled={safeAuditPage === 0}>‹</button><strong>{safeAuditPage + 1}/{auditPageCount}</strong><button className='secondary compact' onClick={() => setAuditPage(Math.min(auditPageCount - 1, safeAuditPage + 1))} disabled={safeAuditPage >= auditPageCount - 1}>›</button></>}<ShieldCheck size={20} /></div></div>
            <FitList className='feed' total={operationAudits.length} max={operationsPageSize} onFit={setAuditFit}>
              {operationAudits.length === 0
                ? <div className='empty'>Execute uma auditoria para gerar novos achados.</div>
                : pagedAudits.map(item => (
                  <article className={`feeditem ${item.severity}`} key={item.id}>
                    <div><strong>{item.title}</strong><p>{item.system} · {item.detail}{item.count > 1 ? ` · ${item.count}×` : ''}</p></div>
                    <time>{new Date(item.createdAt).toLocaleString('pt-BR')}</time>
                  </article>
                ))}
            </FitList>
          </div>}
        </section>
      )}

      {view === 'governance' && (
        <section className='governanceStack'>
          <section className='panel governanceHero'>
            <div className='panelhead'>
              <div><p className='kicker'>ZEES-16 · ZEVANORY ENGINEERING EXCELLENCE STANDARD</p><h2>Governanca e certificacao central</h2></div>
              <ShieldCheck size={21} />
            </div>
            {compactGovernance ? (
              <details className='governanceAbout'>
                <summary>Sobre o padrão ZEES-16</summary>
                <p className='productDescription'>O ZEA-10 legado foi incorporado ao ZEES-16. Os 16 selos P01–P16 refletem diretamente o estado das evidências: verde somente quando PROVADO; parcial, bloqueado e N/A permanecem visualmente distintos e fail-closed.</p>
              </details>
            ) : (
              <p className='productDescription'>O ZEA-10 legado foi incorporado ao ZEES-16. Os 16 selos P01–P16 refletem diretamente o estado das evidências: verde somente quando PROVADO; parcial, bloqueado e N/A permanecem visualmente distintos e fail-closed.</p>
            )}
            <div className='standardStrip'><span><b>16</b>Pilares</span><span><b>247</b>Controles-base</span><span title={externalCertificationTargets.length ? 'Fora do escopo ZEVANORY (projetos externos): ' + externalCertificationTargets.map(target => target.name).join(', ') : undefined} aria-label={`${activeCertificationTargets.length} alvos ZEVANORY` + (externalCertificationTargets.length ? `; ${externalCertificationTargets.length} projeto(s) externo(s) fora do escopo` : '')}><b>{activeCertificationTargets.length}</b>Alvos ZEVANORY</span><span><b>FAIL-CLOSED</b>Regra global</span></div>
          </section>
          {governanceMode === 'certification' && <section className='certWorkspace'>
            {compactGovernance && (
              <label className='certTargetSelectWrap'>
                <span>Alvo ZEES-16</span>
                <select
                  value={selectedCertificationTarget?.id ?? ''}
                  onChange={event => { setSelectedTargetId(event.target.value); setGovernancePage(0); setGovernanceSectionPage('summary'); }}
                  aria-label='Selecionar alvo ZEES-16'
                >
                  {activeCertificationTargets.map(target => <option key={target.id} value={target.id}>{target.name}</option>)}
                </select>
              </label>
            )}
            <aside className='panel certSidebar'>
              <p className='kicker'>ESCOPO ZEES-16</p><h2>Sistemas e produtos</h2>
              <FitList className='certProductList' total={activeCertificationTargets.length} max={6} onFit={setCertTargetFit}>
                {pagedCertificationTargets.map(target => (
                  <button key={target.id} title={target.name} className={selectedCertificationTarget?.id === target.id ? 'certProductButton active' : 'certProductButton'} onClick={() => { setSelectedTargetId(target.id); setGovernancePage(0); }}>
                    <span><b>{target.name}</b><small>{target.kind} · {certificationProfileLabel(target.certification.profile)}</small></span><strong>{target.certification.summary.proved}/{target.certification.summary.applicable}</strong>
                  </button>
                ))}
              </FitList>
              <div className='certTargetPager'>
                <button className='secondary compact' onClick={() => setCertTargetPage(Math.max(0, safeCertTargetPage - 1))} disabled={safeCertTargetPage === 0}>‹</button>
                <strong>{safeCertTargetPage + 1}/{certTargetPageCount}</strong>
                <button className='secondary compact' onClick={() => setCertTargetPage(Math.min(certTargetPageCount - 1, safeCertTargetPage + 1))} disabled={safeCertTargetPage >= certTargetPageCount - 1}>›</button>
              </div>
            </aside>
            <div className='certDetail' data-page={compactGovernance ? governanceSectionPage : 'all'}>
              {compactGovernance && (
                <nav className='governanceSectionPager' aria-label='Páginas da certificação'>
                  <button className={governanceSectionPage === 'summary' ? 'filter active' : 'filter'} aria-pressed={governanceSectionPage === 'summary'} onClick={() => setGovernanceSectionPage('summary')}>Resumo</button>
                  <button className={governanceSectionPage === 'pillars' ? 'filter active' : 'filter'} aria-pressed={governanceSectionPage === 'pillars'} onClick={() => setGovernanceSectionPage('pillars')}>Pilares</button>
                </nav>
              )}
              {selectedCertificationTarget && governanceMode === 'certification' && <>
                <section className='panel certSummaryPanel'>
                  <div className='certTitleRow'>
                    <div><p className='kicker'>{selectedCertificationTarget.certification.version} · {selectedCertificationTarget.kind}</p><h2 className='certTargetName'>{selectedCertificationTarget.name}</h2><p>{certificationProfileLabel(selectedCertificationTarget.certification.profile)}</p></div>
                    <div className='certActions'>
                      <span className={selectedCertificationTarget.certification.ready ? 'certSeal ready' : 'certSeal blocked'}>{selectedCertificationTarget.certification.ready ? 'CERTIFICADO' : 'NÃO CERTIFICADO'}</span>
                      <button className='secondary compact' onClick={runCertificationBatch} disabled={busy}><RefreshCw size={14} className={busy ? 'spin' : ''} />{busy ? 'Executando lote...' : 'Certificar todos'}</button>
                      <button className='primary compact' onClick={runCertification} disabled={busy}><RefreshCw size={14} className={busy ? 'spin' : ''} />{busy ? 'Executando P01–P16...' : 'Executar certificação'}</button>
                    </div>
                  </div>
                  <div className='certSummaryGrid'>
                    <span><b>{selectedCertificationTarget.certification.summary.proved}</b><small>Provados</small></span>
                    <span><b>{selectedCertificationTarget.certification.summary.partial}</b><small>Parciais</small></span>
                    <span><b>{selectedCertificationTarget.certification.summary.blocked}</b><small>Bloqueados</small></span>
                    <span><b>{selectedCertificationTarget.certification.summary.na}</b><small>N/A justificado</small></span>
                    <span><b>{selectedCertificationTarget.certification.evidenceCount}</b><small>Evidencias</small></span>
                    <span><b>{selectedCertificationTarget.certification.summary.provedControls}/{selectedCertificationTarget.certification.summary.applicableControls}</b><small>Controles provados</small></span>
                  </div>
                  {shellDashboard.certificationRuns?.find(run => run.targetId === selectedCertificationTarget.id) && (() => {
                    const run = shellDashboard.certificationRuns!.find(item => item.targetId === selectedCertificationTarget.id)!;
                    return <div className='certRunStrip'><span><b>Última execução</b>{run.status.toUpperCase()}</span><span><b>Release</b>{run.releaseFingerprint}</span><span><b>SHA</b>{run.sourceSha.slice(0, 12)}</span><span><b>Pilares</b>{run.completedPillars}/16</span></div>;
                  })()}
                  {!selectedCertificationTarget.certification.ready && (compactGovernance
                    ? <details className='rootBlockerDetails'><summary>Bloqueador raiz</summary><div className='rootBlocker'><AlertTriangle size={16} /><span>{selectedCertificationTarget.certification.rootBlocker}</span></div></details>
                    : <div className='rootBlocker'><AlertTriangle size={16} /><span><b>Bloqueador raiz</b>{selectedCertificationTarget.certification.rootBlocker}</span></div>)}
                </section>
                <div className='governancePager'>
                  <button className='secondary compact' onClick={() => setGovernancePage(Math.max(0, safeGovernancePage - 1))} disabled={safeGovernancePage === 0}>Anterior</button>
                  <strong>Pilares {safeGovernancePage * governancePageSize + 1}–{Math.min((safeGovernancePage + 1) * governancePageSize, selectedCertificationTarget.certification.pillars.length)} de {selectedCertificationTarget.certification.pillars.length}</strong>
                  <button className='secondary compact' onClick={() => setGovernancePage(Math.min(governancePageCount - 1, safeGovernancePage + 1))} disabled={safeGovernancePage >= governancePageCount - 1}>Próximos</button>
                  <button className='secondary compact' onClick={() => setGovernanceMode('sources')}>Fontes e telemetria</button>
                </div>
                <section className='pillarGrid'>
                  {governancePillars.map(pillar => (
                    <article className={`pillarCard ${pillar.status}`} key={pillar.id}>
                      <button
                        type='button'
                        className='pillarDisclosureToggle'
                        aria-expanded={expandedPillarIds.has(pillar.id)}
                        onClick={() => togglePillarDetails(pillar.id)}
                      >
                        <span className='pillarDisclosureIdentity'>
                          <span className='pillarIndex'>{pillar.id}</span>
                          <strong>{pillar.name}</strong>
                        </span>
                        <span className='pillarDisclosureState'>
                          <span className={`pillarStatus ${pillar.status}`}>{certificationStatusLabel(pillar.status)}</span>
                          <small>{pillar.controls} controles · {pillar.evidence.length} evidências</small>
                        </span>
                      </button>
                      <div className={expandedPillarIds.has(pillar.id) ? 'pillarDisclosureBody expanded' : 'pillarDisclosureBody'}>
                        <p>{pillar.rationale}</p>
                        <div className='pillarMeta'><span>{pillar.controls} controles</span><span>{pillar.evidence.length} evidencias</span></div>
                        {pillar.blocker && pillar.status !== 'proved' && pillar.status !== 'na' && <div className='pillarBlocker'>{pillar.blocker}</div>}
                        {pillar.evidence.length > 0 && (
                          <div className='pillarEvidence'>
                            {pillar.evidence.slice(0, 3).map((item, index) => <span key={index}><CheckCircle2 size={11} />{item}</span>)}
                          </div>
                        )}
                      </div>
                    </article>
                  ))}
                </section>
              </>}
            </div>
          </section>}
          {governanceMode === 'sources' && <section className='panel sourcePanel'>
            <div className='panelhead'>
              <div><p className='kicker'>SISTEMAS FONTE · EVIDENCIA OPERACIONAL</p><h2>Telemetria e provas monitoradas</h2></div>
              <div className='actions'>
                <button className='secondary compact' onClick={() => setGovernanceMode('certification')}>Voltar à certificação</button>
                <button className='secondary compact' onClick={() => runGovernance('/api/telemetry/refresh')} disabled={busy}><RadioTower size={15} />Telemetria</button>
                <button className='primary compact' onClick={() => runGovernance('/api/audit/run')} disabled={busy}><RefreshCw size={15} className={busy ? 'spin' : ''} />Auditoria</button>
              </div>
            </div>
            <p className='productDescription'>Fonte operacional separada da certificacao: evidencias so promovem pilares quando explicitamente vinculadas ao produto e release.</p>
            <div className='systems'>
              {shellDashboard.systems.map(system => (
                <article className='system' key={system.id}>
                  <div className='systemtop'>
                    <div><h3>{system.name}</h3><p>{system.domain}</p></div>
                    <span className={system.status === 'healthy' ? 'pill ok' : system.status === 'attention' ? 'pill warn' : 'pill neutral'}>{system.status === 'healthy' ? 'Fonte provada' : system.status === 'attention' ? 'Atencao' : 'Integracao'}</span>
                  </div>
                  <div className='scoreline'><div><span>Score operacional</span><strong>{system.score}%</strong></div><div className='bar'><i style={{ width: `${system.score}%` }} /></div></div>
                  <div className='systemmeta'><span>Gate: <b>{system.gate}</b></span><span>CI/CD: <b>{system.ci ?? 'N/D'}</b></span><span>SHA: <b>{system.sha ? system.sha.slice(0, 10) : 'N/D'}</b></span></div>
                  <div className='evidence'>{system.evidence.slice(-4).map((item, index) => <span key={index}><CheckCircle2 size={13} />{item}</span>)}</div>
                </article>
              ))}
            </div>
          </section>}
        </section>
      )}

      {detailProduct && (
        <div className='modalBackdrop' role='presentation' onMouseDown={event => { if (event.target === event.currentTarget) setDetailProduct(null); }}>
          <section className='modal' role='dialog' aria-modal='true' aria-labelledby='product-detail-title'>
            <div className='modalHead'>
              <div>
                <p className='kicker'>{detailProduct.category || 'PRODUTO'}</p>
                <h2 id='product-detail-title'>{detailProduct.name}</h2>
              </div>
              <button className='iconButton' onClick={() => setDetailProduct(null)} aria-label='Fechar'><X size={20} /></button>
            </div>
            <p className='productDescription'>{detailProduct.description || 'Sem descricao administrativa.'}</p>
            <div className='productFacts'>
              <span><b>{formatMoney(detailProduct.priceCents)}</b><small>Preco</small></span>
              <span><b>{statusLabel(detailProduct.status)}</b><small>Status</small></span>
              <span><b>{detailProduct.deliveryModel || 'N/D'}</b><small>Entrega</small></span>
              <span><b>{detailProduct.salesEnabled ? 'Ativa' : 'Desligada'}</b><small>Venda</small></span>
            </div>
            <div className='gateRow'>
              <span className={detailProduct.gates.legal ? 'gate ok' : 'gate'}>Legal</span>
              <span className={detailProduct.gates.payment ? 'gate ok' : 'gate'}>Pagamento</span>
              <span className={detailProduct.gates.fulfillment ? 'gate ok' : 'gate'}>Entrega</span>
              <span className={detailProduct.gates.support ? 'gate ok' : 'gate'}>Suporte</span>
            </div>
            {detailProduct.channels.length > 0 && <p><small>Canais: {detailProduct.channels.join(', ')}</small></p>}
            {detailProduct.blockers.length > 0 && <p><small>Pendencias: {detailProduct.blockers.slice(0, 6).join(' · ')}</small></p>}
            <p><small>Qualidade ZEES: {detailProduct.certification.summary.proved}/{detailProduct.certification.summary.applicable} provados · {detailProduct.certification.summary.blocked} bloqueados</small></p>
            <div className='modalActions'>
              {detailProduct.publicUrl && <a className='secondary linkButton' href={detailProduct.publicUrl} target='_blank' rel='noreferrer'><ExternalLink size={14} />Pagina publica</a>}
              <button className='secondary' onClick={() => { const p = detailProduct; setDetailProduct(null); openCertification(p); }}><ShieldCheck size={14} />Certificação</button>
              <button className='primary' onClick={() => { const p = detailProduct; setDetailProduct(null); openEdit(p); }}><Pencil size={14} />Editar</button>
            </div>
          </section>
        </div>
      )}

      {formOpen && (
        <div className='modalBackdrop' role='presentation' onMouseDown={event => { if (event.target === event.currentTarget) setFormOpen(false); }}>
          <section className='modal' role='dialog' aria-modal='true' aria-labelledby='product-modal-title'>
            <div className='modalHead'>
              <div>
                <p className='kicker'>{editing ? 'EDICAO ADMINISTRATIVA' : 'NOVO PRODUTO'}</p>
                <h2 id='product-modal-title'>{editing ? editing.name : 'Cadastrar produto'}</h2>
              </div>
              <button className='iconButton' onClick={() => setFormOpen(false)} aria-label='Fechar'><X size={20} /></button>
            </div>

            <div className='formGrid'>
              <label>Nome<input value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} /></label>
              <label>Slug<input value={form.slug} onChange={event => setForm({ ...form, slug: event.target.value })} placeholder='meu-produto' /></label>
              <label>Categoria<input value={form.category} onChange={event => setForm({ ...form, category: event.target.value })} /></label>
              <label>Preco (R$)<input value={form.price} onChange={event => setForm({ ...form, price: event.target.value })} placeholder='Ex.: 199,90' inputMode='decimal' /></label>
              <label className='span2'>Descricao<textarea value={form.description} onChange={event => setForm({ ...form, description: event.target.value })} /></label>
              <label className='span2'>Pagina publica<input value={form.publicUrl} onChange={event => setForm({ ...form, publicUrl: event.target.value })} placeholder='https://...' /></label>
              <label className='span2'>Checkout<input value={form.checkoutUrl} onChange={event => setForm({ ...form, checkoutUrl: event.target.value })} placeholder='https://...' /></label>
              <label>Modelo de entrega<input value={form.deliveryModel} onChange={event => setForm({ ...form, deliveryModel: event.target.value })} /></label>
              <label>Status
                <select value={form.status} onChange={event => setForm({ ...form, status: event.target.value as ProductStatus })}>
                  <option value='draft'>Rascunho</option>
                  <option value='validation'>Em validacao</option>
                  <option value='ready'>Pronto</option>
                  <option value='blocked'>Bloqueado</option>
                  <option value='archived'>Arquivado</option>
                </select>
              </label>
              <label className='span2'>Canais, separados por virgula<input value={form.channels} onChange={event => setForm({ ...form, channels: event.target.value })} placeholder='Site, Instagram, WhatsApp' /></label>
              <label className='span2'>Notas administrativas<textarea value={form.notes} onChange={event => setForm({ ...form, notes: event.target.value })} /></label>
            </div>

            <div className='auditEditor'>
              <div><p className='kicker'>AUDITORIA ZERO-TOLERANCE</p><h3>Notas técnicas de 1 a 10</h3><p>Deixe vazio quando ainda não houver prova reproduzível. A nota geral é calculada automaticamente pela média dos quatro critérios.</p></div>
              <label>Engenharia<input type='number' min='1' max='10' step='0.1' value={form.audit.engineering} onChange={event => setForm({ ...form, audit: { ...form.audit, engineering: event.target.value } })} /></label>
              <label>Infra / Performance<input type='number' min='1' max='10' step='0.1' value={form.audit.infrastructure} onChange={event => setForm({ ...form, audit: { ...form.audit, infrastructure: event.target.value } })} /></label>
              <label>UI / UX<input type='number' min='1' max='10' step='0.1' value={form.audit.ux} onChange={event => setForm({ ...form, audit: { ...form.audit, ux: event.target.value } })} /></label>
              <label>Observabilidade<input type='number' min='1' max='10' step='0.1' value={form.audit.observability} onChange={event => setForm({ ...form, audit: { ...form.audit, observability: event.target.value } })} /></label>
            </div>

            <div className='gateBox'>
              <div><p className='kicker'>GATES COMERCIAIS</p><h3>Venda so pode ser ativada com todos validados</h3></div>
              <label className='check'><input type='checkbox' checked={form.gates.legal} onChange={event => setForm({ ...form, gates: { ...form.gates, legal: event.target.checked } })} />Legal</label>
              <label className='check'><input type='checkbox' checked={form.gates.payment} onChange={event => setForm({ ...form, gates: { ...form.gates, payment: event.target.checked } })} />Pagamento</label>
              <label className='check'><input type='checkbox' checked={form.gates.fulfillment} onChange={event => setForm({ ...form, gates: { ...form.gates, fulfillment: event.target.checked } })} />Entrega</label>
              <label className='check'><input type='checkbox' checked={form.gates.support} onChange={event => setForm({ ...form, gates: { ...form.gates, support: event.target.checked } })} />Suporte</label>
              <label className='saleSwitch'><input type='checkbox' checked={form.salesEnabled} onChange={event => setForm({ ...form, salesEnabled: event.target.checked })} /><span>Venda ativa</span></label>
            </div>

            <div className='modalActions'>
              <button className='secondary' onClick={() => setFormOpen(false)}>Cancelar</button>
              <button className='primary' onClick={saveProduct} disabled={busy}>{busy ? 'Salvando...' : 'Salvar produto'}</button>
            </div>
          </section>
        </div>
      )}
      </main>

      <aside className='zpcChatColumn' aria-label='Epaminondas'>
        <OwnerChatDock ref={ownerChatRef} sessionToken={sessionToken} theme={theme} />
      </aside>
    </div>
  );
}

export default App;
