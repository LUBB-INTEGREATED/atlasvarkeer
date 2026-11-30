'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { Phone, MessageCircle } from 'lucide-react';
import { useCms, formatPhoneHref, formatWhatsAppHref } from '@/cms/CmsContext';

/**
 * Floating WhatsApp (all viewports) + "Bel direct" (mobile) action buttons (bottom-right).
 */
export function FloatingCallButton() {
  const pathname = usePathname();
  const { settings, locale } = useCms();

  if (pathname?.startsWith('/admin') || !settings.phoneDisplay) {
    return null;
  }

  const waMessage =
    locale === 'en'
      ? 'Hello Atlas Holland B.V., I have a question about traffic management.'
      : 'Hallo Atlas Holland B.V., ik heb een vraag over verkeersregelaars of verkeersmaatregelen.';

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2.5">
      <a
        href={formatWhatsAppHref(settings.phoneDisplay, waMessage)}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={`WhatsApp ${settings.phoneDisplay}`}
        className="inline-flex items-center gap-2 bg-[#25D366] hover:bg-[#1ebe5d] text-white font-bold text-sm px-4 py-3 rounded-full shadow-lg border border-white/20 transition-transform active:scale-95"
      >
        <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={2.2} />
        <span>WhatsApp</span>
      </a>

      <a
        href={formatPhoneHref(settings.phoneDisplay)}
        aria-label={`${locale === 'en' ? 'Call now 24/7' : 'Bel direct 24/7'}: ${settings.phoneDisplay}`}
        className="md:hidden inline-flex items-center gap-2 bg-atlas-orange hover:bg-atlas-orange-dark text-white font-bold text-sm px-4 py-3 rounded-full shadow-lg border border-white/20 transition-transform active:scale-95"
      >
        <Phone className="w-4 h-4 shrink-0" strokeWidth={2} />
        <span>{settings.mobileCallLabel || (locale === 'en' ? 'Call now' : 'Bel direct')}</span>
      </a>
    </div>
  );
}
