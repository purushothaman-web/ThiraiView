import React from 'react';
import { motion } from 'framer-motion';
import { useSession } from '../context/SessionContext';
import { EASE_CINEMA } from '../motion/variants';

const AXES = [
  { key: 'action', label: 'Action' },
  { key: 'emotion', label: 'Emotion' },
  { key: 'tension', label: 'Tension' },
  { key: 'thought', label: 'Thought' },
  { key: 'lighthearted', label: 'Lightheartedness' },
];

export default function RadarChart({ vector, percentages }) {
  const { effectiveMotion } = useSession();

  if (!vector) return null;

  const size = 280;
  const center = size / 2;
  const radius = 92;
  const angleStep = (Math.PI * 2) / AXES.length;

  const pointAt = (idx, ratio) => {
    const angle = -Math.PI / 2 + idx * angleStep;
    return [
      center + Math.cos(angle) * radius * ratio,
      center + Math.sin(angle) * radius * ratio,
    ];
  };

  const polygonPoints = AXES.map((axis, i) => {
    const val = Math.min(Math.max(Number(vector[axis.key] ?? 0), 0), 1);
    const [x, y] = pointAt(i, val);
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');

  const rings = [0.25, 0.5, 0.75, 1];

  return (
    <div className="grid grid-cols-1 md:grid-cols-[280px_1fr] gap-6 items-center">
      <div className="flex justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          role="img"
          aria-label="Film DNA five-axis chart"
          className="overflow-visible"
        >
          {rings.map((r) => {
            const ringPts = AXES.map((_, i) => pointAt(i, r).map(n => n.toFixed(1)).join(',')).join(' ');
            return (
              <polygon
                key={r}
                points={ringPts}
                fill="none"
                stroke="rgba(255,255,255,0.12)"
                strokeWidth="1"
              />
            );
          })}

          {AXES.map((axis, i) => {
            const [x2, y2] = pointAt(i, 1);
            const [lx, ly] = pointAt(i, 1.2);
            return (
              <g key={axis.key}>
                <line
                  x1={center}
                  y1={center}
                  x2={x2}
                  y2={y2}
                  stroke="rgba(255,255,255,0.14)"
                  strokeWidth="1"
                />
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#b5b6ba"
                  fontSize="11"
                  fontWeight="600"
                >
                  {axis.label === 'Lightheartedness' ? 'Light' : axis.label}
                </text>
              </g>
            );
          })}

          <motion.polygon
            points={polygonPoints}
            fill="rgba(255, 173, 97, 0.24)"
            stroke="#ffad61"
            strokeWidth="2"
            initial={effectiveMotion ? { opacity: 0, scale: 0.7 } : false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: effectiveMotion ? 0.6 : 0, ease: EASE_CINEMA }}
            style={{ transformOrigin: `${center}px ${center}px` }}
          />
        </svg>
      </div>

      {/* Adjacent accessible numerical table */}
      <div className="space-y-2.5">
        <table className="w-full text-sm border-collapse">
          <caption className="sr-only">Film DNA scores out of 100</caption>
          <tbody>
            {AXES.map((axis) => {
              const pct = percentages?.[axis.key] ?? Math.round((vector[axis.key] ?? 0) * 100);
              return (
                <tr key={axis.key} className="border-b border-white/10 last:border-b-0">
                  <th scope="row" className="py-2 text-left font-semibold text-[#fbf7ef] w-36">
                    {axis.label}
                  </th>
                  <td className="py-2 px-2 w-full">
                    <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#ffad61]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </td>
                  <td className="py-2 text-right font-bold text-[#ffad61] tabular-nums w-12">
                    {pct}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
