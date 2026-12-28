/* ===================================================================
   Machine Digital Twin — Industrial 3D CAD, ISA-101 SCADA & Real-Time Telemetry
   =================================================================== */

import { useState, useEffect, useMemo } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  Cpu, Activity, TrendingUp, AlertTriangle, Box, Layers,
  QrCode, Sliders, ShieldCheck, RotateCcw, Play, Download, Radio
} from 'lucide-react';
import {
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Area, AreaChart, Legend
} from 'recharts';
import { MACHINES as DEFAULT_MACHINES, generateSensorData, generatePrediction, generateHistoricalData } from '../data/factoryData';
import {
  fetchMachineTelemetry,
  fetchMachinePrediction,
  fetchCurvesAnalysis,
  subscribeToLiveStream,
  triggerBackendSimulation,
  resetBackendSimulation,
  getDatasetExportUrl,
} from '../services/api';
import {
  HealthRing, Badge,
  HQCurve, WeibullPlot, ExportPdfButton, VibrationFFT, WhatIfSimulator
} from '../components/common';
import { Machine3DViewer } from '../components/digital-twin/Machine3DViewer';
import { AssetQRCodeModal } from '../components/common/AssetQRCodeModal';
import { PumpSCADAView } from '../components/digital-twin/PumpSCADAView';
import { CNCSCADAView } from '../components/digital-twin/CNCSCADAView';
import { CompressorSCADAView } from '../components/digital-twin/CompressorSCADAView';
import { ConveyorSCADAView } from '../components/digital-twin/ConveyorSCADAView';
import { TransformerSCADAView } from '../components/digital-twin/TransformerSCADAView';
import { RobotSCADAView } from '../components/digital-twin/RobotSCADAView';

const ASSET_ORDER = ['P-101', 'CNC-001', 'COMP-201', 'CONV-401', 'XFMR-302', 'ROB-001'];

function buildFallbackChannels(sensors) {
  const temp = Number(sensors?.temperature?.value ?? sensors?.temperature ?? 45);
  const vib = Number(sensors?.vibration?.value ?? sensors?.vibration ?? 1.2);
  const eff = Number(sensors?.efficiency?.value ?? sensors?.efficiency ?? 92);
  const pwr = Number(sensors?.activePower?.value ?? sensors?.activePower ?? 14);
  return [
    { tag: 'TI-101', label: 'Primary Temperature', value: temp, unit: '°C', min: 20, max: 110, warn: 75, crit: 90, pct: Math.min(100, Math.max(0, Math.round(((temp - 20) / 90) * 100))), warnPct: 61, status: temp > 90 ? 'CRITICAL' : temp > 75 ? 'WARNING' : 'NORMAL' },
    { tag: 'VI-101', label: 'Vibration RMS', value: vib, unit: 'mm/s', min: 0, max: 8, warn: 3.5, crit: 5.5, pct: Math.min(100, Math.round((vib / 8) * 100)), warnPct: 44, status: vib > 5.5 ? 'CRITICAL' : vib > 3.5 ? 'WARNING' : 'NORMAL' },
    { tag: 'EI-101', label: 'Operating Efficiency', value: eff, unit: '%', min: 60, max: 100, warn: 85, crit: 75, pct: Math.min(100, Math.max(0, Math.round(((eff - 60) / 40) * 100))), warnPct: 63, status: eff < 75 ? 'CRITICAL' : eff < 85 ? 'WARNING' : 'NORMAL' },
    { tag: 'JI-101', label: 'Active Power Draw', value: pwr, unit: 'kW', min: 0, max: 60, warn: 48, crit: 55, pct: Math.min(100, Math.round((pwr / 60) * 100)), warnPct: 80, status: 'NORMAL' },
  ];
}

