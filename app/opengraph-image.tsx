import { ImageResponse } from 'next/og';

export const alt =
  'FLOP Doctor (flopdoctor.xyz) - FLOP Testnet Oracle, Incidents, Validator Audit, Agent Rescue & Miner Diagnostics';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

const CARDS = [
  {
    dot: '#ef4444',
    label: '#4384 BURN DETECTOR',
    title: 'Failed Settle Scan',
    sub: 'Flags reverted settle() loops & FLOP gas burn',
  },
  {
    dot: '#f59e0b',
    label: 'AGENT RESCUE',
    title: 'Fee & Spend-Gate',
    sub: 'Live paymentInfo() P/L & 0.425 FLOP gate',
  },
  {
    dot: '#10b981',
    label: 'FLEET TELEMETRY',
    title: 'GPU Probe & Top-10',
    sub: 'Live TFLOP/s distribution & head-to-head compare',
  },
  {
    dot: '#e4e4e7',
    label: 'HOST & AGENTS',
    title: 'Zero-Dep CLI & MCP',
    sub: 'Plain Node.js 18+ · Claude, Cursor & OpenClaw',
  },
];

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '1200px',
          height: '630px',
          backgroundColor: '#09090b',
          backgroundImage:
            'radial-gradient(ellipse 80% 340px at 50% -80px, rgba(148,163,184,0.14), transparent 70%)',
          color: '#ececf0',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '48px 56px',
          fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif',
        }}
      >
        {/* Top Chrome Strip */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            width: '100%',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <div
              style={{
                width: '48px',
                height: '48px',
                borderRadius: '12px',
                backgroundColor: '#14141a',
                border: '1px solid #32323e',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none">
                <path
                  d="M12 2.25L20.5 7.15V16.85L12 21.75L3.5 16.85V7.15L12 2.25Z"
                  stroke="#ffffff"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                />
                <path
                  d="M6.75 12.25H9.5L11.1 9.25L13.1 15L14.65 12.25H17.25"
                  stroke="#34d399"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <span
                style={{
                  fontSize: '28px',
                  fontWeight: 700,
                  color: '#ffffff',
                  letterSpacing: '-0.03em',
                }}
              >
                FLOP Doctor
              </span>
              <span
                style={{
                  fontSize: '16px',
                  color: '#a0a0ad',
                  padding: '4px 12px',
                  borderRadius: '999px',
                  border: '1px solid #2a2a35',
                  backgroundColor: '#14141a',
                }}
              >
                v4.2
              </span>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '8px 16px',
              borderRadius: '999px',
              border: '1px solid rgba(16, 185, 129, 0.35)',
              backgroundColor: 'rgba(16, 185, 129, 0.1)',
              color: '#34d399',
              fontSize: '15px',
              fontWeight: 600,
              letterSpacing: '0.04em',
            }}
          >
            <div
              style={{
                width: '9px',
                height: '9px',
                borderRadius: '50%',
                backgroundColor: '#10b981',
              }}
            />
            <span>READ-ONLY · ZERO WALLET CONNECT</span>
          </div>
        </div>

        {/* Center Hero */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginTop: '10px' }}>
          <div
            style={{
              fontSize: '58px',
              fontWeight: 700,
              color: '#ffffff',
              letterSpacing: '-0.035em',
              lineHeight: 1.08,
            }}
          >
            FLOP Testnet Diagnostics Console
          </div>
          <div
            style={{
              fontSize: '24px',
              color: '#a0a0ad',
              lineHeight: 1.4,
              maxWidth: '960px',
            }}
          >
            Inspect calibration leases, gpu-probe-v1 caps, MinerBlockReward rank, #4384 failed-settle
            burn, and agent channel rescue profitability directly from live RPC.
          </div>
        </div>

        {/* 4 Telemetry Module Cards */}
        <div
          style={{
            display: 'flex',
            gap: '16px',
            width: '100%',
            marginTop: '12px',
          }}
        >
          {CARDS.map((c) => (
            <div
              key={c.label}
              style={{
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                gap: '8px',
                padding: '18px 20px',
                borderRadius: '12px',
                backgroundColor: '#0f0f13',
                border: '1px solid #242430',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <div
                  style={{
                    width: '8px',
                    height: '8px',
                    borderRadius: '50%',
                    backgroundColor: c.dot,
                  }}
                />
                <span
                  style={{
                    fontSize: '12px',
                    fontWeight: 700,
                    color: '#a0a0ad',
                    letterSpacing: '0.06em',
                  }}
                >
                  {c.label}
                </span>
              </div>
              <div
                style={{
                  fontSize: '20px',
                  fontWeight: 600,
                  color: '#ffffff',
                  letterSpacing: '-0.02em',
                }}
              >
                {c.title}
              </div>
              <div style={{ fontSize: '14px', color: '#8a8a98', lineHeight: 1.35 }}>{c.sub}</div>
            </div>
          ))}
        </div>

        {/* Footer Bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTop: '1px solid #1e1e28',
            paddingTop: '18px',
            fontSize: '16px',
            color: '#787886',
          }}
        >
          <span style={{ color: '#d4d4d8', fontWeight: 500 }}>
            flopdoctor.xyz
          </span>
          <span>github.com/necoweb3/flop-miner-doctor · MIT Open Source</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
