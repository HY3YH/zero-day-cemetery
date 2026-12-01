import { AnimatePresence, motion } from 'framer-motion';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useConnection } from '../hooks/use-data';
import { isStaticDemo } from '../lib/api-client';
import { useMotionAllowed, useSettings } from '../state/settings';
import type { PageId } from '../types';
import { Icon, type IconName } from './icon';
import { DataModeBadge } from './ui';

interface NavItem { id: PageId; label: string; shortLabel: string; icon: IconName; }

export const NAV_ITEMS: NavItem[] = [
  { id: 'cemetery', label: 'Cemetery Overview', shortLabel: 'Cemetery', icon: 'cemetery' },
  { id: 'intelligence', label: 'Threat Intelligence', shortLabel: 'Intel', icon: 'radar' },
  { id: 'simulator', label: 'Zombie Outbreak Simulator', shortLabel: 'Simulator', icon: 'simulation' },
  { id: 'gravedigger', label: 'AI Gravedigger', shortLabel: 'Gravedigger', icon: 'gravedigger' },
  { id: 'remediation', label: 'Patch Necromancer', shortLabel: 'Patches', icon: 'remediation' },
  { id: 'assets', label: 'Asset Inventory', shortLabel: 'Assets', icon: 'assets' },
  { id: 'reports', label: 'Reports', shortLabel: 'Reports', icon: 'reports' },
  { id: 'settings', label: 'Settings', shortLabel: 'Settings', icon: 'settings' },
];

function Brand() {
  return (
    <div className="brand-lockup">
      <span className="brand-mark"><Icon name="cemetery"/></span>
      <span><strong>ZERO-DAY</strong><small>CEMETERY</small></span>
    </div>
  );
}

function Navigation({ page, navigate, mobile = false }: { page: PageId; navigate: (page: PageId) => void; mobile?: boolean }) {
  return (
    <nav aria-label={mobile ? 'Mobile primary navigation' : 'Primary navigation'} className={mobile ? 'mobile-nav-list' : 'nav-list'}>
      {NAV_ITEMS.map((item) => (
        <button key={item.id} type="button" aria-current={page === item.id ? 'page' : undefined} onClick={() => navigate(item.id)} className="nav-item">
          <Icon name={item.icon}/><span>{item.label}</span>{!mobile && <Icon name="chevron" className="nav-chevron"/>}
        </button>
      ))}
    </nav>
  );
}