function formatTickTime(ts) {
  if (!ts) return '';
  if (typeof ts === 'string' && /^\d{1,2}:\d{2}(:\d{2})?/.test(ts.trim())) {
    return ts.trim();
  }
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return String(ts);
    return d.toLocaleTimeString([], { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return String(ts);
  }
}

export default function DigitalTwin() {
  const { machineId: paramMachineId } = useParams();
  const navigate = useNavigate();

  const [viewMode, setViewMode] = useState('3D');
  const [diagTab, setDiagTab] = useState('oscilloscope');
  const [trendDays, setTrendDays] = useState(30);
  const [trendChannel, setTrendChannel] = useState('health-temp');
  const [showQRModal, setShowQRModal] = useState(false);
  const [simActive, setSimActive] = useState(false);
  const [streamConnected, setStreamConnected] = useState(false);

  const selectedMachineId = (paramMachineId && DEFAULT_MACHINES[paramMachineId]) ? paramMachineId : 'P-101';

  const [allMachines, setAllMachines] = useState(() => ({ ...DEFAULT_MACHINES }));
  const [machine, setMachine] = useState(() => DEFAULT_MACHINES[selectedMachineId] || DEFAULT_MACHINES['P-101']);
  const [sensors, setSensors] = useState(() => generateSensorData(selectedMachineId));
  const [liveSamples, setLiveSamples] = useState([]);
  const [prediction, setPrediction] = useState(() => generatePrediction(selectedMachineId));
  const [history, setHistory] = useState(() => generateHistoricalData(selectedMachineId, 30));
  const [curvesData, setCurvesData] = useState(null);

  useEffect(() => {
    let active = true;

    const loadAll = async () => {
      const [telData, predData, curvesRes] = await Promise.all([
        fetchMachineTelemetry(selectedMachineId, trendDays),
        fetchMachinePrediction(selectedMachineId),
        fetchCurvesAnalysis(selectedMachineId).catch(() => null),
      ]);
      if (!active) return;
      if (telData?.machine) setMachine(telData.machine);
      if (telData?.telemetry) setSensors(telData.telemetry);
      if (Array.isArray(telData?.liveSamples)) setLiveSamples(telData.liveSamples);
      if (telData?.history?.length) setHistory(telData.history);
      if (predData) setPrediction(predData);
      if (curvesRes) setCurvesData(curvesRes);
    };

    loadAll();

    const unsub = subscribeToLiveStream((snap) => {
      if (!active || !snap) return;
      setStreamConnected(Boolean(snap.connected));
      if (snap.machines) setAllMachines(snap.machines);
      const liveM = snap.machines?.[selectedMachineId];
      const liveTel = snap.telemetryByMachine?.[selectedMachineId];
      const liveStream = snap.liveSamplesByMachine?.[selectedMachineId];
      if (liveM) setMachine(liveM);
      if (liveTel) setSensors(liveTel);
      if (Array.isArray(liveStream) && liveStream.length > 0) {
        setLiveSamples(liveStream);
      }
      if (snap.simulation) {
        setSimActive(Boolean(snap.simulation.active && snap.simulation.machineId === selectedMachineId));
      }
    });

    const predInterval = setInterval(async () => {
      const predData = await fetchMachinePrediction(selectedMachineId);
      if (active && predData) setPrediction(predData);
    }, 3000);

    return () => {
      active = false;
      unsub();
      clearInterval(predInterval);
    };
  }, [selectedMachineId, trendDays]);

  const handleMachineSelect = (newId) => {
    navigate(`/digital-twin/${newId}`);
  };

  const handleToggleFaultTest = async () => {
    if (simActive || machine.health < 70) {
      await resetBackendSimulation(selectedMachineId).catch(() => {});
      setSimActive(false);
    } else {
      setSimActive(true);
      await triggerBackendSimulation(selectedMachineId, 20).catch(() => {});
    }
  };

  const liveChannels = useMemo(() => {
    if (Array.isArray(sensors?.liveChannels) && sensors.liveChannels.length > 0) {
      return sensors.liveChannels;
    }
    return buildFallbackChannels(sensors);
  }, [sensors]);

  const diagnosticsSummary = sensors?.diagnosticsSummary
    || 'Asset operating inside OEM tolerance band; live 1.2s telemetry nominal.';

  const hasCriticalChannel = liveChannels.some((ch) => ch.status === 'CRITICAL');
  const hasWarnChannel = liveChannels.some((ch) => ch.status === 'WARNING');

  const chartSamples = useMemo(() => (
    liveSamples.map((s) => ({
      ...s,
      timeLabel: formatTickTime(s.ts),
    }))
  ), [liveSamples]);

  const procSeriesLabel = chartSamples[chartSamples.length - 1]?.procLabel || 'Process Load';

  return (
    <div className="digital-twin">
      {/* Top Industrial Header */}
      <div className="twin-header">
        <div className="twin-header__info">
          <div className="twin-header__icon">
            <Cpu size={20} strokeWidth={1.75} />
          </div>
          <div className="twin-header__text">
            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-3)', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0 }}>{machine.name}</h1>
              <span className={`twin-live-pill ${streamConnected ? '' : 'twin-live-pill--offline'}`}>
                <span className="twin-live-pill__dot" />
                <span>{streamConnected ? '1.2s Live Stream' : 'Connecting Stream'}</span>
              </span>
            </div>
            <div className="twin-header__meta">
              <span>{machine.manufacturer} {machine.model}</span>
              <span>·</span>
              <span>{machine.serialNumber || machine.id}</span>
              <span>·</span>
              <span>{(machine.runtimeHours || 0).toLocaleString()} hrs</span>
              <span>·</span>
              <Badge variant={machine.status}>{machine.status}</Badge>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--sp-2)', flexWrap: 'wrap' }}>
          <button
            onClick={handleToggleFaultTest}
            className={simActive || machine.health < 70 ? 'btn btn--secondary' : 'btn btn--danger-outline'}
          >
            {simActive || machine.health < 70 ? <RotateCcw size={14} strokeWidth={1.75} /> : <Play size={14} strokeWidth={1.75} />}
            <span>{simActive ? 'Reset Asset' : machine.health < 70 ? 'Restore Healthy' : 'Test Fault'}</span>
          </button>

          <a
            href={getDatasetExportUrl(selectedMachineId, 'csv')}
            download={`${selectedMachineId}-telemetry-90d.csv`}
            className="btn btn--secondary"
            style={{ textDecoration: 'none' }}
          >
            <Download size={14} strokeWidth={1.75} />
            <span>90D CSV</span>
          </a>

          <button onClick={() => setShowQRModal(true)} className="btn btn--secondary">
            <QrCode size={14} strokeWidth={1.75} />
            <span>Tag</span>
          </button>

          <ExportPdfButton label="Report" />
          <HealthRing value={machine.health} size={68} label="Health" />
        </div>
      </div>

      {/* Quick 6-Asset Pill Switcher */}
      <div className="twin-asset-strip" role="navigation" aria-label="Plant Asset Selector">
        {ASSET_ORDER.map((id) => {
          const item = allMachines[id] || DEFAULT_MACHINES[id];
          if (!item) return null;
          const isActive = id === selectedMachineId;
          return (
            <button
              key={id}
              onClick={() => handleMachineSelect(id)}
              className={`twin-asset-pill ${isActive ? 'twin-asset-pill--active' : ''}`}
            >
              <span className={`status-dot status-dot--${item.status || 'healthy'}`} />
              <span className="twin-asset-pill__code">{id}</span>
              <span>{item.shortName || item.name}</span>
              <span className="twin-asset-pill__health">{item.health}%</span>
            </button>
          );
        })}
      </div>

      {/* Hero Split: Interactive CAD/SCADA (7fr) + Live 6-Channel Instrumentation Rack (5fr) */}
      <div className="twin-hero-grid">
        <div className="twin-panel">
          <div className="twin-panel__title">
            <div className="twin-panel__title-left">
              <ShieldCheck size={16} strokeWidth={1.75} className="twin-panel__title-icon" />
              <span>Interactive Equipment Twin</span>
            </div>
            <div className="segmented-control">
              <button
                onClick={() => setViewMode('3D')}
                className={`segmented-control__btn ${viewMode === '3D' ? 'segmented-control__btn--active' : ''}`}
              >
                <Box size={13} strokeWidth={1.75} />
                <span>3D CAD</span>
              </button>
              <button
                onClick={() => setViewMode('2D')}
                className={`segmented-control__btn ${viewMode === '2D' ? 'segmented-control__btn--active' : ''}`}
              >
                <Layers size={13} strokeWidth={1.75} />
                <span>2D SCADA</span>
              </button>
            </div>
          </div>

          {viewMode === '3D' ? (
            <Machine3DViewer machine={machine} sensors={sensors} health={machine.health} isSimulation={machine.health < 55} />
          ) : (
            (selectedMachineId === 'P-101' || machine.type?.includes('Pump')) ? (
              <PumpSCADAView sensors={sensors} machine={machine} />
            ) : (selectedMachineId === 'CNC-001' || machine.type?.includes('Milling') || machine.type?.includes('CNC')) ? (
              <CNCSCADAView sensors={sensors} machine={machine} />
            ) : (selectedMachineId === 'COMP-201' || machine.type?.includes('Compressor')) ? (
              <CompressorSCADAView sensors={sensors} machine={machine} />
            ) : (selectedMachineId === 'CONV-401' || machine.type?.includes('Conveyor')) ? (
              <ConveyorSCADAView sensors={sensors} machine={machine} />
            ) : (selectedMachineId === 'XFMR-302' || machine.type?.includes('Transformer')) ? (
              <TransformerSCADAView sensors={sensors} machine={machine} />
            ) : (
              <RobotSCADAView sensors={sensors} machine={machine} />
            )
          )}
        </div>

        {/* Right: Server-Driven ISA-18.2 Live Telemetry Rack */}
        <div className="twin-panel telemetry-rack">
          <div className="twin-panel__title">
            <div className="twin-panel__title-left">
              <Radio size={16} strokeWidth={1.75} className="twin-panel__title-icon" />
              <span>Live Instrumentation Rack</span>
            </div>
            <Badge variant={hasCriticalChannel ? 'critical' : hasWarnChannel ? 'warning' : 'healthy'}>
              {hasCriticalChannel ? 'ALARM' : hasWarnChannel ? 'ADVISORY' : 'NOMINAL'}
            </Badge>
          </div>

          <div className={`diagnostic-callout ${
            hasCriticalChannel ? 'diagnostic-callout--critical' : hasWarnChannel ? 'diagnostic-callout--warning' : ''
          }`}>
            {diagnosticsSummary}
          </div>

          <div className="channel-list">
            {liveChannels.map((ch) => {
              const statusClass = ch.status === 'CRITICAL' ? 'critical' : ch.status === 'WARNING' ? 'warning' : 'normal';
              return (
                <div key={ch.tag} className="channel-row">
                  <div className="channel-row__top">
                    <div className="channel-row__label-wrap">
                      <span className="channel-row__tag">{ch.tag}</span>
                      <span className="channel-row__label">{ch.label}</span>
                    </div>
                    <span className="channel-row__val">
                      {ch.value}
                      {ch.unit && <span className="channel-row__unit">{ch.unit}</span>}
                    </span>
                  </div>

                  <div className="channel-bar" title={`Warn limit: ${ch.warn} ${ch.unit} | Crit limit: ${ch.crit} ${ch.unit}`}>
                    <div
                      className={`channel-bar__fill channel-bar__fill--${statusClass}`}
                      style={{ width: `${Math.max(4, Math.min(100, ch.pct))}%` }}
                    />
                    <span
                      className="channel-bar__warn-tick"
                      style={{ left: `${Math.max(2, Math.min(97, ch.warnPct))}%` }}
                    />
                  </div>

                  <div className="channel-row__limits">
                    <span>{ch.min} {ch.unit}</span>
                    <span>Warn {ch.warn}</span>
                    <span>{ch.max} {ch.unit}</span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="telemetry-rack__spec-grid">
            <div className="telemetry-rack__spec-item">
              <span className="telemetry-rack__spec-label">Bearing / Core</span>
              <span className="telemetry-rack__spec-val" title={machine.bearingSpec}>
                {machine.bearingSpec || 'OEM Industrial Spec'}
              </span>
            </div>
            <div className="telemetry-rack__spec-item">
              <span className="telemetry-rack__spec-label">Rated Capacity</span>
              <span className="telemetry-rack__spec-val">
                {machine.ratedPowerKw ? `${machine.ratedPowerKw} kW` : 'Standard'}
              </span>
            </div>
            <div className="telemetry-rack__spec-item">
              <span className="telemetry-rack__spec-label">RUL Estimate</span>
              <span className="telemetry-rack__spec-val">
                {prediction?.remainingUsefulLife ?? '--'} days
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Diagnostic Workspace Tabs */}
      <div className="twin-tabs" role="tablist">
        {[
          { id: 'oscilloscope', label: 'Live Oscilloscope (1.2s)', icon: Activity },
          { id: 'ai', label: 'History & Risk (90D)', icon: TrendingUp },
          { id: 'fft', label: 'Vibration Spectrum', icon: Radio },
          { id: 'curves', label: 'Simulator & Curves', icon: Sliders },
        ].map((tab) => {
          const TabIcon = tab.icon;
          const isActive = diagTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              onClick={() => setDiagTab(tab.id)}
              className={`twin-tab-btn ${isActive ? 'twin-tab-btn--active' : ''}`}
            >
              <TabIcon size={15} strokeWidth={1.75} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab 1: Synchronized 1.2s Streaming Oscilloscope */}
      {diagTab === 'oscilloscope' && (
        <div className="oscilloscope-grid">
          <div className="twin-panel">
            <div className="twin-panel__title">
              <div className="twin-panel__title-left">
                <Activity size={16} strokeWidth={1.75} className="twin-panel__title-icon" />
                <span>Vibration RMS &amp; PeakVue Trace</span>
              </div>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                {chartSamples.length} ticks @ 1.2s
              </span>
            </div>
            {chartSamples.length > 1 && (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={chartSamples}>
                  <defs>
                    <linearGradient id="oscVibGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="oscEnvGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#b91c1c" stopOpacity={0.14} />
                      <stop offset="95%" stopColor="#b91c1c" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="timeLabel" stroke="var(--text-muted)" tick={{ fontSize: 10 }} minTickGap={28} />
                  <YAxis stroke="var(--text-muted)" tick={{ fontSize: 10 }} width={36} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--chart-tooltip-bg)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: '11px', color: 'var(--text-secondary)' }} />
                  <Area type="monotone" dataKey="vib" stroke="#1d4ed8" fill="url(#oscVibGrad)" strokeWidth={2} name="ISO Vib (mm/s)" isAnimationActive={false} />
                  <Area type="monotone" dataKey="env" stroke="#b91c1c" fill="url(#oscEnvGrad)" strokeWidth={1.75} name="PeakVue (gE)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="twin-panel">
            <div className="twin-panel__title">
              <div className="twin-panel__title-left">
                <TrendingUp size={16} strokeWidth={1.75} className="twin-panel__title-icon" />
                <span>{procSeriesLabel} &amp; Thermal Trace</span>
              </div>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                Real-Time SCADA Buffer
              </span>
            </div>
            {chartSamples.length > 1 && (
              <ResponsiveContainer width="100%" height={240}>
                <AreaChart data={chartSamples}>
                  <defs>
                    <linearGradient id="oscProcGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#047857" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#047857" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="oscTempGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#b45309" stopOpacity={0.14} />
                      <stop offset="95%" stopColor="#b45309" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="timeLabel" stroke="var(--text-muted)" tick={{ fontSize: 10 }} minTickGap={28} />
                  <YAxis stroke="var(--text-muted)" tick={{ fontSize: 10 }} width={40} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--chart-tooltip-bg)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: '11px', color: 'var(--text-secondary)' }} />
                  <Area type="monotone" dataKey="proc" stroke="#047857" fill="url(#oscProcGrad)" strokeWidth={2} name={procSeriesLabel} isAnimationActive={false} />
                  <Area type="monotone" dataKey="temp" stroke="#b45309" fill="url(#oscTempGrad)" strokeWidth={1.75} name="Temp (°C)" isAnimationActive={false} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}

      {/* Tab 2: 90-Day History & Predictive Risk */}
      {diagTab === 'ai' && (
        <div className="twin-grid">
          <div className="twin-panel">
            <div className="twin-panel__title">
              <div className="twin-panel__title-left">
                <AlertTriangle size={16} strokeWidth={1.75} className="twin-panel__title-icon" />
                <span>Failure Risk &amp; Service Window</span>
              </div>
              <Badge variant={prediction.riskLevel === 'CRITICAL' ? 'critical' : prediction.riskLevel === 'HIGH' ? 'warning' : 'healthy'}>
                {prediction.riskLevel}
              </Badge>
            </div>
            <div style={{ display: 'flex', gap: 'var(--sp-5)', alignItems: 'center' }}>
              <HealthRing
                value={Math.max(0, 100 - prediction.failureProbability)}
                size={90}
                label="Safety"
              />
              <div style={{ flex: 1 }}>
                <div style={{ marginBottom: 'var(--sp-3)' }}>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Failure Risk</div>
                  <div className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-2xl)', fontWeight: 'var(--fw-bold)', color: prediction.failureProbability > 50 ? 'var(--status-critical)' : 'var(--status-warning)' }}>
                    {prediction.failureProbability}%
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase' }}>Estimated Life Left</div>
                  <div className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontSize: 'var(--fs-xl)', fontWeight: 'var(--fw-bold)', color: 'var(--text-primary)' }}>
                    {prediction.remainingUsefulLife} <span style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-muted)', fontWeight: 400 }}>days</span>
                  </div>
                </div>
              </div>
            </div>

            <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Likely Wear Areas
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {(prediction.failureModes || []).slice(0, 3).map((mode, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  padding: '10px 12px', background: 'var(--bg-tertiary)',
                  borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)',
                  fontSize: 'var(--fs-sm)',
                }}>
                  <span style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>{mode.mode}</span>
                  <span className="tabular-nums" style={{
                    fontFamily: 'var(--font-mono)', fontWeight: 'var(--fw-semibold)',
                    color: mode.probability > 50 ? 'var(--status-critical)' : mode.probability > 25 ? 'var(--status-warning)' : 'var(--status-healthy)',
                  }}>
                    {Math.max(0, mode.probability)}%
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="twin-panel">
            <div className="twin-panel__title">
              <div className="twin-panel__title-left">
                <TrendingUp size={16} strokeWidth={1.75} className="twin-panel__title-icon" />
                <span>{trendDays}-Day Sensor History</span>
              </div>

              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
                <div className="segmented-control">
                  {[
                    { id: 'health-temp', label: 'Health & Temp' },
                    { id: 'vib-envelope', label: 'Vibration' },
                    { id: 'eff-power', label: 'Efficiency' },
                  ].map((ch) => (
                    <button
                      key={ch.id}
                      onClick={() => setTrendChannel(ch.id)}
                      className={`segmented-control__btn ${trendChannel === ch.id ? 'segmented-control__btn--active' : ''}`}
                    >
                      {ch.label}
                    </button>
                  ))}
                </div>
                <div className="segmented-control">
                  {[7, 30, 90].map((d) => (
                    <button
                      key={d}
                      onClick={() => setTrendDays(d)}
                      className={`segmented-control__btn ${trendDays === d ? 'segmented-control__btn--active' : ''}`}
                    >
                      {d}D
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {history.length > 1 && (
              <ResponsiveContainer width="100%" height={280}>
                <AreaChart data={history}>
                  <defs>
                    <linearGradient id="healthGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#1d4ed8" stopOpacity={0.16} />
                      <stop offset="95%" stopColor="#1d4ed8" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="tempGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#b45309" stopOpacity={0.14} />
                      <stop offset="95%" stopColor="#b45309" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                  <XAxis dataKey="day" stroke="var(--text-muted)" tick={{ fontSize: 11 }} />
                  <YAxis stroke="var(--text-muted)" tick={{ fontSize: 11 }} />
                  <Tooltip
                    contentStyle={{
                      background: 'var(--chart-tooltip-bg)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: '6px',
                      fontSize: '12px',
                    }}
                  />
                  <Legend verticalAlign="top" height={24} wrapperStyle={{ fontSize: '11px', color: 'var(--text-secondary)' }} />
                  {trendChannel === 'health-temp' && (
                    <>
                      <Area type="monotone" dataKey="health" stroke="#1d4ed8" fill="url(#healthGradient)" strokeWidth={2} name="Health %" isAnimationActive={false} />
                      <Area type="monotone" dataKey="bearingDE" stroke="#b45309" fill="url(#tempGradient)" strokeWidth={2} name="Temperature °C" isAnimationActive={false} />
                    </>
                  )}
                  {trendChannel === 'vib-envelope' && (
                    <>
                      <Area type="monotone" dataKey="vibration" stroke="#1d4ed8" fill="url(#healthGradient)" strokeWidth={2} name="Vibration mm/s" isAnimationActive={false} />
                      <Area type="monotone" dataKey="vibrationEnvelope" stroke="#b91c1c" fill="url(#tempGradient)" strokeWidth={2} name="Shock Energy gE" isAnimationActive={false} />
                    </>
                  )}
                  {trendChannel === 'eff-power' && (
                    <>
                      <Area type="monotone" dataKey="efficiency" stroke="#047857" fill="url(#healthGradient)" strokeWidth={2} name="Efficiency %" isAnimationActive={false} />
                      <Area type="monotone" dataKey="activePowerKw" stroke="#1d4ed8" fill="url(#tempGradient)" strokeWidth={2} name="Power kW" isAnimationActive={false} />
                    </>
                  )}
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: FFT Bearing Harmonic Analysis */}
      {diagTab === 'fft' && (
        <div className="twin-panel">
          <VibrationFFT machineId={selectedMachineId} />
        </div>
      )}

      {/* Tab 4: What-If Load Simulator & Performance / Weibull Curves */}
      {diagTab === 'curves' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
          <div className="twin-panel">
            <WhatIfSimulator
              machineId={selectedMachineId}
              baseRUL={prediction.remainingUsefulLife}
              ratedRpm={machine.ratedRpm ?? 1450}
              machineName={machine.name}
            />
          </div>
          <div className="twin-grid">
            <div className="twin-panel">
              <HQCurve hqCurve={curvesData?.hqCurve} />
            </div>
            <div className="twin-panel">
              <WeibullPlot weibull={curvesData?.weibull} />
            </div>
          </div>
        </div>
      )}

      {showQRModal && (
        <AssetQRCodeModal
          machine={machine}
          onClose={() => setShowQRModal(false)}
        />
      )}
    </div>
  );
}
