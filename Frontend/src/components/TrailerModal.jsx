import React, { useEffect, useRef } from 'react';
import { X, ExternalLink } from 'lucide-react';

export default function TrailerModal({ isOpen, onClose, videoKey, title }) {
  const closeBtnRef = useRef(null);
  const previousFocusRef = useRef(null);

  const isValidKey = typeof videoKey === 'string' && /^[a-zA-Z0-9_-]{6,20}$/.test(videoKey);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement;
    closeBtnRef.current?.focus();

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!isOpen || !isValidKey) return null;

  const embedUrl = `https://www.youtube-nocookie.com/embed/${videoKey}?autoplay=1&rel=0`;
  const externalUrl = `https://www.youtube.com/watch?v=${videoKey}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
      role="presentation"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trailer-modal-title"
        className="w-full max-w-4xl rounded-2xl bg-[#151617] border border-white/15 overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-4 px-5 py-3.5 border-b border-white/10">
          <div>
            <p className="eyebrow">External trailer playback</p>
            <h2 id="trailer-modal-title" className="text-base font-bold text-[#fbf7ef] truncate">
              {title || 'Official Trailer'}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <a
              href={externalUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-ghost text-xs min-h-[38px] px-3"
            >
              <ExternalLink size={14} strokeWidth={1.8} aria-hidden="true" />
              <span>Watch on YouTube</span>
            </a>
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label="Close trailer"
              className="w-10 h-10 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20 text-[#fbf7ef]"
            >
              <X size={18} strokeWidth={1.8} aria-hidden="true" />
            </button>
          </div>
        </div>

        <div className="relative w-full aspect-video bg-black">
          <iframe
            title={`${title || 'Film'} trailer`}
            src={embedUrl}
            className="w-full h-full border-0"
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </div>
      </div>
    </div>
  );
}
