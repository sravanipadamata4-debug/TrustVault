import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Database,
  Eye,
  FileKey2,
  Fingerprint,
  Lock,
  Menu,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  UserCheck,
  X,
  Zap,
} from 'lucide-react';
import { ParticleBackground } from './ParticleBackground';

interface LandingPageProps {
  onLoginClick: () => void;
  onRegisterClick: () => void;
}

const FEATURES = [
  {
    icon: Lock,
    title: 'End-to-End Access Control',
    description:
      'Every document is private by default. Every request is verified server-side against ownership and active share grants—never hidden behind UI-only checks.',
    accent: 'from-blue-500/20 to-cyan-500/10 text-blue-400 border-blue-500/30',
  },
  {
    icon: Zap,
    title: 'Instant Access Revocation',
    description:
      'Revoking a recipient immediately invalidates document IDs, direct download endpoints, and share tokens—with no-store cache headers to block stale copies.',
    accent: 'from-rose-500/20 to-violet-500/10 text-rose-400 border-rose-500/30',
  },
  {
    icon: Database,
    title: 'Secure Document Storage',
    description:
      'Documents are stored off-webroot in PostgreSQL/SQLite blob storage with SHA-256 integrity checksums and sanitized headers to prevent XSS and path traversal.',
    accent: 'from-cyan-500/20 to-blue-500/10 text-cyan-400 border-cyan-500/30',
  },
  {
    icon: Fingerprint,
    title: 'Tamper-Evident Audit Logs',
    description:
      'Every login, upload, share, view, download, revoke, and delete writes a SHA-256 hash-chained entry protected by append-only database triggers.',
    accent: 'from-violet-500/20 to-purple-500/10 text-violet-400 border-violet-500/30',
  },
  {
    icon: UserCheck,
    title: 'Role-Based Permissions',
    description:
      'Enforce View-Only vs. Can-Download access at the API layer. Only document owners (or seeded admins) can share, revoke, delete, or read audit trails.',
    accent: 'from-emerald-500/20 to-cyan-500/10 text-emerald-400 border-emerald-500/30',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Upload Privately',
    description:
      'Drop confidential files into your vault. Each document receives a non-sequential UUIDv4 and remains unreachable to everyone except you.',
  },
  {
    step: '02',
    title: 'Grant View or Download',
    description:
      'Authorize specific colleagues by email with strict View-Only or Can-Download rights. Share links stay bound to the recipient’s authenticated session.',
  },
  {
    step: '03',
    title: 'Verify & Revoke Anytime',
    description:
      'Track every read, download, and blocked access attempt in the immutable timeline. One click revokes access across all endpoints instantaneously.',
  },
];

