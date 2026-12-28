/* ===================================================================
   Work Orders — Dispatch Queue, Schedule & Spare Inventory
   =================================================================== */

import { useState, useEffect } from 'react';
import {
  ClipboardList, User, Package, Wrench, Calendar, TrendingDown,
  Plus, QrCode, FileText, CheckCircle2, Warehouse
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { MACHINES } from '../data/factoryData';
import { fetchWorkOrdersBundle, signOffWorkOrder, createWorkOrder, fetchSpareParts, subscribeToLiveStream } from '../services/api';
import { Badge, MetricCard, MaintenanceCalendar, ExportPdfButton } from '../components/common';
import { WorkOrderSignOffModal } from '../components/common/WorkOrderSignOffModal';
import { AssetQRCodeModal } from '../components/common/AssetQRCodeModal';
import { AuditReportModal } from '../components/common/AuditReportModal';

export default function WorkOrders() {
  const navigate = useNavigate();
  const [workOrders, setWorkOrders] = useState([]);
  const [summary, setSummary] = useState({ openCount: 0, completedCount: 0, totalPmCost: 0, totalSavings: 0 });
  const [spareParts, setSpareParts] = useState([]);
  const [liveMachines, setLiveMachines] = useState(MACHINES);
  const [plantSummary, setPlantSummary] = useState(null);
  const [activeView, setActiveView] = useState('orders'); // 'orders' | 'calendar' | 'parts'
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'open' | 'completed'
  const [priorityFilter, setPriorityFilter] = useState('all'); // 'all' | 'CRITICAL' | 'HIGH'
  const [dispatchMachineId, setDispatchMachineId] = useState('P-101');
  const [isDispatching, setIsDispatching] = useState(false);
  const [selectedOrderForSignOff, setSelectedOrderForSignOff] = useState(null);
  const [selectedMachineForQR, setSelectedMachineForQR] = useState(null);
  const [showAuditReport, setShowAuditReport] = useState(false);

  useEffect(() => {
    let active = true;
    fetchWorkOrdersBundle().then((res) => {
      if (!active) return;
      setWorkOrders(res.workOrders || []);
      if (res.summary) setSummary(res.summary);
    });
    fetchSpareParts().then((parts) => {
      if (active) setSpareParts(parts);
    });
    const unsub = subscribeToLiveStream((snap) => {
      if (!active || !snap) return;
      if (snap.machines) setLiveMachines(snap.machines);
      if (snap.summary) setPlantSummary(snap.summary);
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  const handleConfirmSignOff = async (orderId, signOffData) => {
    const updated = await signOffWorkOrder(orderId, signOffData);
    setWorkOrders(updated);
    const refreshed = await fetchWorkOrdersBundle();
    if (refreshed.summary) setSummary(refreshed.summary);
    const updatedParts = await fetchSpareParts();
    if (updatedParts.length) setSpareParts(updatedParts);
    setSelectedOrderForSignOff(null);
  };

  const handleDispatchOrder = async () => {
    if (!dispatchMachineId) return;
    setIsDispatching(true);
    try {
      const res = await createWorkOrder(dispatchMachineId);
      if (res?.workOrders) setWorkOrders(res.workOrders);
      if (res?.summary) setSummary(res.summary);
      setActiveView('orders');
    } finally {
      setIsDispatching(false);
    }
  };

  const filteredOrders = workOrders.filter((wo) => {
    if (statusFilter === 'open' && wo.status === 'Completed') return false;
    if (statusFilter === 'completed' && wo.status !== 'Completed') return false;
    if (priorityFilter !== 'all' && wo.priority !== priorityFilter) return false;
    return true;
  });

  return (
    <div className="workorders-page">
      <div className="section-header">
        <div className="section-header__left">
          <h1 className="section-header__title">
            <ClipboardList size={20} strokeWidth={1.75} style={{ color: 'var(--text-muted)' }} />
            Work Orders
          </h1>
          <p className="section-header__subtitle">
            Maintenance dispatch queue, schedule calendar, and spare parts stock
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap', maxWidth: '100%', minWidth: 0 }}>
          <div className="wo-dispatch-group">
            <select
              value={dispatchMachineId}
              onChange={(e) => setDispatchMachineId(e.target.value)}
              aria-label="Select machine for new work order"
            >
              {Object.values(liveMachines).map(m => (
                <option key={m.id} value={m.id}>{m.id} · {m.name}</option>
              ))}
            </select>
            <button onClick={handleDispatchOrder} disabled={isDispatching} className="btn btn--primary btn--sm">
              <Plus size={13} strokeWidth={2} />
              <span>{isDispatching ? 'Creating...' : 'Create Order'}</span>
            </button>
          </div>

          <button onClick={() => setShowAuditReport(true)} className="btn btn--secondary">
            <FileText size={14} strokeWidth={1.75} />
            <span>Audit Report</span>
          </button>

          <ExportPdfButton label="Print" />
        </div>
      </div>

      <div className="factory-stats">
        <MetricCard label="Open Orders" value={summary.openCount} icon={ClipboardList} trend={summary.openCount > 0 ? 'down' : 'stable'} trendValue="Pending sign-off" />
        <MetricCard label="Completed" value={summary.completedCount} icon={CheckCircle2} trend="up" trendValue="Verified commissioning" />
        <MetricCard label="Net Cost Avoidance" value={`₹${Math.round(summary.totalSavings / 1000).toLocaleString()}K`} icon={TrendingDown} trend="up" trendValue={`Planned cost ₹${Math.round(summary.totalPmCost / 1000).toLocaleString()}K`} />
      </div>

      <div className="wo-toolbar">
        <div className="segmented-control" role="tablist">
          <button onClick={() => setActiveView('orders')} className={`segmented-control__btn ${activeView === 'orders' ? 'segmented-control__btn--active' : ''}`}>
            <Wrench size={13} strokeWidth={1.75} />
            <span>Queue ({workOrders.length})</span>
          </button>
          <button onClick={() => setActiveView('calendar')} className={`segmented-control__btn ${activeView === 'calendar' ? 'segmented-control__btn--active' : ''}`}>
            <Calendar size={13} strokeWidth={1.75} />
            <span>Schedule Calendar</span>
          </button>
          <button onClick={() => setActiveView('parts')} className={`segmented-control__btn ${activeView === 'parts' ? 'segmented-control__btn--active' : ''}`}>
            <Warehouse size={13} strokeWidth={1.75} />
            <span>Spare Parts ({spareParts.length})</span>
          </button>
        </div>

        {activeView === 'orders' && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
            <div className="segmented-control">
              {[
                { id: 'all', label: 'All Status' },
                { id: 'open', label: 'Open' },
                { id: 'completed', label: 'Completed' },
              ].map((s) => (
                <button
                  key={s.id}
                  onClick={() => setStatusFilter(s.id)}
                  className={`segmented-control__btn ${statusFilter === s.id ? 'segmented-control__btn--active' : ''}`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            <select
              className="select-input"
              aria-label="Filter work orders by priority"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              style={{ fontSize: '12px', padding: '5px 8px' }}
            >
              <option value="all">All Priorities</option>
              <option value="CRITICAL">Critical Only</option>
              <option value="HIGH">High Priority</option>
            </select>
          </div>
        )}
      </div>

      {activeView === 'orders' && (filteredOrders.length === 0 ? (
        <div className="twin-panel" style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px', padding: 'var(--sp-8)' }}>
          No work orders match the active filter criteria.
        </div>
      ) : filteredOrders.map(wo => {
        const cardClass = wo.status === 'Completed'
          ? 'workorder-card--completed'
          : wo.priority === 'CRITICAL'
            ? 'workorder-card--critical'
            : wo.priority === 'HIGH'
              ? 'workorder-card--high'
              : '';
        return (
          <div key={wo.id} className={`workorder-card ${cardClass}`}>
            <div className="workorder-card__header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', flexWrap: 'wrap' }}>
                <span className="workorder-card__id">{wo.id}</span>
                <Badge variant={wo.priority === 'CRITICAL' ? 'critical' : wo.priority === 'HIGH' ? 'warning' : 'info'}>
                  {wo.priority}
                </Badge>
                {wo.status === 'Completed' ? (
                  <Badge variant="healthy">
                    <CheckCircle2 size={12} strokeWidth={2} />
                    Completed
                  </Badge>
                ) : (
                  <Badge variant="info">{wo.status}</Badge>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button onClick={() => setSelectedMachineForQR(liveMachines[wo.machineId] || MACHINES[wo.machineId])} className="btn btn--secondary">
                  <QrCode size={13} strokeWidth={1.75} />
                  <span>Asset Tag</span>
                </button>

                {wo.status !== 'Completed' && (
                  <button onClick={() => setSelectedOrderForSignOff(wo)} className="btn btn--success">
                    <Wrench size={13} strokeWidth={1.75} />
                    <span>Sign Off</span>
                  </button>
                )}
              </div>
            </div>

            <div className="workorder-card__grid">
              <div className="workorder-card__section">
                <div className="workorder-card__section-title"><Wrench size={13} /> Scope</div>
                <div className="workorder-card__row">
                  <span className="workorder-card__row-label">Asset</span>
                  <span className="workorder-card__row-value" style={{ color: 'var(--accent-blue)', cursor: 'pointer' }} onClick={() => navigate(`/digital-twin/${wo.machineId}`)}>
                    {wo.machineName}
                  </span>
                </div>
                <div className="workorder-card__row">
                  <span className="workorder-card__row-label">Issue</span>
                  <span className="workorder-card__row-value" style={{ color: 'var(--status-warning)' }}>{wo.failureMode}</span>
                </div>
                <div className="workorder-card__row">
                  <span className="workorder-card__row-label">Task</span>
                  <span className="workorder-card__row-value">{wo.action}</span>
                </div>
              </div>

              <div className="workorder-card__section">
                <div className="workorder-card__section-title"><Calendar size={13} /> Timing &amp; Crew</div>
                <div className="workorder-card__row">
                  <span className="workorder-card__row-label">Target Date</span>
                  <span className="workorder-card__row-value tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>{wo.scheduledDate}</span>
                </div>
                <div className="workorder-card__row">
                  <span className="workorder-card__row-label">Est. Duration</span>
                  <span className="workorder-card__row-value tabular-nums">{wo.estimatedDowntime}</span>
                </div>
                <div className="workorder-card__row">
                  <span className="workorder-card__row-label">Technician</span>
                  <span className="workorder-card__row-value"><User size={11} style={{ marginRight: 4, verticalAlign: 'middle' }} />{wo.assignedTo.name}</span>
                </div>
              </div>

              <div className="workorder-card__section">
                <div className="workorder-card__section-title"><Package size={13} /> Parts &amp; Financial Delta</div>
                {wo.spareParts.slice(0, 2).map((part, i) => (
                  <div key={i} className="workorder-card__row">
                    <span className="workorder-card__row-label">{part.name}</span>
                    <span className="workorder-card__row-value">
                      <Badge variant={part.stock > 0 ? 'healthy' : 'critical'}>{part.status}</Badge>
                    </span>
                  </div>
                ))}
                <div className="workorder-card__row">
                  <span className="workorder-card__row-label">Planned vs Breakdown</span>
                  <span className="workorder-card__row-value tabular-nums" style={{ fontFamily: 'var(--font-mono)', color: 'var(--status-healthy)' }}>
                    ₹{wo.costComparison.preventive.cost.toLocaleString()} vs ₹{wo.costComparison.reactive.cost.toLocaleString()} (−₹{wo.costComparison.savings.toLocaleString()})
                  </span>
                </div>
              </div>
            </div>

            {wo.status === 'Completed' && wo.signOff && (
              <div style={{
                padding: '10px 14px', background: '#ecfdf5', borderRadius: 'var(--radius-md)',
                border: '1px solid #a7f3d0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px'
              }}>
                <div>
                  <div style={{ fontSize: '11px', fontWeight: 700, color: 'var(--status-healthy)', textTransform: 'uppercase' }}>Signed Off</div>
                  <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>{wo.signOff.notes} · {wo.signOff.technician}</div>
                </div>
                {wo.signOff.signature && <img src={wo.signOff.signature} alt="Signature" style={{ height: '32px' }} />}
              </div>
            )}
          </div>
        );
      }))}

      {activeView === 'calendar' && <MaintenanceCalendar workOrders={workOrders} />}

      {activeView === 'parts' && (
        <div className="twin-panel">
          <div className="twin-panel__title">
            <div className="twin-panel__title-left">
              <Warehouse size={16} strokeWidth={1.75} className="twin-panel__title-icon" />
              <span>Warehouse Spare Parts Inventory</span>
            </div>
          </div>
          <div className="data-table-container">
            <table className="data-table" style={{ fontSize: '12px' }}>
              <thead>
                <tr>
                  <th>Part Name</th>
                  <th>Bin</th>
                  <th>Stock / Min</th>
                  <th>Cost</th>
                  <th>Lead Time</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {spareParts.map(sp => (
                  <tr key={sp.id}>
                    <td style={{ color: 'var(--text-primary)', fontWeight: 500 }}>{sp.name}</td>
                    <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>{sp.bin || 'A-01'}</td>
                    <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>{sp.stock} / {sp.reorderLevel}</td>
                    <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)' }}>₹{sp.cost.toLocaleString()}</td>
                    <td>{sp.leadTime}</td>
                    <td>
                      <Badge variant={sp.stock <= sp.reorderLevel ? 'warning' : 'healthy'}>
                        {sp.stock === 0 ? 'Order Required' : sp.stock <= sp.reorderLevel ? 'Low Stock' : 'In Stock'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {selectedOrderForSignOff && (
        <WorkOrderSignOffModal
          workOrder={selectedOrderForSignOff}
          onClose={() => setSelectedOrderForSignOff(null)}
          onConfirmSignOff={handleConfirmSignOff}
        />
      )}

      {selectedMachineForQR && (
        <AssetQRCodeModal machine={selectedMachineForQR} onClose={() => setSelectedMachineForQR(null)} />
      )}

      {showAuditReport && (
        <AuditReportModal
          workOrders={workOrders}
          machines={liveMachines}
          summary={plantSummary}
          onClose={() => setShowAuditReport(false)}
        />
      )}
    </div>
  );
}
