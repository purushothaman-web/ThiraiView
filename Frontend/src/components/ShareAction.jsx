import React, { useState, useRef, useEffect } from 'react';
import { Share2, Copy, Check, X } from 'lucide-react';
import { buildSharePayload, triggerNativeShare, copyToClipboard } from '../utils/share';

export default function ShareAction({
  entity,
  variant = 'icon',
  label = 'Share',
  className = '',
}) {
  const [open, setOpen] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [copiedField, setCopiedField] = useState(null);
  const triggerRef = useRef(null);
  const closeBtnRef = useRef(null);

  const payload = buildSharePayload(entity);
  const accessibleName = entity?.title ? `Share ${entity.title}` : label;

  useEffect(() => {
    if (!open) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleTrigger = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setStatusMessage('');
    setCopiedField(null);

    const nativeResult = await triggerNativeShare(payload);
    if (nativeResult.status === 'shared') {
      setStatusMessage('Shared successfully.');
      return;
    }
    if (nativeResult.status === 'cancelled') {
      return;
    }
    setOpen(true);
  };

  const handleCopy = async (field, value) => {
    const res = await copyToClipboard(value);
    if (res.status === 'copied') {
      setCopiedField(field);
      setStatusMessage(`${field === 'url' ? 'Link' : 'Text'} copied to clipboard.`);
      setTimeout(() => setCopiedField(null), 2200);
    } else {
      setStatusMessage('Clipboard access was denied. Select and copy the text below manually.');
    }
  };

  const closeModal = () => {
    setOpen(false);
    triggerRef.current?.focus();
  };

  const buttonClasses =
    variant === 'amber'
      ? `cta-amber ${className}`
      : variant === 'ghost'
        ? `btn-ghost ${className}`
        : `inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[#fbf7ef] transition-colors ${className}`;

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={handleTrigger}
        aria-label={accessibleName}
        title={accessibleName}
        className={buttonClasses}
      >
        <Share2 size={18} strokeWidth={1.8} aria-hidden="true" />
        {variant !== 'icon' && <span>{label}</span>}
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm"
          role="presentation"
          onClick={closeModal}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="share-dialog-title"
            className="w-full max-w-md rounded-2xl bg-[#151617] border border-white/15 p-6 text-[#fbf7ef] shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 mb-4">
              <div>
                <p className="eyebrow mb-1">Share</p>
                <h2 id="share-dialog-title" className="text-lg font-bold leading-snug">
                  {payload.title}
                </h2>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={closeModal}
                aria-label="Close share dialog"
                className="w-10 h-10 rounded-full flex items-center justify-center bg-white/5 hover:bg-white/15 text-[#b5b6ba] hover:text-[#fbf7ef]"
              >
                <X size={18} strokeWidth={1.8} aria-hidden="true" />
              </button>
            </div>

            {payload.url ? (
              <div className="mb-4">
                <label htmlFor="share-url-input" className="block text-xs font-semibold text-[#b5b6ba] mb-1.5">
                  Canonical link
                </label>
                <div className="flex gap-2">
                  <input
                    id="share-url-input"
                    type="text"
                    readOnly
                    value={payload.url}
                    onFocus={(e) => e.target.select()}
                    className="flex-1 min-w-0 rounded-lg bg-[#0c0d0e] border border-white/15 px-3 py-2 text-sm text-[#fbf7ef]"
                  />
                  <button
                    type="button"
                    onClick={() => handleCopy('url', payload.url)}
                    className="btn-ghost shrink-0 px-3.5"
                  >
                    {copiedField === 'url' ? (
                      <Check size={16} strokeWidth={2} className="text-[#ffad61]" aria-hidden="true" />
                    ) : (
                      <Copy size={16} strokeWidth={1.8} aria-hidden="true" />
                    )}
                    <span>{copiedField === 'url' ? 'Copied' : 'Copy link'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-xs text-[#b5b6ba] mb-4 bg-[#0c0d0e] border border-white/10 rounded-lg p-3">
                Private or local preview detected—sharing text summary only (no localhost or file paths included).
              </p>
            )}

            <div className="mb-4">
              <label htmlFor="share-text-input" className="block text-xs font-semibold text-[#b5b6ba] mb-1.5">
                Share message
              </label>
              <textarea
                id="share-text-input"
                readOnly
                rows={2}
                value={payload.text}
                onFocus={(e) => e.target.select()}
                className="w-full rounded-lg bg-[#0c0d0e] border border-white/15 px-3 py-2 text-sm text-[#fbf7ef] resize-none"
              />
              <div className="mt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() => handleCopy('text', payload.text)}
                  className="btn-ghost px-3.5 text-xs min-h-[38px]"
                >
                  {copiedField === 'text' ? (
                    <Check size={15} strokeWidth={2} className="text-[#ffad61]" aria-hidden="true" />
                  ) : (
                    <Copy size={15} strokeWidth={1.8} aria-hidden="true" />
                  )}
                  <span>{copiedField === 'text' ? 'Copied text' : 'Copy text'}</span>
                </button>
              </div>
            </div>

            <div aria-live="polite" className="min-h-[20px] text-xs text-[#ffad61] font-medium">
              {statusMessage}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
