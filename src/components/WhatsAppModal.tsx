import React, { useState } from 'react';
import { MessageCircle, Phone, X } from 'lucide-react';
import { normalizePhone } from '../lib/mappers';

interface WhatsAppModalProps {
  isOpen: boolean;
  onClose: () => void;
  receiverName: string;
  receiverPhone: string;
  orderNumber: string;
  awbNumber?: string;
}

export const WhatsAppModal: React.FC<WhatsAppModalProps> = ({
  isOpen,
  onClose,
  receiverName,
  receiverPhone,
  orderNumber,
  awbNumber,
}) => {
  const defaultMessage = `Hello ${receiverName}, regarding your SwiftShip order ${orderNumber}${
    awbNumber ? ` (AWB: ${awbNumber})` : ''
  }. Please confirm delivery availability.`;

  const [message, setMessage] = useState(defaultMessage);

  if (!isOpen) return null;

  const normalized = normalizePhone(receiverPhone);
  const whatsappUrl = `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
  const cleanPhone = (receiverPhone || '').replace(/[^\d+]/g, '');
  const telUrl = `tel:${normalized.startsWith('91') && normalized.length === 12 ? `+${normalized}` : cleanPhone || normalized}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsapp-modal-title"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-2xl bg-white border border-[#E5E7EB] p-5 pb-safe">
        <div className="w-10 h-1.5 bg-[#E5E7EB] rounded-full mx-auto mb-4 sm:hidden" />
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 id="whatsapp-modal-title" className="text-base font-bold text-[#111827]">
              Contact Receiver
            </h2>
            <p className="text-xs text-[#6B7280] mt-0.5">
              {receiverName} · <span className="font-mono tabular-nums">{receiverPhone || 'No phone'}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contact sheet"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#6B7280] hover:bg-[#F5F6FA]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <label htmlFor="wa-message" className="block text-xs font-medium text-[#6B7280] mb-1.5">
          WhatsApp message
        </label>
        <textarea
          id="wa-message"
          rows={3}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          className="w-full rounded-xl border border-[#E5E7EB] bg-[#F5F6FA] px-3 py-2.5 text-sm text-[#111827] focus:outline-none focus:ring-2 focus:ring-[#3B82F6]/30 focus:border-[#3B82F6]"
        />

        <div className="grid grid-cols-2 gap-3 mt-4">
          <a
            href={telUrl}
            onClick={onClose}
            className="h-12 rounded-xl border border-[#E5E7EB] bg-white text-[#111827] font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#F5F6FA] active:scale-[0.98] transition"
          >
            <Phone className="w-4 h-4 text-[#3B82F6]" />
            Call
          </a>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onClose}
            className="h-12 rounded-xl bg-[#16A34A] text-white font-semibold text-sm flex items-center justify-center gap-2 hover:bg-[#15803D] active:scale-[0.98] transition"
          >
            <MessageCircle className="w-4 h-4" />
            WhatsApp
          </a>
        </div>
      </div>
    </div>
  );
};
