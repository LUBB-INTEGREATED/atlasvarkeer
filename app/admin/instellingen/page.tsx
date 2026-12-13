'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
  Save,
  RotateCcw,
  Download,
  Upload,
  AlertTriangle,
  Database,
  CheckCircle2,
  RefreshCw,
  Copy,
  Instagram,
  Linkedin,
  Facebook,
  Share2,
  ExternalLink,
  Sparkles,
  AlertCircle,
} from 'lucide-react';
import { useCms } from '@/cms/CmsContext';
import { useAdminT } from '@/cms/adminTranslations';
import {
  testSupabaseConnection,
  SupabaseDiagnosticResult,
} from '@/cms/cmsService';
import {
  SOCIAL_CHANNELS,
  SOCIAL_CHANNEL_ORDER,
  SocialChannelKey,
  extractSocialHandle,
  parseSocialInput,
  formatSocialDisplayLabel,
} from '@/cms/socialUtils';
import { SiteSettings } from '@/cms/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { ImageField } from '@/components/admin/ImageField';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';

const GRANT_FIX_SQL = `grant usage on schema public to anon, authenticated, service_role;
grant select on public.site_content, public.projects, public.services, public.vacancies, public.media_assets to anon, authenticated, service_role;
grant insert on public.form_submissions to anon, authenticated, service_role;
grant select on public.admin_users to authenticated, service_role;
grant all on public.site_content, public.projects, public.services, public.vacancies, public.media_assets, public.form_submissions to authenticated, service_role;`;