export function LandingPage({ onLoginClick, onRegisterClick }: LandingPageProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [parallax, setParallax] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const isTouch = window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    if (reducedMotion || isTouch) return;

    function onMouseMove(e: MouseEvent) {
      const nx = (e.clientX / window.innerWidth - 0.5) * 2;
      const ny = (e.clientY / window.innerHeight - 0.5) * 2;
      setParallax({ x: nx, y: ny });
    }

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMouseMove);
  }, []);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#040814] text-slate-100">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-800/80 bg-[#060a14]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3.5 sm:px-6 lg:px-8">
          <a href="#top" className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-white">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-violet-500 to-cyan-400 shadow-lg shadow-blue-500/25">
              <ShieldCheck className="h-5 w-5 text-white" />
            </span>
            <span>TrustVault</span>
          </a>

          <nav className="hidden items-center gap-8 text-sm font-medium text-slate-300 md:flex">
            <a href="#features" className="transition hover:text-white">
              Features
            </a>
            <a href="#how-it-works" className="transition hover:text-white">
              How It Works
            </a>
            <a href="#security" className="transition hover:text-white">
              Security Guarantees
            </a>
          </nav>

          <div className="hidden items-center gap-3 md:flex">
            <button
              type="button"
              onClick={onLoginClick}
              className="rounded-xl border border-slate-700/80 bg-slate-900/70 px-4 py-2 text-sm font-semibold text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={onRegisterClick}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-blue-600 via-violet-600 to-cyan-600 px-4 py-2 text-sm font-semibold text-white shadow-lg shadow-blue-600/25 transition hover:brightness-110"
            >
              Get Started <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="rounded-lg border border-slate-800 bg-slate-900/70 p-2 text-slate-300 md:hidden"
            aria-label="Toggle menu"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen && (
          <div className="border-t border-slate-800 bg-[#080d1a] px-4 py-4 md:hidden">
            <div className="flex flex-col gap-3 text-sm font-medium text-slate-300">
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-slate-800/70 hover:text-white"
              >
                Features
              </a>
              <a
                href="#how-it-works"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-slate-800/70 hover:text-white"
              >
                How It Works
              </a>
              <a
                href="#security"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg px-2 py-1.5 hover:bg-slate-800/70 hover:text-white"
              >
                Security Guarantees
              </a>
              <div className="mt-2 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onLoginClick();
                  }}
                  className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-sm font-semibold text-slate-200"
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    onRegisterClick();
                  }}
                  className="rounded-xl bg-gradient-to-r from-blue-600 to-violet-600 px-3 py-2 text-sm font-semibold text-white"
                >
                  Get Started
                </button>
              </div>
            </div>
          </div>
        )}
      </header>

      {/* Hero Section with Interactive Particle Canvas, Aurora & Parallax Layers */}
      <section id="top" className="relative overflow-hidden border-b border-slate-800/60">
        {/* Layer 1: Deep Midnight Navy + Slowly Moving Aurora Gradients (Parallax) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-transform duration-300 ease-out"
          style={{
            transform: `translate3d(${(parallax.x * -14).toFixed(1)}px, ${(parallax.y * -10).toFixed(1)}px, 0)`,
          }}
        >
          <div className="animate-aurora-a absolute -left-32 -top-28 h-[480px] w-[480px] rounded-full bg-blue-600/20 blur-[120px]" />
          <div className="animate-aurora-b absolute -right-24 top-8 h-[460px] w-[460px] rounded-full bg-violet-600/20 blur-[125px]" />
          <div className="animate-aurora-a absolute bottom-0 left-1/3 h-[340px] w-[440px] rounded-full bg-cyan-500/10 blur-[110px]" />
        </div>

        {/* Layer 2: Subtle Glowing Cybersecurity Grid (Parallax) */}
        <div
          aria-hidden="true"
          className="cyber-grid-overlay pointer-events-none absolute inset-0 transition-transform duration-500 ease-out"
          style={{
            transform: `translate3d(${(parallax.x * 8).toFixed(1)}px, ${(parallax.y * 6).toFixed(1)}px, 0)`,
          }}
        />

        {/* Layer 3: Interactive HTML5 Canvas Particle Network */}
        <ParticleBackground />

        {/* Layer 4: Soft Radial Spotlight behind Hero Heading */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-1/4 top-1/3 h-80 w-80 -translate-x-1/2 -translate-y-1/2 rounded-full bg-blue-500/15 blur-[100px]"
        />

        <div className="relative z-10 mx-auto max-w-7xl px-4 pb-20 pt-14 sm:px-6 sm:pt-20 lg:px-8 lg:pb-24">
          <div className="grid items-center gap-12 lg:grid-cols-12">
            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-cyan-400/30 bg-slate-900/60 px-3.5 py-1.5 text-xs font-semibold text-cyan-300 backdrop-blur-md">
                <Sparkles className="h-3.5 w-3.5 text-cyan-400" />
                Server-Enforced Confidentiality · Tamper-Evident Ledger
              </div>

              <h1 className="mt-5 text-4xl font-extrabold tracking-tight text-white sm:text-5xl lg:text-6xl">
                Your Documents.{' '}
                <span className="bg-gradient-to-r from-blue-400 via-violet-400 to-cyan-300 bg-clip-text text-transparent">
                  Your Control.
                </span>{' '}
                Your Security.
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Share confidential files with specific colleagues using strict View or Download permissions.
                Every request is verified on the server, every revocation terminates access immediately,
                and every action is sealed into a SHA-256 hash-chained audit trail.
              </p>

              <div className="mt-8 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={onRegisterClick}
                  className="inline-flex items-center gap-2 rounded-xl border border-cyan-400/35 bg-gradient-to-r from-blue-600/90 via-violet-600/90 to-cyan-500/90 px-6 py-3.5 text-sm font-semibold text-white shadow-xl shadow-blue-600/30 backdrop-blur-md transition hover:scale-[1.01] hover:brightness-110"
                >
                  Get Started <ArrowRight className="h-4 w-4" />
                </button>
                <a
                  href="#features"
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-500/40 bg-slate-900/45 px-6 py-3.5 text-sm font-semibold text-slate-100 shadow-lg backdrop-blur-xl transition hover:border-cyan-400/50 hover:bg-slate-800/60"
                >
                  Explore Features
                </a>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Server-side scrypt &amp; HttpOnly sessions
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" /> DB append-only triggers
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-4 w-4 text-emerald-400" /> Instant token invalidation
                </span>
              </div>
            </div>

            {/* Futuristic 3D Digital Document Shield Visual */}
            <div className="lg:col-span-6">
              <div className="relative mx-auto max-w-lg">
                {/* Ambient Halo behind Shield */}
                <div
                  aria-hidden="true"
                  className="absolute inset-4 rounded-full bg-gradient-to-tr from-blue-600/25 via-violet-600/20 to-cyan-400/20 blur-3xl"
                />

                <div className="glass-card relative overflow-hidden rounded-3xl border-blue-500/25 p-6 sm:p-8">
                  {/* Top Shield Core & Orbital Rings */}
                  <div className="relative mx-auto flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64">
                    {/* Outer Orbital Ring */}
                    <div
                      aria-hidden="true"
                      className="animate-orbit-slow absolute inset-0 rounded-full border border-dashed border-cyan-400/30"
                    >
                      <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-cyan-400 shadow-[0_0_14px_rgba(34,211,238,0.9)]" />
                    </div>

                    {/* Inner Counter-Rotating Ring */}
                    <div
                      aria-hidden="true"
                      className="animate-orbit-reverse absolute inset-5 rounded-full border border-violet-400/30"
                    >
                      <span className="absolute -bottom-1.5 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rounded-full bg-violet-400 shadow-[0_0_12px_rgba(167,139,250,0.9)]" />
                    </div>

                    {/* 3D Layered Cyber Shield SVG + Floating Document Core */}
                    <div className="animate-shield-float relative flex items-center justify-center">
                      <svg
                        viewBox="0 0 180 200"
                        className="h-44 w-40 drop-shadow-[0_18px_36px_rgba(37,99,235,0.45)] sm:h-48 sm:w-44"
                        aria-hidden="true"
                      >
                        <defs>
                          <linearGradient id="tvShieldOuter" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.95" />
                            <stop offset="50%" stopColor="#3b82f6" stopOpacity="0.9" />
                            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.95" />
                          </linearGradient>
                          <linearGradient id="tvShieldInner" x1="0%" y1="0%" x2="0%" y2="100%">
                            <stop offset="0%" stopColor="#0f172a" stopOpacity="0.96" />
                            <stop offset="100%" stopColor="#090d1e" stopOpacity="0.98" />
                          </linearGradient>
                          <linearGradient id="tvDocFacet" x1="0%" y1="0%" x2="100%" y2="100%">
                            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.28" />
                            <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.24" />
                          </linearGradient>
                        </defs>

                        {/* Back 3D Extruded Plane */}
                        <path
                          d="M90 12 L160 40 V96 C160 142 128 175 90 190 C52 175 20 142 20 96 V40 Z"
                          transform="translate(5, 6)"
                          fill="rgba(59, 130, 246, 0.16)"
                          stroke="rgba(139, 92, 246, 0.35)"
                          strokeWidth="1.5"
                        />

                        {/* Main Shield Outer Shell */}
                        <path
                          d="M90 10 L158 38 V94 C158 140 127 173 90 188 C53 173 22 140 22 94 V38 Z"
                          fill="url(#tvShieldInner)"
                          stroke="url(#tvShieldOuter)"
                          strokeWidth="2.5"
                        />

                        {/* Inner Faceted Bevel */}
                        <path
                          d="M90 22 L146 46 V94 C146 132 120 160 90 174 C60 160 34 132 34 94 V46 Z"
                          fill="url(#tvDocFacet)"
                          stroke="rgba(56, 189, 248, 0.28)"
                          strokeWidth="1"
                        />

                        {/* Holographic Encrypted Document Inside Shield */}
                        <rect
                          x="62"
                          y="56"
                          width="56"
                          height="72"
                          rx="8"
                          fill="rgba(15, 23, 42, 0.9)"
                          stroke="rgba(56, 189, 248, 0.65)"
                          strokeWidth="1.5"
                        />
                        <line x1="72" y1="74" x2="108" y2="74" stroke="#38bdf8" strokeWidth="2.5" strokeLinecap="round" />
                        <line x1="72" y1="86" x2="102" y2="86" stroke="#818cf8" strokeWidth="2.5" strokeLinecap="round" />
                        <line x1="72" y1="98" x2="96" y2="98" stroke="#64748b" strokeWidth="2.5" strokeLinecap="round" />

                        {/* Lock Seal Badge */}
                        <circle cx="90" cy="126" r="14" fill="#0ea5e9" fillOpacity="0.22" stroke="#22d3ee" strokeWidth="1.6" />
                        <path
                          d="M85 125 V122 C85 119.2 87.2 117 90 117 C92.8 117 95 119.2 95 122 V125"
                          fill="none"
                          stroke="#e0f2fe"
                          strokeWidth="1.8"
                          strokeLinecap="round"
                        />
                        <rect x="83" y="125" width="14" height="10" rx="2.5" fill="#22d3ee" />
                      </svg>
                    </div>
                  </div>

                  {/* Live Policy Verification Cards below Shield */}
                  <div className="mt-4 space-y-2.5">
                    <div className="flex items-center justify-between rounded-xl border border-slate-800/90 bg-slate-950/75 px-3.5 py-2.5 backdrop-blur-md">
                      <div className="flex items-center gap-2.5">
                        <FileKey2 className="h-4 w-4 text-blue-400" />
                        <div>
                          <p className="text-xs font-semibold text-white">Q4-Acquisition-Memo.pdf</p>
                          <p className="text-[11px] text-slate-400">UUIDv4 Protected · Private by Default</p>
                        </div>
                      </div>
                      <span className="rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        Enforced
                      </span>
                    </div>

                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <div className="flex items-center justify-between rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-2">
                        <div className="flex items-center gap-2">
                          <Eye className="h-3.5 w-3.5 text-cyan-400" />
                          <div>
                            <p className="text-[11px] font-semibold text-slate-100">bob@corp.io</p>
                            <p className="text-[10px] text-slate-400">/download → 403</p>
                          </div>
                        </div>
                        <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          View Only
                        </span>
                      </div>

                      <div className="flex items-center justify-between rounded-xl border border-rose-500/30 bg-rose-950/25 px-3 py-2">
                        <div className="flex items-center gap-2">
                          <ShieldAlert className="h-3.5 w-3.5 text-rose-400" />
                          <div>
                            <p className="text-[11px] font-semibold text-rose-200">Revoked User</p>
                            <p className="text-[10px] text-rose-300/80">Token rotated</p>
                          </div>
                        </div>
                        <span className="rounded-md bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                          403 Blocked
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between rounded-xl border border-violet-500/25 bg-violet-950/25 px-3.5 py-2 text-xs">
                      <span className="font-semibold text-violet-200">SHA-256 Audit Chain</span>
                      <span className="font-mono text-[11px] text-cyan-300">Append-Only Verified ✓</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Section */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs font-bold uppercase tracking-widest text-cyan-400">Platform Capabilities</p>
          <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Built for Real Security Guarantees
          </h2>
          <p className="mt-3 text-sm text-slate-400 sm:text-base">
            Every capability is enforced on the server, verified by automated security tests, and logged immutably.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature) => {
            const Icon = feature.icon;
            return (
              <div
                key={feature.title}
                className="glass-card glass-card-hover rounded-2xl p-6"
              >
                <div
                  className={`inline-flex h-11 w-11 items-center justify-center rounded-xl border bg-gradient-to-br ${feature.accent}`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 text-lg font-semibold text-white">{feature.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{feature.description}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="border-y border-slate-800/80 bg-slate-950/50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-bold uppercase tracking-widest text-violet-400">Workflow</p>
            <h2 className="mt-2 text-3xl font-bold tracking-tight text-white sm:text-4xl">
              How TrustVault Works
            </h2>
          </div>

          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {STEPS.map((item) => (
              <div key={item.step} className="glass-card rounded-2xl p-6">
                <span className="font-mono text-xs font-bold tracking-wider text-cyan-400">
                  STEP {item.step}
                </span>
                <h3 className="mt-2 text-lg font-semibold text-white">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-400">{item.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Security Highlights */}
      <section id="security" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="glass-card rounded-3xl p-8 sm:p-10">
          <div className="grid gap-8 lg:grid-cols-12 lg:items-center">
            <div className="lg:col-span-5">
              <p className="text-xs font-bold uppercase tracking-widest text-blue-400">Security Architecture</p>
              <h2 className="mt-2 text-2xl font-bold text-white sm:text-3xl">
                Defense-in-Depth Without Shortcuts
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">
                TrustVault never trusts client flags, hidden buttons, or bearer-only share URLs. Every API call
                re-evaluates ownership, active share status, and permission level inside the backend.
              </p>
              <button
                type="button"
                onClick={onRegisterClick}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500"
              >
                Launch Your Vault <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:col-span-7">
              {[
                ['G1 · Zero Unauthorized Access', 'UUIDv4 IDs + server session check + recipient-bound share tokens.'],
                ['G2 · Immediate Revocation', 'Token rotation + live DB check + no-store cache headers on every byte.'],
                ['G3 · Permission Enforcement', 'View-only users blocked at /download (403); HTML/SVG neutralized on /view.'],
                ['G4 & G5 · Owner Control + Audit', 'DB append-only triggers + SHA-256 hash chain + owner-only share/delete.'],
              ].map(([heading, desc]) => (
                <div key={heading} className="rounded-xl border border-slate-800 bg-slate-900/70 p-4">
                  <p className="text-sm font-semibold text-white">{heading}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{desc}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t border-slate-800/80 bg-[#04070f] py-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 text-xs text-slate-400 sm:flex-row sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 font-semibold text-slate-200">
            <ShieldCheck className="h-4 w-4 text-cyan-400" />
            TrustVault — Secure Document Sharing &amp; Access Control
          </div>
          <div>Snovasys Fresher Hiring Challenge 2026 · Server-Enforced Security</div>
        </div>
      </footer>
    </div>
  );
}
