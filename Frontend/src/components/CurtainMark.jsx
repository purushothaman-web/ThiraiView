import React from 'react';
import { Link } from 'react-router-dom';

export function CurtainMark({ size = 41, className = '' }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="#ffad61"
      aria-hidden="true"
      className={`shrink-0 ${className}`}
    >
      <path
        d="M3 6h26L17 37l-7 6 7-27H3zm58 0H35l12 31 7 6-7-27h14zM20 41l12-31 12 31-12 17z"
        fillRule="evenodd"
      />
      <path d="M27 31v13l11-6.5z" fill="#100f10" />
    </svg>
  );
}

export function BrandLockup({ className = '' }) {
  return (
    <Link
      to="/"
      aria-label="ThiraiView Home"
      className={`inline-flex items-center gap-2.5 text-[#fbf7ef] hover:opacity-95 focus-visible:outline-2 focus-visible:outline-[#ffad61] rounded-md px-1 py-0.5 ${className}`}
    >
      <CurtainMark className="w-8 h-8 md:w-[41px] md:h-[41px]" />
      <span
        className="font-bold text-[19px] md:text-[24px] leading-none"
        style={{ fontFamily: 'var(--font-body)', letterSpacing: '-0.04em' }}
      >
        ThiraiView
      </span>
    </Link>
  );
}
