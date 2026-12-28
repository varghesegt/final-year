import { useEffect, useState } from 'react';
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid,
  Tooltip, ReferenceLine
} from 'recharts';
import { Activity, Database } from 'lucide-react';
import { fetchFftSpectrum, fetchCwruSegments, fetchCwruAnalysis } from '../../services/api';

export function VibrationFFT({ machineId = 'P-101' }) {
  const [mode, setMode] = useState('twin'); // 'twin' | 'cwru'
  const [fftData, setFftData] = useState(null);
  const [cwruList, setCwruList] = useState([]);
  const [selectedSegment, setSelectedSegment] = useState('CWRU-130-OR007-0HP');
  const [cwruResult, setCwruResult] = useState(null);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    if (mode !== 'twin') return undefined;
    let active = true;
    const load = () => {
      fetchFftSpectrum(machineId)
        .then((res) => { if (active && res) { setFftData(res); setLoadError(null); } })
        .catch(() => { if (active) setLoadError('Connect backend (npm run dev:full) for live Radix-2 FFT.'); });
    };
    load();
    const interval = setInterval(load, 3000);
    return () => {
      active = false;
      clearInterval(interval);
    };
  }, [machineId, mode]);

  useEffect(() => {
    if (mode !== 'cwru') return undefined;
    let active = true;
    fetchCwruSegments()
      .then((res) => {
        if (!active) return;
        const list = res?.segments || [];
        setCwruList(list);
        if (list.length > 0 && !list.some((s) => s.id === selectedSegment)) {
          setSelectedSegment(list[0].id);
        }
      })
      .catch(() => { if (active) setLoadError('Start backend (npm run dev:full) to replay CWRU recordings.'); });
    return () => { active = false; };
  }, [mode]);

  useEffect(() => {
    if (mode !== 'cwru' || !selectedSegment) return undefined;
    let active = true;
    fetchCwruAnalysis(selectedSegment)
      .then((res) => { if (active && res) { setCwruResult(res); setLoadError(null); } })
      .catch(() => { if (active) setLoadError('Could not load CWRU segment analysis.'); });
    return () => { active = false; };
  }, [mode, selectedSegment]);

  const isCwru = mode === 'cwru';
  const spectrum = isCwru ? (cwruResult?.envelopeSpectrum || []) : (fftData?.spectrum || []);
  const maxAmp = spectrum.length ? Math.max(...spectrum.map((d) => d.amplitude)) : 2.5;
  const markers = isCwru ? (cwruResult?.markers || []) : (fftData?.markers || []);
  const yUnit = isCwru ? ' g' : ' mm/s';
  const yDomainMax = isCwru
    ? Math.max(0.05, Math.ceil(maxAmp * 1.25 * 100) / 100)
    : Math.max(5, Math.ceil(maxAmp + 1));

  const badgeLabel = isCwru
    ? (cwruResult?.classification
      ? `Pred: ${cwruResult.classification.predictedClass} (${cwruResult.classification.confidencePct}%)`
      : 'CWRU Replay')
    : (fftData?.isoSeverity || 'Loading…');

  const badgeVariant = isCwru
    ? (cwruResult?.classification?.predictedClass === 'Normal' ? 'healthy'
      : cwruResult?.classification?.predictedClass === cwruResult?.segmentMeta?.groundTruthLabel ? 'warning' : 'critical')
    : (fftData?.severityVariant || 'healthy');

  return (
    <div style={{ width: '100%' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '12px', flexWrap: 'wrap', gap: '10px' }}>
        <div>
          <div style={{ fontSize: 'var(--fs-sm)', color: 'var(--text-primary)', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '8px' }}>
            {isCwru
              ? <Database size={16} strokeWidth={1.75} style={{ color: 'var(--accent-blue)' }} />
              : <Activity size={16} strokeWidth={1.75} style={{ color: 'var(--text-muted)' }} />}
            {isCwru ? 'CWRU Real Bearing Hilbert Envelope Spectrum' : (fftData?.title || 'Vibration Frequency Spectrum')}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
            {isCwru
              ? (cwruResult
                ? `SKF 6205-2RS · ${cwruResult.segmentMeta.rpm} RPM · Ground Truth: ${cwruResult.segmentMeta.groundTruthLabel} (${cwruResult.segmentMeta.faultDiameter}) · Compute: ${cwruResult.computeMs} ms`
                : 'Physical accelerometer replay from CWRU Bearing Data Center (12 kHz harmonized)')
              : (fftData?.subtitle || 'Real Cooley-Tukey Radix-2 FFT on asset vibration signal')}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <div className="segmented-control" role="tablist" aria-label="Spectrum data source">
            <button
              onClick={() => setMode('twin')}
              className={`segmented-control__btn ${mode === 'twin' ? 'segmented-control__btn--active' : ''}`}
            >
              Twin FFT
            </button>
            <button
              onClick={() => setMode('cwru')}
              className={`segmented-control__btn ${mode === 'cwru' ? 'segmented-control__btn--active' : ''}`}
            >
              CWRU Real Data
            </button>
          </div>
          <span className={`badge badge--${badgeVariant}`}>{badgeLabel}</span>
        </div>
      </div>

      {isCwru && cwruList.length > 0 && (
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '12px', flexWrap: 'wrap', fontSize: '12px' }}>
          <label htmlFor="cwru-seg-select" style={{ color: 'var(--text-secondary)', fontWeight: 500 }}>
            Recording:
          </label>
          <select
            id="cwru-seg-select"
            value={selectedSegment}
            onChange={(e) => setSelectedSegment(e.target.value)}
            style={{
              padding: '5px 10px',
              borderRadius: 'var(--radius-sm)',
              border: '1px solid var(--border-default)',
              background: 'var(--bg-primary)',
              color: 'var(--text-primary)',
              fontSize: '12px',
              fontFamily: 'var(--font-mono)',
            }}
          >
            {cwruList.map((seg) => (
              <option key={seg.id} value={seg.id}>
                {seg.recordId}.mat — {seg.label} ({seg.faultDiameter}) · {seg.loadHp} HP / {seg.rpm} RPM
              </option>
            ))}
          </select>
          {cwruResult?.timeDomain && (
            <span className="tabular-nums" style={{ color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
              RMS: {cwruResult.timeDomain.rmsG} g · Kurt: {cwruResult.timeDomain.kurtosis} · vRMS: {cwruResult.velocityRmsMmS} mm/s
            </span>
          )}
        </div>
      )}

      {loadError && spectrum.length === 0 && (
        <div style={{
          padding: '16px',
          borderRadius: 'var(--radius-md)',
          background: 'var(--bg-tertiary)',
          color: 'var(--text-secondary)',
          fontSize: '12px',
          border: '1px solid var(--border-subtle)',
        }}>
          {loadError}
        </div>
      )}

      {spectrum.length > 0 && (
        <ResponsiveContainer width="100%" height={240}>
          <AreaChart data={spectrum} margin={{ top: 14, right: 16, bottom: 8, left: 4 }}>
            <defs>
              <linearGradient id="fftGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor={isCwru ? '#0f766e' : '#1d4ed8'} stopOpacity={0.20} />
                <stop offset="95%" stopColor={isCwru ? '#0f766e' : '#1d4ed8'} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
            <XAxis
              dataKey="freq"
              type="number"
              domain={['dataMin', 'dataMax']}
              unit=" Hz"
              tick={{ fill: '#6b7280', fontSize: 11 }}
              axisLine={{ stroke: '#d1d5db' }}
              tickLine={false}
            />
            <YAxis
              unit={yUnit}
              domain={[0, yDomainMax]}
              tick={{ fill: '#6b7280', fontSize: 11 }}
              axisLine={{ stroke: '#d1d5db' }}
              tickLine={false}
            />
            <Tooltip
              contentStyle={{
                background: '#ffffff',
                border: '1px solid #d1d5db',
                borderRadius: '8px',
                fontSize: '12px',
                color: '#111827',
              }}
              formatter={(val) => [`${val}${yUnit}`, isCwru ? 'Envelope Amp' : 'Amplitude']}
              labelFormatter={(label) => `${label} Hz`}
            />

            {markers.map((m) => (
              <ReferenceLine
                key={m.label}
                x={m.freq}
                stroke={m.color}
                strokeDasharray="3 3"
                label={{ value: m.label, fill: m.color, fontSize: 10, position: 'top' }}
              />
            ))}

            <Area
              type="monotone"
              dataKey="amplitude"
              stroke={isCwru ? '#0f766e' : '#1d4ed8'}
              strokeWidth={2}
              fill="url(#fftGrad)"
              name={isCwru ? 'Envelope' : 'Amplitude'}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      )}

      {markers.length > 0 && (
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginTop: '12px', fontSize: '12px', color: 'var(--text-secondary)' }}>
          {markers.map((m) => (
            <span key={m.label}>
              {m.fullLabel}: <strong className="tabular-nums">{m.freq} Hz</strong>
            </span>
          ))}
          {isCwru && cwruResult?.segmentMeta && cwruResult?.classification && (
            <span style={{ marginLeft: 'auto', fontWeight: 600, color: cwruResult.classification.predictedClass === cwruResult.segmentMeta.groundTruthLabel ? '#0f766e' : '#b91c1c' }}>
              {cwruResult.classification.predictedClass === cwruResult.segmentMeta.groundTruthLabel ? 'MATCH' : 'MISMATCH'} vs. Ground Truth
            </span>
          )}
        </div>
      )}
    </div>
  );
}