export default function AdminInstellingenPage() {
  const {
    settings,
    isLoaded,
    snapshot,
    updateSettings,
    syncToSupabase,
    importSnapshotJson,
    resetAllToDefaults,
    showToast,
    editLocale,
    bilingualProjects,
    bilingualServices,
    bilingualVacancies,
  } = useCms();
  const { t, tx } = useAdminT();
  const s = t.settings;

  const [form, setForm] = useState<SiteSettings>(() =>
    JSON.parse(JSON.stringify(settings))
  );
  const [isDirty, setIsDirty] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [diag, setDiag] = useState<SupabaseDiagnosticResult | null>(null);
  const [diagLoading, setDiagLoading] = useState(false);
  const [syncingSupabase, setSyncingSupabase] = useState(false);

  const buildInitialSocialHandles = (
    socials: SiteSettings['socials']
  ): Record<SocialChannelKey, string> => ({
    instagram: extractSocialHandle('instagram', socials.instagram?.url || ''),
    linkedin: extractSocialHandle('linkedin', socials.linkedin?.url || ''),
    tiktok: extractSocialHandle('tiktok', socials.tiktok?.url || ''),
    facebook: extractSocialHandle('facebook', socials.facebook?.url || ''),
  });

  const [socialInputs, setSocialInputs] = useState<
    Record<SocialChannelKey, string>
  >(() => buildInitialSocialHandles(settings.socials));
  const [socialErrors, setSocialErrors] = useState<
    Partial<Record<SocialChannelKey, string>>
  >({});
  const [socialExtracted, setSocialExtracted] = useState<
    Partial<Record<SocialChannelKey, boolean>>
  >({});

  const [lastEditLocale, setLastEditLocale] = useState(editLocale);
  const [hydratedFromCms, setHydratedFromCms] = useState(isLoaded);

  if (lastEditLocale !== editLocale) {
    setLastEditLocale(editLocale);
    setForm(JSON.parse(JSON.stringify(settings)));
    setSocialInputs(buildInitialSocialHandles(settings.socials));
    setSocialErrors({});
    setSocialExtracted({});
    setIsDirty(false);
  } else if (isLoaded && !hydratedFromCms) {
    setHydratedFromCms(true);
    if (!isDirty) {
      setForm(JSON.parse(JSON.stringify(settings)));
      setSocialInputs(buildInitialSocialHandles(settings.socials));
      setSocialErrors({});
      setSocialExtracted({});
    }
  }

  const handleSocialInputChange = (key: SocialChannelKey, rawValue: string) => {
    const parsed = parseSocialInput(key, rawValue);

    if (!parsed.valid) {
      // Keep what they typed so they can see/fix it, show platform mismatch error, do not corrupt saved URL
      setSocialInputs((prev) => ({ ...prev, [key]: rawValue }));
      setSocialErrors((prev) => ({
        ...prev,
        [key]: tx(parsed.errorNl || '', parsed.errorEn || ''),
      }));
      setSocialExtracted((prev) => ({ ...prev, [key]: false }));
      return;
    }

    setSocialErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
    // Only overwrite the input value immediately when extracted from a pasted URL;
    // otherwise preserve what the user is typing (e.g. "/", "?", "=") until blur.
    setSocialInputs((prev) => ({
      ...prev,
      [key]: parsed.extractedFromUrl ? parsed.handle : rawValue,
    }));
    setSocialExtracted((prev) => ({
      ...prev,
      [key]: parsed.extractedFromUrl,
    }));

    const currentItem = form.socials[key];
    updateField('socials', {
      ...form.socials,
      [key]: {
        ...currentItem,
        url: parsed.url,
        label: formatSocialDisplayLabel(key, parsed.handle, currentItem.label),
      },
    });
  };

  const handleSocialInputBlur = (key: SocialChannelKey) => {
    if (socialErrors[key]) return;
    const currentRaw = socialInputs[key] ?? '';
    const parsed = parseSocialInput(key, currentRaw);
    if (parsed.valid && parsed.handle !== currentRaw) {
      setSocialInputs((prev) => ({ ...prev, [key]: parsed.handle }));
    }
  };

  const runDiagnostics = useCallback(async () => {
    setDiagLoading(true);
    const res = await testSupabaseConnection();
    setDiag(res);
    setDiagLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    testSupabaseConnection().then((res) => {
      if (active) {
        setDiag(res);
      }
    });
    return () => {
      active = false;
    };
  }, []);

  const handleSyncToSupabase = async () => {
    setSyncingSupabase(true);
    await syncToSupabase();
    await runDiagnostics();
    setSyncingSupabase(false);
  };

  const updateField = <K extends keyof SiteSettings>(
    key: K,
    value: SiteSettings[K]
  ) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setIsDirty(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const firstSocialError = Object.values(socialErrors).find(Boolean);
    if (firstSocialError) {
      showToast(firstSocialError, 'error');
      return;
    }
    setIsSaving(true);
    await updateSettings(form);
    setIsDirty(false);
    setIsSaving(false);
  };

  const handleExportJson = () => {
    const jsonString = JSON.stringify(snapshot, null, 2);
    const blob = new Blob([jsonString], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `atlas-holland-cms-backup-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(
      tx(
        'Volledige CMS back-up gedownload als JSON ✓',
        'Complete CMS backup downloaded as JSON ✓'
      )
    );
  };

  const handleDownloadSitemapXml = () => {
    const base = 'https://www.atlasholland.nl';
    const staticPairs = [
      { nl: '/', en: '/en', prio: '1.0' },
      { nl: '/diensten', en: '/en/services', prio: '0.9' },
      { nl: '/projecten', en: '/en/projects', prio: '0.9' },
      { nl: '/over-ons', en: '/en/about', prio: '0.8' },
      { nl: '/werken-bij', en: '/en/careers', prio: '0.8' },
      { nl: '/offerte-aanvragen', en: '/en/request-quote', prio: '0.9' },
      { nl: '/contact', en: '/en/contact', prio: '0.8' },
      { nl: '/privacy', en: '/en/privacy', prio: '0.4' },
      { nl: '/algemene-voorwaarden', en: '/en/terms', prio: '0.4' },
    ];

    const servicePairs = bilingualServices
      .filter((srv) => !srv.status || srv.status === 'published')
      .map((srv) => ({
        nl: `/diensten/${srv.slug}`,
        en: `/en/services/${srv.slugEn || srv.slug}`,
        prio: '0.8',
      }));

    const projectPairs = bilingualProjects
      .filter((p) => !p.status || p.status === 'published')
      .map((p) => ({
        nl: `/projecten/${p.slug}`,
        en: `/en/projects/${p.slugEn || p.slug}`,
        prio: '0.8',
      }));

    const vacancyPairs = bilingualVacancies
      .filter((v) => !v.status || v.status === 'published')
      .map((v) => ({
        nl: `/werken-bij/${v.slug}`,
        en: `/en/careers/${v.slugEn || v.slug}`,
        prio: '0.7',
      }));

    const allPairs = [
      ...staticPairs,
      ...servicePairs,
      ...projectPairs,
      ...vacancyPairs,
    ];

    const entries = allPairs
      .map(
        (pair) => `  <url>
    <loc>${base}${pair.nl}</loc>
    <xhtml:link rel="alternate" hreflang="nl" href="${base}${pair.nl}"/>
    <xhtml:link rel="alternate" hreflang="en" href="${base}${pair.en}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${base}${pair.nl}"/>
    <changefreq>weekly</changefreq>
    <priority>${pair.prio}</priority>
  </url>
  <url>
    <loc>${base}${pair.en}</loc>
    <xhtml:link rel="alternate" hreflang="nl" href="${base}${pair.nl}"/>
    <xhtml:link rel="alternate" hreflang="en" href="${base}${pair.en}"/>
    <xhtml:link rel="alternate" hreflang="x-default" href="${base}${pair.nl}"/>
    <changefreq>weekly</changefreq>
    <priority>${pair.prio}</priority>
  </url>`
      )
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:xhtml="http://www.w3.org/1999/xhtml">
${entries}
</urlset>`;

    const blob = new Blob([xml], { type: 'application/xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sitemap.xml';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast(
      tx(
        'Tweetalige sitemap.xml (NL + EN hreflang) gedownload ✓',
        'Bilingual sitemap.xml (NL + EN hreflang) downloaded ✓'
      )
    );
  };

  const handleImportJsonFile = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await importSnapshotJson(text);
    if (!res.ok) {
      showToast(
        res.error || tx('Import mislukt', 'Import failed'),
        'error'
      );
    } else {
      const importedSettings: SiteSettings = JSON.parse(text).settings;
      setForm(importedSettings);
      if (importedSettings?.socials) {
        setSocialInputs(buildInitialSocialHandles(importedSettings.socials));
        setSocialErrors({});
        setSocialExtracted({});
      }
    }
  };

  return (
    <AdminShell>
      <form onSubmit={handleSave} className="space-y-6 pb-20">
        {/* STICKY TOP BAR */}
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur-md rounded-2xl border border-neutral-200 px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-atlas-orange">
              {s.eyebrow}
            </p>
            <h1 className="text-xl sm:text-2xl font-extrabold text-atlas-black">
              {s.title}
            </h1>
          </div>

          <div className="flex items-center gap-2.5">
            {isDirty && (
              <button
                type="button"
                onClick={() => {
                  setForm(JSON.parse(JSON.stringify(settings)));
                  setSocialInputs(buildInitialSocialHandles(settings.socials));
                  setSocialErrors({});
                  setSocialExtracted({});
                  setIsDirty(false);
                }}
                className="inline-flex items-center gap-1.5 bg-white border border-neutral-300 text-neutral-700 text-xs sm:text-sm font-bold px-3.5 py-2.5 rounded-xl cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{t.common.cancel}</span>
              </button>
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex items-center gap-1.5 bg-atlas-orange hover:bg-atlas-orange-dark text-white text-xs sm:text-sm font-bold px-5 py-2.5 rounded-xl shadow-sm cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>{isSaving ? t.common.saving : s.saveSettings}</span>
            </button>
          </div>
        </div>

        {/* 1. Brand Identity & Logos */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-5">
          <h2 className="text-lg font-extrabold text-atlas-black border-b border-neutral-100 pb-3">
            {s.sec1Title}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.companyName}
              </label>
              <input
                type="text"
                value={form.companyName}
                onChange={(e) => updateField('companyName', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.shortName}
              </label>
              <input
                type="text"
                value={form.shortName}
                onChange={(e) => updateField('shortName', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.foundingYear}
              </label>
              <input
                type="text"
                value={form.foundingYear}
                onChange={(e) => updateField('foundingYear', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <ImageField
              label={s.logoLight}
              value={{ url: form.logoLightUrl, alt: form.companyName }}
              onChange={(img) => updateField('logoLightUrl', img.url)}
              aspectHint={s.logoLightHint}
            />
            <ImageField
              label={s.logoDark}
              value={{ url: form.logoDarkUrl, alt: form.companyName }}
              onChange={(img) => updateField('logoDarkUrl', img.url)}
              aspectHint={s.optionalHint}
            />
          </div>
        </div>

        {/* 2. Contact Details, Address & Registration */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-5">
          <div>
            <h2 className="text-lg font-extrabold text-atlas-black">
              {s.sec2Title}
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              {s.sec2Helper}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.phoneDisplay}
              </label>
              <input
                type="text"
                value={form.phoneDisplay}
                onChange={(e) => updateField('phoneDisplay', e.target.value)}
                placeholder="+31 6 44507556"
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm font-bold text-atlas-orange"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.emailGeneral}
              </label>
              <input
                type="email"
                value={form.emailGeneral}
                onChange={(e) => updateField('emailGeneral', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.emailCareers}
              </label>
              <input
                type="email"
                value={form.emailCareers}
                onChange={(e) => updateField('emailCareers', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.addressStreet}
              </label>
              <input
                type="text"
                value={form.addressStreet}
                onChange={(e) => updateField('addressStreet', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.addressPostalCity}
              </label>
              <input
                type="text"
                value={form.addressPostalCity}
                onChange={(e) =>
                  updateField('addressPostalCity', e.target.value)
                }
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.kvk}
              </label>
              <input
                type="text"
                value={form.kvk}
                onChange={(e) => updateField('kvk', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.btw}
              </label>
              <input
                type="text"
                value={form.btw}
                onChange={(e) => updateField('btw', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.googleMapsUrl}
              </label>
              <input
                type="url"
                value={form.googleMapsUrl}
                onChange={(e) => updateField('googleMapsUrl', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-xs font-mono"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.googleMapsEmbedUrl}
              </label>
              <input
                type="url"
                value={form.googleMapsEmbedUrl}
                onChange={(e) =>
                  updateField('googleMapsEmbedUrl', e.target.value)
                }
                className="w-full rounded-xl border border-neutral-300 px-3.5 py-2.5 text-xs font-mono"
              />
            </div>
          </div>
        </div>

        {/* 3. Social Media Channels */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-4">
          <div className="border-b border-neutral-100 pb-3">
            <h2 className="text-lg font-extrabold text-atlas-black">
              {s.sec3Title}
            </h2>
            <p className="text-xs text-neutral-500 mt-1">
              {tx(
                'Vul per kanaal alleen de gebruikersnaam of het kanaal-ID in. Plakt u een volledige link van dit kanaal? Dan halen wij het ID er automatisch uit.',
                'Enter only the username or channel ID for each platform. If you paste a full link for that channel, we will automatically extract the ID.'
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {SOCIAL_CHANNEL_ORDER.map((key) => {
              const meta = SOCIAL_CHANNELS[key];
              const item = form.socials[key];
              const inputVal = socialInputs[key] ?? '';
              const errorMsg = socialErrors[key];
              const wasExtracted = Boolean(socialExtracted[key]);
              const isLinkedInCustomPath =
                key === 'linkedin' &&
                /^(in|school|showcase)\//i.test(inputVal);
              const displayPrefix = isLinkedInCustomPath
                ? 'linkedin.com/'
                : meta.urlPrefixDisplay;

              const renderChannelIcon = () => {
                switch (key) {
                  case 'instagram':
                    return <Instagram className="w-4 h-4" strokeWidth={2} />;
                  case 'linkedin':
                    return <Linkedin className="w-4 h-4" strokeWidth={2} />;
                  case 'tiktok':
                    return <Share2 className="w-4 h-4" strokeWidth={2} />;
                  case 'facebook':
                    return <Facebook className="w-4 h-4" strokeWidth={2} />;
                }
              };

              return (
                <div
                  key={key}
                  className={`rounded-xl p-4 border transition-colors space-y-3 ${
                    errorMsg
                      ? 'bg-red-50/40 border-red-300'
                      : 'bg-atlas-grey/50 border-neutral-200'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                          item.enabled
                            ? 'bg-atlas-black text-white'
                            : 'bg-neutral-200 text-neutral-500'
                        }`}
                      >
                        {renderChannelIcon()}
                      </span>
                      <div>
                        <span className="block text-sm font-extrabold text-atlas-black leading-tight">
                          {meta.name}
                        </span>
                        <span className="block text-[11px] text-neutral-500 leading-tight mt-0.5">
                          {tx('Kanaal-ID / gebruikersnaam', 'Channel ID / username')}
                        </span>
                      </div>
                    </div>
                    <label className="flex items-center gap-1.5 text-xs font-bold cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={item.enabled}
                        onChange={(e) =>
                          updateField('socials', {
                            ...form.socials,
                            [key]: { ...item, enabled: e.target.checked },
                          })
                        }
                        className="rounded text-atlas-orange"
                      />
                      <span>{t.common.active}</span>
                    </label>
                  </div>

                  <div
                    className={`flex items-stretch rounded-lg border bg-white overflow-hidden focus-within:ring-2 focus-within:ring-atlas-orange/25 ${
                      errorMsg
                        ? 'border-red-400 focus-within:border-red-500'
                        : 'border-neutral-300 focus-within:border-atlas-orange'
                    }`}
                  >
                    <span className="inline-flex items-center px-2.5 bg-neutral-100 border-r border-neutral-200 text-[11px] font-mono text-neutral-600 select-none shrink-0">
                      {displayPrefix}
                    </span>
                    <input
                      type="text"
                      value={inputVal}
                      onChange={(e) =>
                        handleSocialInputChange(key, e.target.value)
                      }
                      onBlur={() => handleSocialInputBlur(key)}
                      placeholder={meta.placeholder}
                      aria-label={`${meta.name} ${tx('kanaal-ID', 'channel ID')}`}
                      className="w-full min-w-0 px-2.5 py-2 text-xs font-mono text-atlas-black placeholder:text-neutral-400 focus:outline-none bg-white"
                    />
                  </div>

                  {errorMsg ? (
                    <p className="text-[11px] font-semibold text-red-600 flex items-start gap-1.5 leading-snug">
                      <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{errorMsg}</span>
                    </p>
                  ) : item.url && inputVal ? (
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <a
                        href={item.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-neutral-600 hover:text-atlas-orange font-mono truncate transition-colors"
                      >
                        <ExternalLink className="w-3 h-3 shrink-0" />
                        <span className="truncate">{item.url}</span>
                      </a>
                      {wasExtracted && (
                        <span className="inline-flex items-center gap-1 text-emerald-700 font-bold shrink-0">
                          <Sparkles className="w-3 h-3" />
                          <span>{tx('ID geëxtraheerd', 'ID extracted')}</span>
                        </span>
                      )}
                    </div>
                  ) : (
                    <p className="text-[11px] text-neutral-500">
                      {tx(meta.helperNl, meta.helperEn)}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Header, Utility Bar & Footer Copy */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-atlas-black border-b border-neutral-100 pb-3">
            {s.sec4Title}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.utilityUrgent}
              </label>
              <input
                type="text"
                value={form.utilityBarUrgentLabel}
                onChange={(e) =>
                  updateField('utilityBarUrgentLabel', e.target.value)
                }
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.headerCta}
              </label>
              <input
                type="text"
                value={form.headerCtaLabel}
                onChange={(e) => updateField('headerCtaLabel', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm font-bold"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-atlas-black mb-1">
                {s.mobileCall}
              </label>
              <input
                type="text"
                value={form.mobileCallLabel}
                onChange={(e) => updateField('mobileCallLabel', e.target.value)}
                className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-atlas-black mb-1">
              {s.footerTagline}
            </label>
            <textarea
              rows={2}
              value={form.footerTagline}
              onChange={(e) => updateField('footerTagline', e.target.value)}
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-atlas-black mb-1">
              {s.footerCopyright}
            </label>
            <input
              type="text"
              value={form.footerCopyright}
              onChange={(e) => updateField('footerCopyright', e.target.value)}
              className="w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        {/* 5. Supabase Database Connection & Sync */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 pb-3">
            <div className="flex items-center gap-2.5">
              <Database className="w-5 h-5 text-atlas-orange" />
              <h2 className="text-lg font-extrabold text-atlas-black">
                {s.sec5Title}
              </h2>
            </div>
            <button
              type="button"
              onClick={runDiagnostics}
              disabled={diagLoading}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-atlas-black hover:text-atlas-orange border border-neutral-300 px-3 py-1.5 rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${diagLoading ? 'animate-spin' : ''}`}
              />
              <span>{s.testConnectionAgain}</span>
            </button>
          </div>

          {diag && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-xl border border-neutral-200 p-3.5 bg-neutral-50">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    {s.supabaseUrlLabel}
                  </p>
                  <p className="text-xs font-extrabold text-atlas-black truncate mt-1">
                    {diag.url || s.notSet}
                  </p>
                </div>
                <div className="rounded-xl border border-neutral-200 p-3.5 bg-neutral-50">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    {s.supabaseAuthLabel}
                  </p>
                  <p className="text-xs font-extrabold mt-1 flex items-center gap-1.5">
                    {diag.authReachable ? (
                      <span className="text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" /> {s.connected}
                      </span>
                    ) : (
                      <span className="text-amber-700">{s.notReachable}</span>
                    )}
                  </p>
                </div>
                <div className="rounded-xl border border-neutral-200 p-3.5 bg-neutral-50">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                    {s.postgresTablesLabel}
                  </p>
                  <p className="text-xs font-extrabold mt-1">
                    {diag.tablesAccessible ? (
                      <span className="text-emerald-700 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-4 h-4" /> {s.activeCountPrefix} (
                        {diag.counts.projects} {s.projectsUnit},{' '}
                        {diag.counts.services} {s.servicesUnit})
                      </span>
                    ) : diag.permissionDenied ? (
                      <span className="text-amber-700">{s.grantRequired}</span>
                    ) : (
                      <span className="text-red-700">
                        {diag.errorMessage || s.notReachable}
                      </span>
                    )}
                  </p>
                </div>
              </div>

              {diag.permissionDenied && (
                <div className="rounded-xl bg-amber-50 border border-amber-300 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1">
                      <p className="text-xs sm:text-sm font-extrabold text-amber-950">
                        {tx(
                          'Actie vereist in Supabase SQL Editor: Tabelrechten (GRANT) toekennen',
                          'Action required in Supabase SQL Editor: Grant table permissions (GRANT)'
                        )}
                      </p>
                      <p className="text-xs text-amber-900">
                        {tx(
                          'Uw Supabase tabellen bestaan al, maar de rollen anon en authenticated hebben nog geen GRANT-rechten. Voer onderstaande 4 regels uit in uw Supabase SQL Editor:',
                          'Your Supabase tables already exist, but the anon and authenticated roles do not have GRANT permissions yet. Run the 4 lines below in your Supabase SQL Editor:'
                        )}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard.writeText(GRANT_FIX_SQL);
                        showToast(
                          tx(
                            'SQL GRANT-script gekopieerd naar klembord ✓',
                            'SQL GRANT script copied to clipboard ✓'
                          )
                        );
                      }}
                      className="shrink-0 inline-flex items-center gap-1.5 bg-amber-900 hover:bg-black text-white text-xs font-bold px-3 py-2 rounded-lg transition-colors cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{s.copySqlFix}</span>
                    </button>
                  </div>
                  <pre className="bg-amber-950/90 text-amber-100 text-[11px] p-3 rounded-lg overflow-x-auto font-mono">
                    {GRANT_FIX_SQL}
                  </pre>
                </div>
              )}

              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleSyncToSupabase}
                  disabled={!diag.configured || syncingSupabase}
                  className="inline-flex items-center gap-2 bg-atlas-orange hover:bg-atlas-orange-dark disabled:opacity-50 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
                >
                  <Database className="w-4 h-4" />
                  <span>
                    {syncingSupabase
                      ? s.syncingToSupabase
                      : s.syncToSupabaseBtn}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* 6. Backup, JSON Export & Restore */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-6 space-y-4">
          <h2 className="text-lg font-extrabold text-atlas-black border-b border-neutral-100 pb-3">
            {s.sec6Title}
          </h2>
          <p className="text-xs sm:text-sm text-neutral-600">{s.sec6Helper}</p>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-2 bg-atlas-black hover:bg-neutral-800 text-white text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-atlas-orange" />
              <span>{s.exportJsonBtn}</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadSitemapXml}
              className="inline-flex items-center gap-2 bg-atlas-orange-soft hover:bg-atlas-orange hover:text-white text-atlas-orange border border-atlas-orange/30 text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>{s.exportSitemapBtn}</span>
            </button>

            <label className="inline-flex items-center gap-2 bg-white hover:bg-neutral-50 text-atlas-black border border-neutral-300 text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl transition-colors cursor-pointer">
              <Upload className="w-4 h-4 text-atlas-orange" />
              <span>{s.importJsonBtn}</span>
              <input
                type="file"
                accept="application/json,.json"
                onChange={handleImportJsonFile}
                className="sr-only"
              />
            </label>

            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-2 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 text-xs sm:text-sm font-bold px-4 py-2.5 rounded-xl transition-colors cursor-pointer ml-auto"
            >
              <AlertTriangle className="w-4 h-4" />
              <span>{s.resetDefaultsBtn}</span>
            </button>
          </div>
        </div>
      </form>

      <ConfirmDialog
        open={confirmResetOpen}
        title={s.resetConfirmTitle}
        description={s.resetConfirmDesc}
        confirmLabel={s.resetConfirmBtn}
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={async () => {
          await resetAllToDefaults();
          setConfirmResetOpen(false);
          window.location.reload();
        }}
      />
    </AdminShell>
  );
}
