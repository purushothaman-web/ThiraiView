import React, { useEffect, useRef } from 'react';
import { X, ArrowRightLeft } from 'lucide-react';

export default function CapacityConflictModal({
  isOpen,
  title = 'Selection is full (4/4)',
  subtitle = 'Choose a title to replace, or cancel to keep your current list.',
  currentKeys = [],
  newTitle,
  onReplace,
  onCancel,
}) {
  const cancelRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    cancelRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
      role="presentation"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="capacity-modal-title"
        className="w-full max-w-md rounded-2xl bg-[#151617] border border-white/15 p-6 text-[#fbf7ef] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 mb-3">
          <div>
            <p className="eyebrow mb-1">Limit reached</p>
            <h2 id="capacity-modal-title" className="text-lg font-bold">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close dialog"
            className="w-9 h-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20"
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <p className="text-sm text-[#b5b6ba] mb-4">
          {subtitle} {newTitle ? `Replacing with "${newTitle}".` : ''}
        </p>

        <div className="space-y-2 mb-5">
          {currentKeys.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onReplace(k)}
              className="w-full flex items-center justify-between gap-3 rounded-xl bg-[#0c0d0e] border border-white/15 hover:border-[#ffad61] px-4 py-3 text-sm font-semibold text-left transition-colors"
            >
              <span>Replace {k}</span>
              <ArrowRightLeft size={16} className="text-[#ffad61]" aria-hidden="true" />
            </button>
          ))}
        </div>

        <div className="flex justify-end">
          <button ref={cancelRef} type="button" onClick={onCancel} className="btn-ghost">
            Cancel
          </button>
        </div>
      </div>
    </div>
  );
}
