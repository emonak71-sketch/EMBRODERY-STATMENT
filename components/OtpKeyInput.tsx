import React, { useId } from 'react';
import { LockKeyhole } from 'lucide-react';

interface Props {
  value: string;
  onChange: (value: string) => void;
  label: string;
  failed?: boolean;
}

export default function OtpKeyInput({ value, onChange, label, failed = false }: Props) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const gold = 'gold' + id;
  const active = Math.min(value.length, 7);
  const teeth = Array.from({ length: 8 }, (_, i) => {
    const x = 40 + i * 24;
    const depth = value[i] ? 4 + Number(value[i]) * 1.2 : 3;
    return `L ${x} 33 l 4 ${depth} h 9 l 5 -${depth}`;
  }).join(' ');
  return (
    <div className={'otp-key-entry ' + (failed ? 'otp-key-failed' : '')}>
      <div className="otp-cells">
        <div className="otp-cell-display" aria-hidden="true">
          {Array.from({ length: 8 }, (_, i) => (
            <span key={i} className={i === active ? 'otp-cell current' : 'otp-cell'}>{value[i] || ''}</span>
          ))}
        </div>
        <input aria-label={label} aria-invalid={failed} type="text" inputMode="numeric"
          autoComplete="one-time-code" pattern="[0-9]{8}" maxLength={8} required value={value}
          onChange={event => onChange(event.target.value.replace(/\D/g, '').slice(0, 8))} />
      </div>
      <div className="otp-key-art" aria-hidden="true">
        {value.length === 8 ? <LockKeyhole className="otp-lock-icon" /> : (
          <svg viewBox="0 0 270 60" className="otp-key-svg">
            <defs>
              <linearGradient id={gold} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fff2b0" />
                <stop offset="38%" stopColor="#d5a43a" />
                <stop offset="65%" stopColor="#ffe599" />
                <stop offset="100%" stopColor="#a56b18" />
              </linearGradient>
            </defs>
            <g fill={`url(#${gold})`} stroke="#91601a" strokeWidth="1.5" strokeLinejoin="round">
              <path d={`M 12 33 L 27 23 ${teeth} L 232 23 L 232 43 L 12 43 Q 5 38 12 33 Z`} />
              <path d="M 225 18 h 7 v 30 h -7 z" />
              <path fillRule="evenodd" d="M232 27 C238 10 257 10 260 21 C270 24 269 39 258 42 C254 53 237 52 232 39 Z M242 31 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0" />
            </g>
            <path d="M14 39 H222" stroke="#fff3bd" strokeWidth="2" opacity=".8" />
          </svg>
        )}
      </div>
    </div>
  );
}
