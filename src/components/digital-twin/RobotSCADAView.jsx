import { useState } from 'react';
import {
  Activity, AlertTriangle, Bot, Gauge, ShieldCheck, Thermometer, X, Zap
} from 'lucide-react';

function getNum(val, fallback) {
  if (val === null || val === undefined) return fallback;
  if (typeof val === 'number') return Number.isNaN(val) ? fallback : val;
  if (typeof val === 'object' && val.value !== undefined) {
    const num = Number(val.value);
    return Number.isNaN(num) ? fallback : num;
  }
  const num = Number(val);
  return Number.isNaN(num) ? fallback : num;
}

/**
 * ISA-101 2D SCADA HMI for ROB-001 (KUKA KR 210 R2700 extra 6-Axis Articulated Cell)
 */
export function RobotSCADAView({ sensors, machine }) {
  const [activeFaceplate, setActiveFaceplate] = useState(null);
  const [cellMode, setCellMode] = useState('AUTO'); // 'AUTO' | 'TEACH' | 'E-STOP'
  const [overridePct, setOverridePct] = useState(100);

  const rawTcp = getNum(sensors?.tcpVelocity, 1250);
  const tcpVelocity = Math.round(rawTcp * (cellMode === 'TEACH' ? 0.25 : 1) * (overridePct / 100));
  const payload = getNum(sensors?.activePayload, 142);
  const backlash = getNum(sensors?.harmonicBacklash, 0.42);
  const gripperBar = getNum(sensors?.gripperPressure, 6.2);
  const repeatability = getNum(sensors?.repeatability, 0.02);
  const vibration = getNum(sensors?.vibration, 0.95);
  const activePower = getNum(sensors?.activePower, 8.6);
  const efficiency = getNum(sensors?.efficiency, 94.8);
  const j1Temp = getNum(sensors?.servoTemps?.j1, 47.4);
  const j2Temp = getNum(sensors?.servoTemps?.j2, 53.8);
  const j3Temp = getNum(sensors?.servoTemps?.j3, 50.1);
  const maxServoTemp = Math.max(j1Temp, j2Temp, j3Temp);

  const isRunning = cellMode !== 'E-STOP' && machine?.status !== 'stopped';
  const backlashWarn = backlash > 0.78;
  const gripperWarn = gripperBar < 5.6;
  const servoWarn = maxServoTemp > 68;
  const hasFault = backlashWarn || gripperWarn || servoWarn || cellMode === 'E-STOP' || (machine?.health ?? 100) < 60;

  const faceplates = {
    drive: {
      title: 'J1–J3 Primary Harmonic Drive Axes',
      subtitle: 'KUKA Servomotors · Resolver Feedback · Brake Interlock Released',
      rows: [
        { k: 'J1 Waist Temp', v: `${j1Temp.toFixed(1)} °C`, warn: j1Temp > 68 },
        { k: 'J2 Shoulder Temp', v: `${j2Temp.toFixed(1)} °C`, warn: j2Temp > 68 },
        { k: 'J3 Elbow Temp', v: `${j3Temp.toFixed(1)} °C`, warn: j3Temp > 68 },
        { k: 'Bus Utilization', v: `${activePower.toFixed(2)} kW`, warn: false },
      ],
    },
    wrist: {
      title: 'J4–J6 Spherical Wrist & Harmonic Reducer',
      subtitle: 'Zero-Backlash Strain Wave Gearset · Grease Condition Monitored',
      rows: [
        { k: 'Harmonic Backlash', v: `${backlash.toFixed(2)} arcmin`, warn: backlashWarn },
        { k: 'ISO Vibration RMS', v: `${vibration.toFixed(2)} mm/s`, warn: vibration > 2.8 },
        { k: 'Repeatability', v: `±${repeatability.toFixed(3)} mm`, warn: repeatability > 0.045 },
        { k: 'Servo Efficiency', v: `${efficiency.toFixed(1)} %`, warn: efficiency < 86 },
      ],
    },
    eoat: {
      title: 'Schunk PZN+200 Pneumatic Parallel Gripper',
      subtitle: 'Dual-Acting Force Lock · SMC Manifold Pressure Regulation',
      rows: [
        { k: 'Gripper Supply', v: `${gripperBar.toFixed(2)} bar`, warn: gripperWarn },
        { k: 'Active Payload', v: `${payload.toFixed(0)} / 210 kg`, warn: payload > 195 },
        { k: 'TCP Velocity', v: `${isRunning ? tcpVelocity : 0} mm/s`, warn: false },
        { k: 'Clamp State', v: isRunning ? 'LOCKED (100%)' : 'SAFE HOLD', warn: false },
      ],
    },
  };

  return (
    <div className="scada-shell">
      {/* Top ISA-101 Control Header */}
      <div className="scada-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="scada-icon-badge">
            <Bot size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '14px', fontWeight: 700, color: 'var(--scada-ink)' }}>
                ROB-001 · KUKA KR 210 R2700 Cell HMI
              </span>
              <span style={{
                fontSize: '10px', fontWeight: 700, padding: '2px 8px', borderRadius: '4px',
                background: isRunning ? 'rgba(16, 185, 129, 0.16)' : 'rgba(239, 68, 68, 0.2)',
                color: isRunning ? '#34d399' : '#fca5a5',
                border: `1px solid ${isRunning ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.4)'}`,
              }}>
                {isRunning ? `${cellMode} · ${tcpVelocity} mm/s` : 'E-STOP ACTIVE'}
              </span>
            </div>
            <div style={{ fontSize: '11px', color: '#94a3b8', marginTop: '2px' }}>
              KRC4 SafeOperation · 6-Axis Harmonic Drive · Schunk PZN+200 Gripper
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#cbd5e1' }}>
            <span>OVR</span>
            <input
              type="range"
              min="40"
              max="100"
              step="5"
              value={overridePct}
              onChange={(e) => setOverridePct(Number(e.target.value))}
              aria-label="Program override speed"
              style={{ width: '68px', accentColor: '#3b82f6' }}
            />
            <span className="tabular-nums" style={{ fontFamily: 'var(--font-mono)', width: '34px' }}>{overridePct}%</span>
          </div>

          <div style={{
            display: 'flex', background: '#1e293b', padding: '3px',
            borderRadius: '6px', border: '1px solid #334155', gap: '2px',
          }}>
            {['AUTO', 'TEACH', 'E-STOP'].map((m) => (
              <button
                key={m}
                onClick={() => setCellMode(m)}
                style={{
                  padding: '4px 9px', borderRadius: '4px', border: 'none', cursor: 'pointer',
                  fontSize: '11px', fontWeight: 600,
                  background: cellMode === m ? (m === 'E-STOP' ? '#b91c1c' : '#1d4ed8') : 'transparent',
                  color: cellMode === m ? '#ffffff' : '#94a3b8',
                }}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Main Kinematic Schematic */}
      <div style={{ position: 'relative', padding: '14px 16px' }}>
        <svg viewBox="0 0 820 310" style={{ width: '100%', height: 'auto', display: 'block' }}>
          <defs>
            <pattern id="robGrid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="rgba(148, 163, 184, 0.08)" strokeWidth="1" />
            </pattern>
            <linearGradient id="kukaArm" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f97316" />
              <stop offset="100%" stopColor="#c2410c" />
            </linearGradient>
            <linearGradient id="pedestalGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#1e293b" />
            </linearGradient>
          </defs>

          <rect x="0" y="0" width="820" height="310" rx="8" fill="#0b1322" />
          <rect x="0" y="0" width="820" height="310" rx="8" fill="url(#robGrid)" />

          {/* Safety Curtain Zone */}
          <rect x="30" y="22" width="530" height="260" rx="6" fill="none" stroke="rgba(56, 189, 248, 0.25)" strokeDasharray="6 4" strokeWidth="1.5" />
          <text x="42" y="40" fill="#64748b" fontSize="10" fontWeight="600">ISO 10218-2 SAFETY ENVELOPE · LIGHT CURTAIN ACTIVE</text>

          {/* Toolpath envelope arc */}
          <path
            d="M 220 220 Q 340 45 480 148"
            fill="none"
            stroke={isRunning ? 'rgba(16, 185, 129, 0.45)' : 'rgba(148, 163, 184, 0.2)'}
            strokeWidth="2"
            strokeDasharray="5 5"
          />

          {/* Floor datum */}
          <line x1="48" y1="264" x2="540" y2="264" stroke="#334155" strokeWidth="2" />

          {/* Pedestal & J1 Base */}
          <g style={{ cursor: 'pointer' }} onClick={() => setActiveFaceplate('drive')}>
            <rect x="132" y="232" width="116" height="32" rx="4" fill="url(#pedestalGrad)" stroke="#475569" strokeWidth="1.5" />
            <rect x="150" y="196" width="80" height="36" rx="4" fill="#1e293b" stroke={servoWarn ? '#f59e0b' : '#475569'} strokeWidth="1.5" />
            <circle cx="190" cy="196" r="24" fill="url(#kukaArm)" stroke="#fdba74" strokeWidth="1.5" />
            <circle cx="190" cy="196" r="10" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.5" />
            <text x="190" y="252" textAnchor="middle" fill="#cbd5e1" fontSize="10" fontWeight="700">J1 BASE · {j1Temp.toFixed(1)}°C</text>
          </g>

          {/* Lower Arm J2->J3 */}
          <g style={{ cursor: 'pointer' }} onClick={() => setActiveFaceplate('drive')}>
            <path d="M 180 192 L 240 94 L 266 106 L 204 202 Z" fill="url(#kukaArm)" stroke="#fed7aa" strokeWidth="1.2" />
            {/* Counterweight Cylinder */}
            <rect x="148" y="160" width="38" height="16" rx="6" transform="rotate(-32 167 168)" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
            <circle cx="253" cy="100" r="19" fill="#1e293b" stroke={servoWarn ? '#f59e0b' : '#fb923c'} strokeWidth="2.5" />
            <circle cx="253" cy="100" r="8" fill="#0f172a" />
          </g>

          {/* Forearm & Harmonic Wrist J4-J6 */}
          <g style={{ cursor: 'pointer' }} onClick={() => setActiveFaceplate('wrist')}>
            <path d="M 262 92 L 424 118 L 420 138 L 256 112 Z" fill="url(#kukaArm)" stroke="#fed7aa" strokeWidth="1.2" />
            {/* Dress pack umbilical */}
            <path d="M 215 162 Q 305 64 416 116" fill="none" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
            <circle cx="424" cy="128" r="14" fill="#334155" stroke={backlashWarn ? '#f59e0b' : '#38bdf8'} strokeWidth="2" />
            <rect x="436" y="119" width="24" height="18" rx="3" fill="#475569" stroke="#94a3b8" strokeWidth="1.2" />
          </g>

          {/* EOAT Pneumatic Gripper & Payload */}
          <g style={{ cursor: 'pointer' }} onClick={() => setActiveFaceplate('eoat')}>
            <rect x="460" y="114" width="16" height="28" rx="2" fill="#0ea5e9" stroke="#bae6fd" strokeWidth="1.2" />
            <path d="M 476 117 L 502 117 L 502 123 L 476 123 Z" fill="#cbd5e1" />
            <path d="M 476 133 L 502 133 L 502 139 L 476 139 Z" fill="#cbd5e1" />
            {/* Machined billet payload */}
            <rect x="494" y="121" width="32" height="14" rx="2" fill="#64748b" stroke="#e2e8f0" strokeWidth="1.2" />
            <circle cx="510" cy="128" r="3" fill={isRunning ? '#10b981' : '#ef4444'} />
          </g>

          {/* Workstation Fixture */}
          <rect x="458" y="212" width="76" height="52" rx="4" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
          <text x="496" y="242" textAnchor="middle" fill="#94a3b8" fontSize="10" fontWeight="600">FIXTURE B-04</text>

          {/* Callout Tag Boxes inside SVG */}
          <g style={{ cursor: 'pointer' }} onClick={() => setActiveFaceplate('drive')}>
            <rect x="42" y="70" width="124" height="54" rx="5" fill="rgba(15,23,42,0.92)" stroke={servoWarn ? '#f59e0b' : '#334155'} />
            <text x="52" y="88" fill="#94a3b8" fontSize="10" fontWeight="600">SERVO J2 / J3</text>
            <text x="52" y="108" fill="#f8fafc" fontSize="13" fontWeight="700">{j2Temp.toFixed(1)}°C / {j3Temp.toFixed(1)}°C</text>
          </g>

          <g style={{ cursor: 'pointer' }} onClick={() => setActiveFaceplate('wrist')}>
            <rect x="292" y="34" width="142" height="52" rx="5" fill="rgba(15,23,42,0.92)" stroke={backlashWarn ? '#f59e0b' : '#334155'} />
            <text x="302" y="51" fill="#94a3b8" fontSize="10" fontWeight="600">REDUCER BACKLASH</text>
            <text x="302" y="72" fill={backlashWarn ? '#fbbf24' : '#34d399'} fontSize="13" fontWeight="700">{backlash.toFixed(2)} arcmin</text>
          </g>

          {/* Right KRC4 Telemetry Column inside SVG */}
          <rect x="578" y="22" width="218" height="260" rx="6" fill="#0f172a" stroke="#1e293b" strokeWidth="1.5" />
          <text x="594" y="46" fill="#94a3b8" fontSize="10" fontWeight="700">KRC4 CONTROLLER TELEMETRY</text>
          <line x1="594" y1="54" x2="780" y2="54" stroke="#1e293b" />

          {[
            { label: 'TCP Velocity', val: `${isRunning ? tcpVelocity : 0} mm/s`, color: '#38bdf8' },
            { label: 'Active Payload', val: `${payload.toFixed(0)} / 210 kg`, color: '#f8fafc' },
            { label: 'Gripper Pressure', val: `${gripperBar.toFixed(2)} bar`, color: gripperWarn ? '#fbbf24' : '#34d399' },
            { label: 'Repeatability', val: `±${repeatability.toFixed(3)} mm`, color: '#f8fafc' },
            { label: 'ISO Vibration', val: `${vibration.toFixed(2)} mm/s`, color: vibration > 2.8 ? '#f87171' : '#f8fafc' },
            { label: 'Servo Bus Load', val: `${activePower.toFixed(2)} kW`, color: '#a78bfa' },
          ].map((item, idx) => {
            const y = 76 + idx * 34;
            return (
              <g key={item.label}>
                <text x="594" y={y} fill="#94a3b8" fontSize="11">{item.label}</text>
                <text x="780" y={y} textAnchor="end" fill={item.color} fontSize="12" fontWeight="700" fontFamily="monospace">
                  {item.val}
                </text>
                {idx < 5 && <line x1="594" y1={y + 11} x2="780" y2={y + 11} stroke="rgba(51,65,85,0.45)" />}
              </g>
            );
          })}
        </svg>

        {/* Bottom Interactive Cue & Alarm Strip */}
        <div style={{
          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
          marginTop: '10px', padding: '8px 12px', borderRadius: '6px',
          background: hasFault ? 'rgba(185, 28, 28, 0.16)' : 'rgba(15, 23, 42, 0.8)',
          border: `1px solid ${hasFault ? 'rgba(248, 113, 113, 0.35)' : '#1e293b'}`,
          fontSize: '12px', flexWrap: 'wrap', gap: '8px',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: hasFault ? '#fca5a5' : '#94a3b8' }}>
            {hasFault ? <AlertTriangle size={14} color="#f87171" /> : <ShieldCheck size={14} color="#34d399" />}
            <span>
              {hasFault
                ? 'Active alarm condition on harmonic reducer / gripper circuit. Click subsystem to inspect.'
                : 'All 6 kinematic axes synchronized. Click J1–J3 Base, Wrist, or Gripper to inspect faceplate.'}
            </span>
          </div>
          <div style={{ display: 'flex', gap: '6px' }}>
            {[
              { id: 'drive', label: 'J1–J3 Drive' },
              { id: 'wrist', label: 'Wrist Reducer' },
              { id: 'eoat', label: 'Gripper EOAT' },
            ].map((btn) => (
              <button
                key={btn.id}
                onClick={() => setActiveFaceplate(activeFaceplate === btn.id ? null : btn.id)}
                style={{
                  padding: '3px 9px', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: 600,
                  background: activeFaceplate === btn.id ? '#1d4ed8' : '#1e293b',
                  color: activeFaceplate === btn.id ? '#ffffff' : '#cbd5e1',
                  border: '1px solid #334155',
                }}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>

        {/* Subsystem Faceplate Drawer */}
        {activeFaceplate && faceplates[activeFaceplate] && (
          <div style={{
            marginTop: '10px', padding: '14px 16px', borderRadius: '8px',
            background: '#0f172a', border: '1px solid #334155',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
              <div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#ffffff' }}>
                  {faceplates[activeFaceplate].title}
                </div>
                <div style={{ fontSize: '11px', color: '#94a3b8' }}>
                  {faceplates[activeFaceplate].subtitle}
                </div>
              </div>
              <button
                onClick={() => setActiveFaceplate(null)}
                aria-label="Close faceplate"
                style={{
                  background: '#1e293b', border: '1px solid #334155', borderRadius: '4px',
                  padding: '4px', cursor: 'pointer', color: '#cbd5e1', display: 'flex',
                }}
              >
                <X size={14} />
              </button>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px' }}>
              {faceplates[activeFaceplate].rows.map((row) => (
                <div key={row.k} style={{
                  padding: '10px 12px', borderRadius: '6px', background: '#1e293b',
                  border: `1px solid ${row.warn ? 'rgba(245, 158, 11, 0.5)' : '#334155'}`,
                }}>
                  <div style={{ fontSize: '11px', color: '#94a3b8' }}>{row.k}</div>
                  <div className="tabular-nums" style={{
                    fontSize: '15px', fontWeight: 700, fontFamily: 'var(--font-mono)',
                    color: row.warn ? '#fbbf24' : '#f8fafc', marginTop: '3px',
                  }}>
                    {row.v}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
