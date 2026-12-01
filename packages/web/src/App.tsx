import { AnimatePresence, motion } from 'framer-motion';
import { Component, useEffect, useState, type ComponentType, type ErrorInfo, type ReactNode } from 'react';
import { AppShell, NAV_ITEMS } from './components/app-shell';
import { Icon } from './components/icon';
import { CemeteryPage } from './pages/cemetery-page';
import { IntelligencePage } from './pages/intelligence-page';
import { SimulatorPage } from './pages/simulator-page';
import { GravediggerPage } from './pages/gravedigger-page';
import { RemediationPage } from './pages/remediation-page';
import { AssetsPage } from './pages/assets-page';
import { ReportsPage } from './pages/reports-page';
import { SettingsPage } from './pages/settings-page';
import { useMotionAllowed } from './state/settings';
import type { PageId } from './types';

const PAGE_COMPONENTS: Record<PageId, ComponentType> = {
  cemetery: CemeteryPage,
  intelligence: IntelligencePage,
  simulator: SimulatorPage,
  gravedigger: GravediggerPage,
  remediation: RemediationPage,
  assets: AssetsPage,
  reports: ReportsPage,
  settings: SettingsPage,
};

function pageFromHash(): PageId {
  const candidate = window.location.hash.replace(/^#\/?/, '') as PageId;
  return candidate in PAGE_COMPONENTS ? candidate : 'cemetery';
}

// A newly opened view starts at its top. The root uses smooth scrolling for in-page
// moves, so the jump turns it off for this one write.
function showTopOfPage() {
  const root = document.documentElement;
  const previousBehavior = root.style.scrollBehavior;
  root.style.scrollBehavior = 'auto';
  root.scrollTop = 0;
  root.style.scrollBehavior = previousBehavior;
}

class AppErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Zero-Day Cemetery page boundary', { name: error.name, componentStack: info.componentStack });
  }
  render() {
    if (this.state.failed) return <div className="fatal-state" role="alert"><Icon name="alert"/><h1>This view could not be opened</h1><p>The error was contained. Reload the local interface or return to the cemetery.</p><button type="button" className="primary-button" onClick={() => { window.location.hash = '#/cemetery'; window.location.reload(); }}>Return to cemetery</button></div>;
    return this.props.children;
  }
}

export function App() {
  const [page, setPage] = useState<PageId>(pageFromHash);
  const motionAllowed = useMotionAllowed();
  useEffect(() => {
    const handleHashChange = () => setPage(pageFromHash());
    window.addEventListener('hashchange', handleHashChange);
    if (!window.location.hash) window.history.replaceState(null, '', '#/cemetery');
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);
  useEffect(() => {
    const name = NAV_ITEMS.find((item) => item.id === page)?.label ?? 'Zero-Day Cemetery';
    document.title = `${name} · Zero-Day Cemetery`;
  }, [page]);

  const navigate = (next: PageId) => {
    if (next === page) {
      document.getElementById('main-content')?.focus();
      return;
    }
    window.location.hash = `#/${next}`;
    setPage(next);
    window.setTimeout(() => document.getElementById('main-content')?.focus(), 0);
  };
  const CurrentPage = PAGE_COMPONENTS[page];

  return (
    <AppErrorBoundary>
      <AppShell page={page} navigate={navigate}>
        {/* Runs after the previous view has faded out, so that view never jumps while leaving. */}
        <AnimatePresence mode="wait" initial={false} onExitComplete={showTopOfPage}>
          <motion.div
            key={page}
            className="page-stage"
            initial={motionAllowed ? { opacity: 0, y: 8 } : false}
            animate={{ opacity: 1, y: 0 }}
            exit={motionAllowed ? { opacity: 0, y: -5 } : undefined}
            transition={{ duration: 0.2 }}
          >
            <CurrentPage/>
          </motion.div>
        </AnimatePresence>
      </AppShell>
    </AppErrorBoundary>
  );
}
