import { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Bell, ChevronRight, AlertTriangle, Info, X, Menu, Cpu } from 'lucide-react';
import { MACHINES, NOTIFICATIONS } from '../../data/factoryData';
import {
  fetchNotifications,
  markAllNotificationsRead,
  subscribeToNotificationsFeed,
  subscribeToLiveStream,
} from '../../services/api';

const PAGE_TITLES = {
  '/': 'Factory Overview',
  '/digital-twin': 'Machine Digital Twin',
  '/predictions': 'Condition Forecasts',
  '/work-orders': 'Work Orders',
  '/reliability': 'Reliability Metrics',
  '/lifecycle': 'Asset Lifecycle',
  '/gateway': 'Telemetry Gateway',
};

const ASSET_LIST = Object.values(MACHINES);

function resolvePageTitle(pathname) {
  if (PAGE_TITLES[pathname]) return PAGE_TITLES[pathname];
  const prefix = Object.keys(PAGE_TITLES).find(k => k !== '/' && pathname.startsWith(k));
  return prefix ? PAGE_TITLES[prefix] : 'Operations';
}

export default function Topbar({ onToggleSidebar = () => {} }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [time, setTime] = useState(new Date());
  const [showNotifications, setShowNotifications] = useState(false);
  const [notifications, setNotifications] = useState(NOTIFICATIONS);
  const [backendConnected, setBackendConnected] = useState(false);
  const [toast, setToast] = useState(null);
  const popoverRef = useRef(null);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    let active = true;
    fetchNotifications().then(list => {
      if (active && Array.isArray(list)) setNotifications(list);
    });

    const interval = setInterval(() => setTime(new Date()), 1000);
    const unsubNotif = subscribeToNotificationsFeed((updatedNotifs) => {
      setNotifications(updatedNotifs);
      if (updatedNotifs.length > 0 && !updatedNotifs[0].read) {
        setToast(updatedNotifs[0]);
        if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
        toastTimerRef.current = setTimeout(() => setToast(null), 4000);
      }
    });
    const unsubStream = subscribeToLiveStream((snap) => {
      setBackendConnected(Boolean(snap?.connected));
    });

    return () => {
      active = false;
      clearInterval(interval);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      unsubNotif();
      unsubStream();
    };
  }, []);

  useEffect(() => {
    if (!showNotifications) return undefined;
    const handleOutside = (e) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target)) {
        setShowNotifications(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setShowNotifications(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [showNotifications]);

  const handleOpenNotifications = async () => {
    const nextOpen = !showNotifications;
    setShowNotifications(nextOpen);
    if (nextOpen) {
      const updated = await markAllNotificationsRead();
      setNotifications(updated);
    }
  };

  const twinMatch = location.pathname.match(/^\/digital-twin\/([^/]+)/);
  const currentQuickJump = twinMatch && MACHINES[twinMatch[1]] ? twinMatch[1] : '';

  const pageTitle = resolvePageTitle(location.pathname);
  const unreadCount = notifications.filter(n => !n.read).length;

  return (
    <div className="topbar-wrapper">
      <header className="topbar">
        <div className="topbar__left">
          <button
            className="topbar__menu-btn"
            onClick={onToggleSidebar}
            aria-label="Toggle navigation menu"
          >
            <Menu size={16} strokeWidth={1.75} />
          </button>
          <div className="topbar__breadcrumb">
            <span className="topbar__breadcrumb-root">Plant 01</span>
            <ChevronRight size={14} strokeWidth={1.75} className="topbar__breadcrumb-sep" />
            <span className="topbar__breadcrumb-current">{pageTitle}</span>
          </div>
        </div>

        <div className="topbar__right">
          <div className="topbar__quick-jump" title="Jump directly to machine Digital Twin">
            <Cpu size={13} strokeWidth={1.75} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
            <select
              aria-label="Quick jump to machine Digital Twin"
              value={currentQuickJump}
              onChange={(e) => {
                if (e.target.value) {
                  navigate(`/digital-twin/${e.target.value}`);
                }
              }}
            >
              <option value="" disabled>Jump to Twin…</option>
              {ASSET_LIST.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.id} — {m.type.toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div
            className="topbar__status-pill"
            title={backendConnected ? 'Connected to telemetry database' : 'Running with local telemetry'}
          >
            <span
              className="topbar__status-dot"
              style={{
                background: backendConnected ? 'var(--status-healthy)' : 'var(--status-warning)',
              }}
            />
            <span>{backendConnected ? 'Telemetry Live' : 'Offline Mode'}</span>
          </div>

          <div ref={popoverRef} style={{ position: 'relative' }}>
            <button
              className="topbar__alert-btn"
              title="Notifications"
              onClick={handleOpenNotifications}
              aria-label="Notifications"
              aria-expanded={showNotifications}
            >
              <Bell size={16} strokeWidth={1.75} />
              {unreadCount > 0 && (
                <span className="topbar__alert-badge">{unreadCount}</span>
              )}
            </button>

            {showNotifications && (
              <div className="topbar__popover" role="dialog" aria-label="Plant notifications">
                <div style={{
                  padding: '12px 16px',
                  borderBottom: '1px solid var(--border-subtle)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}>
                  <span style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
                    Notifications
                  </span>
                  <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                    {notifications.length} logged
                  </span>
                </div>

                <div style={{ maxHeight: '320px', overflowY: 'auto' }}>
                  {notifications.length === 0 ? (
                    <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12px' }}>
                      No alerts recorded
                    </div>
                  ) : (
                    notifications.map((item) => {
                      const clickable = Boolean(item.machineId);
                      return (
                        <div
                          key={item.id}
                          role={clickable ? 'button' : undefined}
                          tabIndex={clickable ? 0 : undefined}
                          onClick={clickable ? () => {
                            setShowNotifications(false);
                            navigate(`/digital-twin/${item.machineId}`);
                          } : undefined}
                          onKeyDown={clickable ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setShowNotifications(false);
                              navigate(`/digital-twin/${item.machineId}`);
                            }
                          } : undefined}
                          style={{
                            padding: '12px 16px',
                            borderBottom: '1px solid var(--border-subtle)',
                            display: 'flex',
                            alignItems: 'flex-start',
                            gap: '12px',
                            background: item.read ? 'transparent' : 'var(--accent-blue-soft)',
                            cursor: clickable ? 'pointer' : 'default',
                          }}
                        >
                          {item.severity === 'critical' ? (
                            <AlertTriangle size={16} strokeWidth={1.75} style={{ color: 'var(--status-critical)', marginTop: 2, flexShrink: 0 }} />
                          ) : item.severity === 'warning' ? (
                            <AlertTriangle size={16} strokeWidth={1.75} style={{ color: 'var(--status-warning)', marginTop: 2, flexShrink: 0 }} />
                          ) : (
                            <Info size={16} strokeWidth={1.75} style={{ color: 'var(--accent-blue)', marginTop: 2, flexShrink: 0 }} />
                          )}
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: '12px', fontWeight: 600, color: 'var(--text-primary)' }}>
                              {item.title}
                            </div>
                            <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: 2 }}>
                              {item.machineId ? `${item.machineId} · ` : ''}{item.time}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="topbar__clock">
            <span className="topbar__clock-time">
              {time.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
            <span className="topbar__clock-date">
              {time.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
          </div>
        </div>
      </header>

      {toast && (
        <div
          className="topbar__toast"
          style={{
            borderLeft: `3px solid ${toast.severity === 'critical' ? 'var(--status-critical)' : 'var(--status-warning)'}`,
          }}
        >
          <AlertTriangle size={16} strokeWidth={1.75} style={{ color: toast.severity === 'critical' ? 'var(--status-critical)' : 'var(--status-warning)', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 600, fontSize: '13px', color: 'var(--text-primary)' }}>
              {toast.title}
            </div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
              {toast.machineId ? `Asset ${toast.machineId}` : 'Plant alert'}
            </div>
          </div>
          <button
            onClick={() => setToast(null)}
            className="modal-close-btn"
            aria-label="Dismiss"
          >
            <X size={14} strokeWidth={1.75} />
          </button>
        </div>
      )}
    </div>
  );
}
