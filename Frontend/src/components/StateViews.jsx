import React from 'react';
import { motion } from 'framer-motion';
import { RefreshCw, Film, AlertCircle } from 'lucide-react';
import { useSession } from '../context/SessionContext';
import { routeLetterboxVariants, reducedRouteVariants } from '../motion/variants';

export function RouteShell({ children, className = '' }) {
  const { effectiveMotion } = useSession();
  const variants = effectiveMotion ? routeLetterboxVariants : reducedRouteVariants;

  return (
    <motion.div
      variants={variants}
      initial="initial"
      animate="animate"
      exit="exit"
      className={`min-h-[calc(100vh-80px)] ${className}`}
    >
      {children}
    </motion.div>
  );
}

export function CardGridSkeleton({ count = 8, aspect = 'portrait' }) {
  const aspectClass = aspect === 'landscape' ? 'aspect-[1.52/1]' : 'aspect-[0.83/1]';
  return (
    <div
      className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4"
      aria-busy="true"
      aria-label="Loading titles"
    >
      {Array.from({ length: count }).map((_, i) => (
        <div
          key={i}
          className="rounded-[10px] bg-[#151617] border border-white/10 overflow-hidden animate-pulse"
        >
          <div className={`w-full ${aspectClass} bg-white/5`} />
          <div className="p-3.5 space-y-2">
            <div className="h-4 bg-white/10 rounded w-3/4" />
            <div className="h-3 bg-white/5 rounded w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SectionError({
  title = 'Unable to load this section',
  message = 'A temporary issue prevented loading these titles.',
  onRetry,
}) {
  return (
    <div
      role="alert"
      className="rounded-xl bg-[#151617] border border-white/15 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
    >
      <div className="flex items-start gap-3">
        <AlertCircle size={20} strokeWidth={1.8} className="text-[#ffad61] shrink-0 mt-0.5" aria-hidden="true" />
        <div>
          <h3 className="text-sm font-bold text-[#fbf7ef]">{title}</h3>
          <p className="text-xs text-[#b5b6ba] mt-0.5">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button type="button" onClick={onRetry} className="btn-ghost shrink-0">
          <RefreshCw size={15} strokeWidth={1.8} aria-hidden="true" />
          <span>Retry</span>
        </button>
      )}
    </div>
  );
}

export function EmptyState({
  title = 'No matching titles',
  message = 'Try broadening your filters or clearing active constraints.',
  actionLabel = 'Reset filters',
  onAction,
}) {
  return (
    <div className="rounded-xl bg-[#151617] border border-white/10 p-8 text-center flex flex-col items-center">
      <div className="w-12 h-12 rounded-full bg-white/5 flex items-center justify-center mb-3">
        <Film size={22} strokeWidth={1.6} className="text-[#ffad61]" aria-hidden="true" />
      </div>
      <h3 className="text-base font-bold text-[#fbf7ef]">{title}</h3>
      <p className="text-sm text-[#b5b6ba] mt-1 max-w-md">{message}</p>
      {onAction && (
        <button type="button" onClick={onAction} className="btn-ghost mt-4">
          {actionLabel}
        </button>
      )}
    </div>
  );
}
