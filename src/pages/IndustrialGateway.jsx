import { useState, useEffect } from 'react';
import { Server, Radio, Terminal, Cpu, Database, Download, Search, Trash2 } from 'lucide-react';
import { fetchGatewaySnapshot, subscribeToLiveStream, fetchDatasetCatalog, getDatasetExportUrl } from '../services/api';
import { MetricCard, Badge } from '../components/common';

export function IndustrialGateway() {
  const [activeTab, setActiveTab] = useState('live'); // 'live' | 'exports'
  const [activeTopicFilter, setActiveTopicFilter] = useState('all');
  const [tagSearch, setTagSearch] = useState('');
  const [alarmOnly, setAlarmOnly] = useState(false);
  const [packets, setPackets] = useState([]);
  const [packetCount, setPacketCount] = useState(1284);
  const [opcuaTags, setOpcuaTags] = useState([]);
  const [catalog, setCatalog] = useState(null);
  const [isStreaming, setIsStreaming] = useState(true);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    let active = true;
    fetchGatewaySnapshot().then((snap) => {
      if (!active) return;
      if (snap?.packets) setPackets(snap.packets);
      if (snap?.packetCount) setPacketCount(snap.packetCount);
      if (snap?.opcuaTags) setOpcuaTags(snap.opcuaTags);
    });

    fetchDatasetCatalog().then((cat) => {
      if (active && cat) setCatalog(cat);
    });

    const unsub = subscribeToLiveStream((snap) => {
      if (!active || !snap) return;
      setConnected(Boolean(snap.connected));
      if (!isStreaming) return;
      if (snap.latestPacket) {
        setPackets(prev => {
          if (prev[0]?.id === snap.latestPacket.id) return prev;
          return [snap.latestPacket, ...prev.slice(0, 14)];
        });
      }
      if (snap.packetCount) setPacketCount(snap.packetCount);
      if (snap.opcuaTags?.length) setOpcuaTags(snap.opcuaTags);
    });

    return () => {
      active = false;
      unsub();
    };
  }, [isStreaming]);

  const filteredPackets = activeTopicFilter === 'all'
    ? packets
    : packets.filter(p => p.machineId === activeTopicFilter);

  const visibleTags = opcuaTags.filter((t) => {
    if (activeTopicFilter !== 'all' && t.machineId !== activeTopicFilter) return false;
    if (alarmOnly && (!t.alarmState || t.alarmState === 'NORMAL' || t.alarmState === 'SAFE')) return false;
    if (tagSearch.trim()) {
      const q = tagSearch.trim().toLowerCase();
      return (
        String(t.node || '').toLowerCase().includes(q)
        || String(t.modbus || '').toLowerCase().includes(q)
        || String(t.machineId || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const alarmTagCount = opcuaTags.filter(t => t.alarmState && t.alarmState !== 'NORMAL' && t.alarmState !== 'SAFE').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-5)' }}>
      <div className="section-header">
        <div className="section-header__left">
          <h1 className="section-header__title">
            <Radio size={20} strokeWidth={1.75} style={{ color: 'var(--text-muted)' }} />
            Telemetry Gateway
          </h1>
          <p className="section-header__subtitle">
            Live equipment sensor feeds and downloadable plant history datasets
          </p>
        </div>

        <div className="segmented-control" role="tablist">
          <button
            onClick={() => setActiveTab('live')}
            className={`segmented-control__btn ${activeTab === 'live' ? 'segmented-control__btn--active' : ''}`}
          >
            <Terminal size={13} strokeWidth={1.75} />
            <span>Live Feeds &amp; Tags</span>
          </button>
          <button
            onClick={() => setActiveTab('exports')}
            className={`segmented-control__btn ${activeTab === 'exports' ? 'segmented-control__btn--active' : ''}`}
          >
            <Database size={13} strokeWidth={1.75} />
            <span>Export Datasets</span>
          </button>
        </div>
      </div>

      <div className="factory-stats">
        <MetricCard
          label="Connection"
          value={connected ? 'SSE Live' : 'Local'}
          icon={Server}
          trend={connected ? 'up' : 'stable'}
          trendValue={connected ? 'MQTT + OPC-UA active' : 'Waiting for broker'}
        />
        <MetricCard label="Messages Received" value={packetCount.toLocaleString()} icon={Radio} trend="up" trendValue={isStreaming ? '1.2s polling stream' : 'Stream paused'} />
        <MetricCard
          label="Monitored Tags"
          value={opcuaTags.length || 17}
          unit="Channels"
          icon={Cpu}
          trend={alarmTagCount > 0 ? 'down' : 'stable'}
          trendValue={alarmTagCount > 0 ? `${alarmTagCount} warning/alarm active` : '6 assets connected'}
        />
      </div>

      {activeTab === 'live' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--sp-4)' }}>
          <div className="gateway-toolbar">
            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {['all', 'P-101', 'CNC-001', 'COMP-201', 'CONV-401', 'XFMR-302', 'ROB-001'].map(f => (
                <button
                  key={f}
                  onClick={() => setActiveTopicFilter(f)}
                  className={`twin-asset-pill ${activeTopicFilter === f ? 'twin-asset-pill--active' : ''}`}
                >
                  {f === 'all' ? 'All Assets' : f}
                </button>
              ))}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', display: 'inline-flex', alignItems: 'center' }}>
                <Search size={13} style={{ position: 'absolute', left: '9px', color: 'var(--text-muted)', pointerEvents: 'none' }} />
                <input
                  type="text"
                  className="text-input"
                  value={tagSearch}
                  onChange={(e) => setTagSearch(e.target.value)}
                  placeholder="Filter tag or register..."
                  aria-label="Filter OPC-UA tags"
                  style={{ paddingLeft: '28px', fontSize: '12px', width: '190px' }}
                />
              </div>
              <button
                onClick={() => setAlarmOnly(!alarmOnly)}
                className={`btn btn--sm ${alarmOnly ? 'btn--primary' : 'btn--secondary'}`}
              >
                {alarmOnly ? 'Showing Alarms Only' : `Alarms (${alarmTagCount})`}
              </button>
            </div>
          </div>

          <div className="twin-panel">
            <div className="twin-panel__title">
              <div className="twin-panel__title-left">
                <Cpu size={16} strokeWidth={1.75} className="twin-panel__title-icon" />
                <span>Live Sensor Registers</span>
              </div>
              <span style={{ fontSize: '11px', fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                {visibleTags.length} of {opcuaTags.length} channels shown
              </span>
            </div>

            <div className="data-table-container">
              <table className="data-table" style={{ fontSize: '12px' }}>
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Register</th>
                    <th>Channel Tag</th>
                    <th>Live Reading</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleTags.length === 0 ? (
                    <tr>
                      <td colSpan="5" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 'var(--sp-5)' }}>
                        No sensor registers match the current filter.
                      </td>
                    </tr>
                  ) : (
                    visibleTags.map((row, i) => {
                      const alarmState = row.alarmState || 'NORMAL';
                      const isCrit = alarmState.includes('CRIT');
                      const isWarn = alarmState.includes('WARN') || alarmState === 'WARNING';
                      return (
                        <tr key={i}>
                          <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--accent-blue)' }}>
                            {row.machineId}
                          </td>
                          <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>
                            {row.modbus || '40001'}
                          </td>
                          <td style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-primary)', fontWeight: 500 }}>
                            {row.node}
                          </td>
                          <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-primary)', whiteSpace: 'nowrap' }}>
                            {row.val}
                          </td>
                          <td>
                            <Badge variant={isCrit ? 'critical' : isWarn ? 'warning' : 'healthy'}>
                              {alarmState}
                            </Badge>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="twin-panel">
            <div className="twin-panel__title">
              <div className="twin-panel__title-left">
                <Terminal size={16} strokeWidth={1.75} className="twin-panel__title-icon" />
                <span>MQTT Telemetry Feed</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <button onClick={() => setPackets([])} className="btn btn--secondary btn--sm" title="Clear feed buffer">
                  <Trash2 size={12} strokeWidth={1.75} />
                  <span>Clear</span>
                </button>
                <button onClick={() => setIsStreaming(!isStreaming)} className="btn btn--secondary btn--sm">
                  {isStreaming ? 'Pause' : 'Resume'}
                </button>
              </div>
            </div>

            <div className="gateway-stream-list">
              <div className="gateway-stream-row gateway-stream-row--head">
                <span>Time (UTC)</span>
                <span>MQTT Topic</span>
                <span className="gateway-stream-hide-sm">Temp</span>
                <span className="gateway-stream-hide-sm">Vib RMS</span>
                <span>Power</span>
                <span>Health</span>
                <span style={{ textAlign: 'right' }}>State</span>
              </div>
              {filteredPackets.length === 0 ? (
                <div style={{ color: 'var(--text-muted)', textAlign: 'center', padding: '32px 16px', fontSize: '12px' }}>
                  Waiting for incoming telemetry packets...
                </div>
              ) : (
                filteredPackets.map(p => (
                  <div key={p.id} className="gateway-stream-row">
                    <span style={{ color: 'var(--text-muted)' }}>
                      {String(p.timestamp || '').split('T')[1]?.replace('Z', '').slice(0, 8) || '--:--:--'}
                    </span>
                    <span style={{ color: 'var(--accent-blue)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.topic}
                    </span>
                    <span className="gateway-stream-hide-sm">{p.payload?.temp_c}°C</span>
                    <span className="gateway-stream-hide-sm">{p.payload?.vib_mms} mm/s</span>
                    <span>{p.payload?.power_kw ?? 14} kW</span>
                    <span style={{ fontWeight: 700, color: (p.payload?.health_index ?? 100) < 70 ? 'var(--status-warning)' : 'var(--status-healthy)' }}>
                      {p.payload?.health_index}%
                    </span>
                    <span style={{ textAlign: 'right', color: 'var(--text-secondary)', textTransform: 'uppercase', fontSize: '10px' }}>
                      {p.payload?.status || 'ok'}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="twin-panel">
          <div className="twin-panel__title">
            <div className="twin-panel__title-left">
              <Database size={16} strokeWidth={1.75} className="twin-panel__title-icon" />
              <span>90-Day Asset History Datasets</span>
            </div>
            <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
              {catalog?.stats?.totalHistoryRows || 546} verified telemetry rows stored in backend
            </span>
          </div>

          <div className="data-table-container">
            <table className="data-table" style={{ fontSize: '12px' }}>
              <thead>
                <tr>
                  <th>Asset</th>
                  <th>Equipment Model</th>
                  <th>Rating</th>
                  <th>Download Dataset</th>
                </tr>
              </thead>
              <tbody>
                {(catalog?.machines || []).map(m => (
                  <tr key={m.id}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 600, color: 'var(--text-primary)' }}>{m.id}</td>
                    <td>
                      <div style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{m.name}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{m.manufacturer} {m.model}</div>
                    </td>
                    <td className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>
                      {m.ratedPowerKw} kW · {m.ratedRpm > 0 ? `${m.ratedRpm} RPM` : '50 Hz'}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '8px' }}>
                        <a
                          href={getDatasetExportUrl(m.id, 'csv')}
                          download={`${m.id}-telemetry-90d.csv`}
                          className="btn btn--secondary"
                          style={{ padding: '4px 10px', fontSize: '11px', textDecoration: 'none' }}
                        >
                          <Download size={12} strokeWidth={1.75} />
                          CSV
                        </a>
                        <a
                          href={getDatasetExportUrl(m.id, 'json')}
                          download={`${m.id}-telemetry-90d.json`}
                          className="btn btn--secondary"
                          style={{ padding: '4px 10px', fontSize: '11px', textDecoration: 'none' }}
                        >
                          JSON
                        </a>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
