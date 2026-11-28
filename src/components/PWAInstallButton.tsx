import React, { useState } from 'react';
import { Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => {
          void install();
        }}
        className={`flex items-center justify-center gap-2 rounded-xl bg-[#3B82F6] text-white font-semibold whitespace-nowrap shrink-0 hover:bg-[#2563EB] active:scale-[0.98] transition ${
          compact ? 'min-h-[44px] px-3 text-xs' : 'h-12 px-4 text-sm w-full'
        }`}
      >
        <Download className="w-4 h-4 shrink-0" />
        Install App
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className={`flex items-center justify-center gap-2 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] font-medium whitespace-nowrap shrink-0 hover:bg-[#F5F6FA] active:scale-[0.98] transition ${
          compact ? 'min-h-[44px] px-3 text-xs' : 'h-12 px-4 text-sm w-full'
        }`}
      >
        <Smartphone className="w-4 h-4 text-[#3B82F6] shrink-0" />
        {isIOS ? 'Install on iOS' : 'Add to Phone'}
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full sm:max-w-sm rounded-t-3xl sm:rounded-2xl bg-white border border-[#E5E7EB] p-5 pb-safe">
            <div className="w-10 h-1.5 bg-[#E5E7EB] rounded-full mx-auto mb-4 sm:hidden" />
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-base font-bold text-[#111827]">
                {isIOS ? 'Install on iPhone or iPad' : 'Install on iOS or Android'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B7280] hover:bg-[#F5F6FA]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3 text-sm text-[#6B7280]">
              <p className="flex items-start gap-2.5">
                <Share className="w-4 h-4 text-[#3B82F6] mt-0.5 shrink-0" />
                <span>
                  <strong className="text-[#111827]">iOS Safari:</strong> Tap the{' '}
                  <strong className="text-[#111827]">Share</strong> icon in Safari&apos;s bottom bar, then select{' '}
                  <strong className="text-[#111827]">Add to Home Screen</strong>.
                </span>
              </p>
              <p className="flex items-start gap-2.5">
                <Download className="w-4 h-4 text-[#3B82F6] mt-0.5 shrink-0" />
                <span>
                  <strong className="text-[#111827]">Android Chrome:</strong> Open the browser menu (⋮) and tap{' '}
                  <strong className="text-[#111827]">Install app</strong> or{' '}
                  <strong className="text-[#111827]">Add to Home screen</strong>.
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-5 w-full h-12 rounded-xl bg-[#111827] text-white text-sm font-semibold hover:bg-[#1F2937] transition"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
