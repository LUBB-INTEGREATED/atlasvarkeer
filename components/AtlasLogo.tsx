'use client';

import React from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useCms } from '@/cms/CmsContext';
import { getLocalizedPath } from '@/i18n/routes';

export const ATLAS_BRAND_LOGO_SVG = '/assets/aistudio/favicon_fbcfb92b.svg';
const LEGACY_DEFAULT_LOGO_PNG = '/assets/aistudio/image_2652d4a1.png';

interface AtlasLogoProps {
  variant?: 'dark-on-light' | 'light-on-dark' | 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function AtlasLogo({
  variant = 'dark-on-light',
  size = 'md',
  className = '',
}: AtlasLogoProps) {
  const { settings, locale } = useCms();
  const homeHref = getLocalizedPath('home', locale);
  const homeAria =
    locale === 'en'
      ? `${settings.companyName} — Go to homepage`
      : `${settings.companyName} — Naar de startpagina`;

  const isDarkSurface = variant === 'light-on-dark' || variant === 'dark';

  const customUrl = isDarkSurface ? settings.logoDarkUrl : settings.logoLightUrl;
  const hasCustomOverride =
    Boolean(customUrl) &&
    customUrl !== ATLAS_BRAND_LOGO_SVG &&
    customUrl !== LEGACY_DEFAULT_LOGO_PNG;

  const sizeConfig = {
    sm: {
      iconBox: 'w-9 h-9',
      iconPx: 36,
      imgHeight: 'h-9',
      title: 'text-lg leading-none',
      sub: 'text-[9px] tracking-[0.26em]',
      gap: 'gap-2.5',
    },
    md: {
      iconBox: 'w-11 h-11',
      iconPx: 44,
      imgHeight: 'h-11',
      title: 'text-xl leading-none',
      sub: 'text-[10px] tracking-[0.28em]',
      gap: 'gap-3',
    },
    lg: {
      iconBox: 'w-14 h-14',
      iconPx: 56,
      imgHeight: 'h-14',
      title: 'text-2xl leading-none',
      sub: 'text-[11px] tracking-[0.3em]',
      gap: 'gap-3.5',
    },
  }[size];

  if (hasCustomOverride) {
    return (
      <Link
        href={homeHref}
        aria-label={homeAria}
        className={`inline-flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-atlas-orange shrink-0 ${className}`}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={customUrl}
          alt={settings.companyName}
          className={`${sizeConfig.imgHeight} w-auto object-contain`}
        />
      </Link>
    );
  }

  return (
    <Link
      href={homeHref}
      aria-label={homeAria}
      className={`inline-flex items-center ${sizeConfig.gap} focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-atlas-orange shrink-0 group ${className}`}
    >
      <span className={`relative ${sizeConfig.iconBox} shrink-0 rounded-xl overflow-hidden shadow-xs`}>
        <Image
          src={ATLAS_BRAND_LOGO_SVG}
          alt={`${settings.companyName} Logo`}
          width={sizeConfig.iconPx}
          height={sizeConfig.iconPx}
          referrerPolicy="no-referrer"
          className="w-full h-full object-contain"
        />
      </span>
      <span className="flex flex-col text-left">
        <span
          className={`font-black uppercase tracking-tight ${sizeConfig.title} ${
            isDarkSurface ? 'text-white' : 'text-[#1E2638]'
          }`}
        >
          ATLAS
        </span>
        <span
          className={`font-extrabold uppercase text-[#F4721E] mt-1 ${sizeConfig.sub}`}
        >
          HOLLAND B.V.
        </span>
      </span>
    </Link>
  );
}

/**
 * Decorative orange swoosh arc inspired by the Atlas Holland B.V. logo.
 */
export function SwooshArcBackdrop({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 600 600"
      fill="none"
      aria-hidden="true"
      className={`pointer-events-none select-none ${className}`}
    >
      <path
        d="M 490 80 C 590 250, 500 490, 290 540 C 145 575, 35 495, 15 390 C 90 475, 225 505, 345 460 C 485 405, 530 230, 490 80 Z"
        fill="#FF6A00"
        fillOpacity="0.88"
      />
    </svg>
  );
}

/**
 * Thin curved orange swoosh underline for emphasised headline phrases.
 */
export function SwooshUnderline({ className = '' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 320 18"
      fill="none"
      aria-hidden="true"
      className={`w-full h-3.5 mt-1 pointer-events-none select-none ${className}`}
      preserveAspectRatio="none"
    >
      <path
        d="M 4 14 C 95 2, 225 2, 316 11 C 235 7, 105 8, 4 14 Z"
        fill="#FF6A00"
      />
    </svg>
  );
}
