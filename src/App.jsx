/* ===================================================================
   SmartFactory AI — Main App
   Route-level lazy code-splitting, ErrorBoundary, Layout Shell
   =================================================================== */

import { Component, Suspense, lazy, useState, useEffect } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';

import Sidebar from './components/layout/Sidebar';
import Topbar from './components/layout/Topbar';

const FactoryOverview = lazy(() => import('./pages/FactoryOverview'));
const DigitalTwin = lazy(() => import('./pages/DigitalTwin'));
const Predictions = lazy(() => import('./pages/Predictions'));
const WorkOrders = lazy(() => import('./pages/WorkOrders'));
const Reliability = lazy(() => import('./pages/Reliability'));
const Lifecycle = lazy(() => import('./pages/Lifecycle'));
const IndustrialGateway = lazy(() =>
  import('./pages/IndustrialGateway').then((m) => ({ default: m.IndustrialGateway }))
);

import './styles/components.css';
import './styles/layout.css';
import './styles/pages.css';

const pageVariants = {
  initial: { opacity: 0.94 },
  animate: { opacity: 1 },
  exit:    { opacity: 0.94 },
};

const pageTransition = {
  type: 'tween',
  ease: 'linear',
  duration: 0.08,
};

function AnimatedPage({ children }) {
  return (
    <motion.div
      variants={pageVariants}
      initial="initial"
      animate="animate"
      exit="exit"
      transition={pageTransition}
    >
      {children}
    </motion.div>
  );
}

function PageLoader() {
  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: '320px',
      color: 'var(--text-muted)',
      fontSize: '13px',
      fontWeight: 500,
    }}>
      Loading module…
    </div>
  );
}

class RouteErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, message: error?.message || 'Unexpected rendering error' };
  }

  componentDidUpdate(prevProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{
          padding: '28px',
          background: 'var(--bg-primary)',
          border: '1px solid var(--border-subtle)',
          borderRadius: 'var(--radius-lg)',
          maxWidth: '560px',
          margin: '40px auto',
          textAlign: 'center',
        }}>
          <h2 style={{ fontSize: '16px', fontWeight: 600, color: 'var(--text-primary)', marginBottom: '8px' }}>
            View Recovery Mode
          </h2>
          <p style={{ fontSize: '13px', color: 'var(--text-secondary)', marginBottom: '16px' }}>
            {this.state.message}
          </p>
          <button
            className="btn btn--primary"
            onClick={() => this.setState({ hasError: false, message: '' })}
          >
            Retry View
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  const location = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Close sidebar automatically on navigation
  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname]);

  return (
    <div className={`app-shell ${sidebarOpen ? 'app-shell--sidebar-open' : ''}`}>
      <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />
      <div className="app-shell__content">
        <Topbar onToggleSidebar={() => setSidebarOpen(prev => !prev)} />
        <main className="app-shell__main">
          <RouteErrorBoundary resetKey={location.pathname}>
            <Suspense fallback={<PageLoader />}>
              <AnimatePresence mode="wait">
                <Routes location={location} key={location.pathname}>
                  <Route path="/" element={<AnimatedPage><FactoryOverview /></AnimatedPage>} />
                  <Route path="/digital-twin" element={<AnimatedPage><DigitalTwin /></AnimatedPage>} />
                  <Route path="/digital-twin/:machineId" element={<AnimatedPage><DigitalTwin /></AnimatedPage>} />
                  <Route path="/predictions" element={<AnimatedPage><Predictions /></AnimatedPage>} />
                  <Route path="/work-orders" element={<AnimatedPage><WorkOrders /></AnimatedPage>} />
                  <Route path="/reliability" element={<AnimatedPage><Reliability /></AnimatedPage>} />
                  <Route path="/lifecycle" element={<AnimatedPage><Lifecycle /></AnimatedPage>} />
                  <Route path="/lifecycle/:machineId" element={<AnimatedPage><Lifecycle /></AnimatedPage>} />
                  <Route path="/gateway" element={<AnimatedPage><IndustrialGateway /></AnimatedPage>} />
                </Routes>
              </AnimatePresence>
            </Suspense>
          </RouteErrorBoundary>
        </main>
      </div>
    </div>
  );
}
