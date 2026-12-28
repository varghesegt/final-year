/* ===================================================================
   Factory Overview — Shop Floor & Zone Grid
   =================================================================== */

import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Factory, Activity, AlertTriangle, CheckCircle,
  Gauge, Cog, Waves, Wind, Zap, ArrowRight,
  Package, Microscope, ChevronRight, Box, Grid, Bot
} from 'lucide-react';
import { ZONES as DEFAULT_ZONES, MACHINES as DEFAULT_MACHINES, getFactorySummary } from '../data/factoryData';
import { MetricCard, StatusDot, Badge } from '../components/common';
import { Factory3DFloor } from '../components/digital-twin/Factory3DFloor';
import { fetchFactoryOverview, subscribeToLiveStream } from '../services/api';

const ICON_MAP = {
  Cog, Waves, Wind, Zap, ArrowRight, Package, Microscope, Bot,
};

export default function FactoryOverview() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState(getFactorySummary());
  const [zones, setZones] = useState(DEFAULT_ZONES);
  const [machines, setMachines] = useState(DEFAULT_MACHINES);
  const [telemetryByMachine, setTelemetryByMachine] = useState({});
  const [viewMode, setViewMode] = useState('3d');
  const [zoneFilter, setZoneFilter] = useState('all'); // 'all' | 'attention' | 'nominal'

  useEffect(() => {
    let active = true;
    fetchFactoryOverview().then((data) => {
      if (!active) return;
      if (data.zones) setZones(data.zones);
      if (data.machines) setMachines(data.machines);
      if (data.summary) setSummary(data.summary);
      if (data.telemetryByMachine) setTelemetryByMachine(data.telemetryByMachine);
    });

    const unsubscribe = subscribeToLiveStream((snap) => {
      if (snap?.summary) setSummary(snap.summary);
      if (snap?.machines) setMachines(snap.machines);
      if (snap?.telemetryByMachine) setTelemetryByMachine(snap.telemetryByMachine);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const attentionCount = (summary.warnings || 0) + (summary.critical || 0);
  const livePowerKw = Object.values(machines).reduce((sum, m) => {
    const pwr = telemetryByMachine[m.id]?.activePower?.value;
    if (pwr != null && !Number.isNaN(Number(pwr))) return sum + Number(pwr);
    return sum;
  }, 0);
  const estimatedPowerKw = livePowerKw > 0
    ? Math.round(livePowerKw * 10) / 10
    : Math.round(Object.values(machines).reduce((s, m) => s + ((m.ratedPowerKw || 12) * 0.62), 0));

  const visibleZones = zones.filter((zone) => {
    if (zoneFilter === 'all') return true;
    const zMachines = zone.machines.map(id => machines[id]).filter(Boolean);
    const needsAttn = zMachines.some(m => m.status === 'critical' || m.status === 'warning');
    return zoneFilter === 'attention' ? needsAttn : !needsAttn;
  });

  return (
    <div className="factory-overview">
      <div className="section-header">
        <div className="section-header__left">
          <h1 className="section-header__title">
            <Factory size={20} strokeWidth={1.75} style={{ color: 'var(--text-muted)' }} />
            Factory Floor
          </h1>
          <p className="section-header__subtitle">
            Live equipment health and operating status across {zones.length} production zones
          </p>
        </div>

        <div className="segmented-control" role="tablist" aria-label="Floor view mode">
          <button
            onClick={() => setViewMode('3d')}
            className={`segmented-control__btn ${viewMode === '3d' ? 'segmented-control__btn--active' : ''}`}
          >
            <Box size={14} strokeWidth={1.75} />
            <span>3D Floor</span>
          </button>
          <button
            onClick={() => setViewMode('grid')}
            className={`segmented-control__btn ${viewMode === 'grid' ? 'segmented-control__btn--active' : ''}`}
          >
            <Grid size={14} strokeWidth={1.75} />
            <span>Zone Grid</span>
          </button>
        </div>
      </div>

      <div className="factory-stats">
        <MetricCard
          label="Total Assets"
          value={summary.totalMachines}
          icon={Activity}
          trend="stable"
          trendValue={`${summary.running} nominal · ${attentionCount} flagged`}
        />
        <MetricCard
          label="Live Plant Load"
          value={estimatedPowerKw}
          unit="kW"
          icon={Zap}
          trend="stable"
          trendValue={`${summary.uptime ?? 98.5}% scheduled availability`}
        />
        <MetricCard
          label="Needs Attention"
          value={attentionCount}
          icon={AlertTriangle}
          trend={attentionCount > 0 ? 'down' : 'stable'}
          trendValue={attentionCount > 0 ? 'Inspection queued' : 'All systems nominal'}
        />
        <MetricCard
          label="Fleet Health"
          value={summary.avgHealth}
          unit="%"
          icon={Gauge}
          trend={summary.avgHealth >= 80 ? 'up' : 'down'}
          trendValue="Weighted ISO index"
        />
      </div>

      {viewMode === '3d' ? (
        <Factory3DFloor />
      ) : (
        <>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div className="segmented-control" role="tablist" aria-label="Filter zone cards">
              {[
                { id: 'all', label: `All Zones (${zones.length})` },
                { id: 'attention', label: 'Flagged' },
                { id: 'nominal', label: 'Healthy' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setZoneFilter(tab.id)}
                  className={`segmented-control__btn ${zoneFilter === tab.id ? 'segmented-control__btn--active' : ''}`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              Click any machine row to inspect live 3D twin &amp; SCADA schematic
            </span>
          </div>

          <div className="factory-floor">
            {visibleZones.map((zone) => {
              const zoneMachines = zone.machines.map(id => machines[id]).filter(Boolean);
              const hasCritical = zoneMachines.some(m => m.status === 'critical');
              const hasWarning = zoneMachines.some(m => m.status === 'warning');
              const ZoneIcon = ICON_MAP[zone.icon] || Cog;

              return (
                <div key={zone.id} className="zone-card">
                  <div className="zone-card__header">
                    <div className="zone-card__icon">
                      <ZoneIcon size={18} strokeWidth={1.75} />
                    </div>
                    <Badge variant={hasCritical ? 'critical' : hasWarning ? 'warning' : 'healthy'}>
                      {hasCritical ? 'Critical' : hasWarning ? 'Warning' : 'Healthy'}
                    </Badge>
                  </div>

                  <h3 className="zone-card__name">{zone.name}</h3>
                  <p className="zone-card__description">{zone.description}</p>

                  <div className="zone-card__machines">
                    {zoneMachines.map(machine => {
                      const liveTel = telemetryByMachine[machine.id];
                      const liveTemp = liveTel?.temperature?.value;
                      const liveVib = liveTel?.vibration?.value;
                      const livePwr = liveTel?.activePower?.value;
                      const healthColor = machine.health >= 80 ? 'var(--status-healthy)'
                        : machine.health >= 50 ? 'var(--status-warning)'
                        : 'var(--status-critical)';
                      return (
                        <div
                          key={machine.id}
                          className="zone-card__machine-row"
                          style={{ cursor: 'pointer', flexDirection: 'column', alignItems: 'stretch', gap: '6px' }}
                          onClick={() => navigate(`/digital-twin/${machine.id}`)}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                            <div className="zone-card__machine-info">
                              <StatusDot status={machine.status} />
                              <span style={{ color: 'var(--text-primary)', fontWeight: 600 }}>{machine.name}</span>
                            </div>
                            <span
                              className="zone-card__machine-health"
                              style={{ color: healthColor }}
                            >
                              {machine.health}%
                            </span>
                          </div>
                          <div className="driver-bar">
                            <div className="driver-bar__fill" style={{ width: `${Math.max(4, machine.health)}%`, background: healthColor }} />
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                            <span>{machine.id}</span>
                            <span className="tabular-nums">
                              {liveTemp != null ? `${liveTemp}°C` : '—'}
                              {liveVib != null ? ` · ${liveVib} mm/s` : ''}
                              {livePwr != null ? ` · ${livePwr} kW` : ''}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  <div className="zone-card__footer">
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {zoneMachines[0]?.manufacturer} {zoneMachines[0]?.type}
                    </span>
                    <button
                      onClick={() => navigate(`/digital-twin/${zoneMachines[0]?.id || ''}`)}
                      className="btn btn--secondary btn--sm"
                    >
                      <span>Open Twin</span>
                      <ChevronRight size={13} strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