export function AppShell({ page, navigate, children }: { page: PageId; navigate: (page: PageId) => void; children: ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const mobileButtonRef = useRef<HTMLButtonElement>(null);
  const mobilePanelRef = useRef<HTMLDivElement>(null);
  const connection = useConnection();
  const motionAllowed = useMotionAllowed();
  const { settings } = useSettings();
  // The hosted static build never checks for an API, so its labels do not wait for one.
  const staticDemo = isStaticDemo();
  const checkingConnection = !staticDemo && connection.isLoading;
  // Until the health check answers, the pages show the labeled browser records.
  const mode = staticDemo ? 'synthetic' : connection.data?.mode ?? 'synthetic';
  const apiConnected = !staticDemo && connection.data?.connected === true;
  const consoleStatus = staticDemo
    ? 'STATIC BROWSER DEMO'
    : checkingConnection
      ? 'CHECKING LOCAL API'
      : mode === 'synthetic' ? apiConnected ? 'LOCAL SYNTHETIC DATA' : 'BROWSER DEMO MODE' : 'LOCAL API CONNECTED';
  const navigateAndClose = (next: PageId) => { navigate(next); setMobileOpen(false); };

  useEffect(() => {
    setMobileOpen(false);
  }, [page]);

  useEffect(() => {
    if (!mobileOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const firstButton = mobilePanelRef.current?.querySelector<HTMLButtonElement>('button');
    firstButton?.focus();
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setMobileOpen(false);
        window.setTimeout(() => mobileButtonRef.current?.focus(), 0);
        return;
      }
      if (event.key !== 'Tab' || !mobilePanelRef.current) return;
      const focusable = Array.from(mobilePanelRef.current.querySelectorAll<HTMLButtonElement>('button:not([disabled])'));
      const first = focusable[0];
      const last = focusable.at(-1);
      if (!first || !last) return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [mobileOpen]);

  return (
    <div className="app-shell">
      <a
        className="skip-link"
        href="#main-content"
        onClick={(event) => {
          // Pages are addressed by #/<page>; letting the browser set #main-content would
          // route back to the cemetery. Move focus without changing the route.
          event.preventDefault();
          document.getElementById('main-content')?.focus();
        }}
      >
        Skip to main content
      </a>
      <div className="ambient-grid" aria-hidden="true"/>
      <div className="ambient-orb ambient-orb-one" aria-hidden="true"/>
      <div className="ambient-orb ambient-orb-two" aria-hidden="true"/>
      <aside className="sidebar">
        <Brand/>
        <div className="sidebar-status"><span className="status-pulse"/><div><strong>DEFENSIVE CONSOLE</strong><small>{consoleStatus}</small></div></div>
        <Navigation page={page} navigate={navigateAndClose}/>
        <div className="sidebar-foot">
          <div className="evidence-seal"><Icon name="shield"/><span><strong>Evidence first</strong><small>No scanning. No exploitation.</small></span></div>
          <p>v1.0 · local-first</p>
        </div>
      </aside>

      <div className="mobile-topbar">
        <Brand/>
        <button ref={mobileButtonRef} type="button" className="icon-button" aria-label="Open navigation" aria-expanded={mobileOpen} onClick={() => setMobileOpen(true)}><Icon name="menu"/></button>
      </div>

      <AnimatePresence>
        {mobileOpen ? (
          <motion.div className="mobile-nav-overlay" role="dialog" aria-modal="true" aria-label="Navigation menu" initial={motionAllowed ? { opacity: 0 } : false} animate={{ opacity: 1 }} exit={motionAllowed ? { opacity: 0 } : undefined}>
            <motion.div ref={mobilePanelRef} className="mobile-nav-panel" initial={motionAllowed ? { x: '-100%' } : false} animate={{ x: 0 }} exit={motionAllowed ? { x: '-100%' } : undefined}>
              <div className="mobile-nav-heading"><Brand/><button type="button" className="icon-button" aria-label="Close navigation" onClick={() => { setMobileOpen(false); window.setTimeout(() => mobileButtonRef.current?.focus(), 0); }}><Icon name="close"/></button></div>
              <Navigation page={page} navigate={navigateAndClose} mobile/>
            </motion.div>
            <button className="mobile-nav-scrim" type="button" aria-label="Close navigation" onClick={() => { setMobileOpen(false); window.setTimeout(() => mobileButtonRef.current?.focus(), 0); }}/>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="workspace">
        <header className="utility-bar">
          <div><span className="utility-kicker">WORKSPACE</span><strong>All environments</strong></div>
          <div className="utility-meta"><span><Icon name="shield"/> Defensive operations only</span><DataModeBadge mode={mode}/></div>
        </header>
        {!checkingConnection && mode === 'synthetic' ? (
          <div className="synthetic-banner" role="status" data-testid="synthetic-banner">
            <Icon name="database"/>
            <div>
              <strong>{staticDemo
                ? 'Hosted demo: synthetic data only'
                : apiConnected ? 'Local synthetic demonstration data is active' : 'Synthetic demonstration data is active'}</strong>
              <span>{staticDemo
                ? 'This build runs entirely in your browser with invented, labeled records. No server, live feed, or AI provider is contacted.'
                : apiConnected
                  ? 'The local API is connected with invented, labeled records; external intelligence retrieval remains disabled.'
                  : 'The local API could not be reached. Browser fallback records are invented and labeled synthetic; remediation changes stay in this browser tab.'}</span>
            </div>
          </div>
        ) : !checkingConnection && mode === 'cached' ? (
          <div className="cached-banner" role="status"><Icon name="clock"/><div><strong>Cached intelligence mode</strong><span>Review each source retrieval timestamp before making operational decisions.</span></div></div>
        ) : null}
        <main id="main-content" tabIndex={-1} className="main-content">
          {children}
        </main>
        <footer className="app-footer"><span>Zero-Day Cemetery · Bury vulnerabilities before they rise. · Built with Kiro for Kiroween 2026</span><span>Humor {settings.humorEnabled ? 'on' : 'off'} · Motion {motionAllowed ? 'on' : 'reduced'}</span></footer>
      </div>
    </div>
  );
}
