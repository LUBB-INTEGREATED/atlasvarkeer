'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Download,
  Trash2,
  Eye,
  X,
  Mail,
  Phone,
  Calendar,
  Globe,
  Paperclip,
  FileText,
  Image as ImageIcon,
  File as FileIcon,
  Building2,
  MapPin,
  Clock,
  Users,
  Briefcase,
  MessageSquare,
  ExternalLink,
  AlertCircle,
} from 'lucide-react';
import { useCms, formatMailHref, formatPhoneHref } from '@/cms/CmsContext';
import { useAdminT } from '@/cms/adminTranslations';
import { FormSubmission, SubmissionStatus, SubmissionType } from '@/cms/types';
import { AdminShell } from '@/components/admin/AdminShell';
import { ConfirmDialog } from '@/components/admin/ConfirmDialog';

interface NormalizedAttachment {
  id: string;
  fieldLabel: string;
  name: string;
  sizeBytes?: number;
  mimeType?: string;
  url?: string;
  dataUrl?: string;
}

const PAYLOAD_FIELD_LABELS: Record<string, { nl: string; en: string }> = {
  organisatie: { nl: 'Organisatie', en: 'Organization' },
  bedrijf: { nl: 'Bedrijf / organisatie', en: 'Company / organization' },
  locatie: { nl: 'Projectlocatie', en: 'Project location' },
  projectType: { nl: 'Projecttype', en: 'Project type' },
  diensten: { nl: 'Gevraagde diensten', en: 'Requested services' },
  gekozenDiensten: { nl: 'Gekozen diensten', en: 'Selected services' },
  startDatum: { nl: 'Startdatum', en: 'Start date' },
  startdatum: { nl: 'Startdatum', en: 'Start date' },
  uitvoerdatum: { nl: 'Uitvoerdatum', en: 'Execution date' },
  einddatum: { nl: 'Einddatum', en: 'End date' },
  begintijd: { nl: 'Begintijd', en: 'Start time' },
  eindtijd: { nl: 'Eindtijd', en: 'End time' },
  meerdaagseInzet: { nl: 'Meerdaagse inzet', en: 'Multi-day deployment' },
  duur: { nl: 'Duur', en: 'Duration' },
  aantalVerkeersregelaars: {
    nl: 'Aantal verkeersregelaars',
    en: 'Number of traffic controllers',
  },
  soortWerkzaamheden: { nl: 'Soort werkzaamheden', en: 'Type of works' },
  spoed: { nl: 'Spoedinzet', en: 'Emergency deployment' },
  toelichting: { nl: 'Toelichting', en: 'Additional notes' },
  opmerkingen: { nl: 'Opmerkingen', en: 'Remarks' },
  motivatie: { nl: 'Motivatie', en: 'Motivation' },
  woonplaats: { nl: 'Woonplaats', en: 'City / residence' },
  regio: { nl: 'Regio', en: 'Region' },
  rijbewijs: { nl: 'Rijbewijs', en: 'Driving licence' },
  ervaring: { nl: 'Ervaring', en: 'Experience' },
  ervaringAlsVerkeersregelaar: {
    nl: 'Ervaring als verkeersregelaar',
    en: 'Traffic controller experience',
  },
  beschikbaarheid: { nl: 'Beschikbaarheid', en: 'Availability' },
  vacature: { nl: 'Vacature', en: 'Vacancy' },
  opleiding: { nl: 'Opleiding', en: 'Training course' },
  onderwerp: { nl: 'Onderwerp', en: 'Subject' },
  bericht: { nl: 'Bericht', en: 'Message' },
};

const HIDDEN_META_KEYS = new Set([
  'taal',
  'language',
  'locale',
  'privacyAccepted',
  'privacy',
]);

const ATTACHMENT_KEY_PATTERN =
  /^(cv|cvBestand|cvFile|resume|attachment|attachments|bijlage|bijlagen|file|files|document|documents|bestand|bestanden)$/i;

function isAttachmentObject(val: unknown): val is Record<string, unknown> {
  if (!val || typeof val !== 'object' || Array.isArray(val)) return false;
  const obj = val as Record<string, unknown>;
  const hasName =
    typeof obj.name === 'string' || typeof obj.filename === 'string';
  const hasFileProps =
    'sizeBytes' in obj ||
    'size' in obj ||
    'type' in obj ||
    'mimeType' in obj ||
    'url' in obj ||
    'dataUrl' in obj;
  return hasName && hasFileProps;
}

function extractAttachments(
  payload: Record<string, unknown> | undefined,
  isEn: boolean
): { attachments: NormalizedAttachment[]; attachmentKeys: Set<string> } {
  const attachments: NormalizedAttachment[] = [];
  const attachmentKeys = new Set<string>();
  if (!payload || typeof payload !== 'object') {
    return { attachments, attachmentKeys };
  }

  const pushObj = (key: string, obj: Record<string, unknown>, idx: number) => {
    const name = String(obj.name || obj.filename || 'attachment').trim();
    const sizeRaw = obj.sizeBytes ?? obj.size;
    const sizeBytes = typeof sizeRaw === 'number' ? sizeRaw : undefined;
    const mimeType =
      typeof obj.type === 'string'
        ? obj.type
        : typeof obj.mimeType === 'string'
        ? obj.mimeType
        : undefined;
    const url =
      typeof obj.url === 'string' && obj.url.trim() ? obj.url.trim() : undefined;
    const dataUrl =
      typeof obj.dataUrl === 'string' && obj.dataUrl.trim()
        ? obj.dataUrl.trim()
        : undefined;

    const fieldLabel =
      key.toLowerCase().includes('cv') || key.toLowerCase().includes('resume')
        ? 'CV'
        : isEn
        ? 'Attachment'
        : 'Bijlage';

    attachments.push({
      id: `${key}-${idx}-${name}`,
      fieldLabel,
      name,
      sizeBytes,
      mimeType,
      url,
      dataUrl,
    });
  };

  for (const [key, val] of Object.entries(payload)) {
    if (val === null || val === undefined || val === '') continue;

    if (isAttachmentObject(val)) {
      attachmentKeys.add(key);
      pushObj(key, val, 0);
    } else if (Array.isArray(val) && val.some((item) => isAttachmentObject(item))) {
      attachmentKeys.add(key);
      val.forEach((item, idx) => {
        if (isAttachmentObject(item)) {
          pushObj(key, item, idx);
        }
      });
    } else if (ATTACHMENT_KEY_PATTERN.test(key) && typeof val === 'string') {
      attachmentKeys.add(key);
      const isUrlLike = /^(https?:\/\/|data:)/i.test(val);
      attachments.push({
        id: `${key}-0`,
        fieldLabel: key.toLowerCase().includes('cv')
          ? 'CV'
          : isEn
          ? 'Attachment'
          : 'Bijlage',
        name: isUrlLike
          ? val.startsWith('data:')
            ? isEn
              ? 'Uploaded file'
              : 'Geüpload bestand'
            : decodeURIComponent(val.split('/').pop()?.split('?')[0] || 'file')
          : val,
        url: /^https?:\/\//i.test(val) ? val : undefined,
        dataUrl: /^data:/i.test(val) ? val : undefined,
      });
    }
  }

  return { attachments, attachmentKeys };
}

function formatFileSize(bytes?: number): string {
  if (typeof bytes !== 'number' || Number.isNaN(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function getFileExtension(name: string, mimeType?: string): string {
  const extMatch = name.match(/\.([a-z0-9]+)$/i);
  if (extMatch) return extMatch[1].toUpperCase();
  if (mimeType?.includes('pdf')) return 'PDF';
  if (mimeType?.includes('word')) return 'DOCX';
  if (mimeType?.startsWith('image/'))
    return mimeType.replace('image/', '').toUpperCase();
  return 'FILE';
}

function isPreviewableImage(att: NormalizedAttachment): boolean {
  if (!att.url && !att.dataUrl) return false;
  if (att.mimeType?.startsWith('image/')) return true;
  if (att.dataUrl?.startsWith('data:image/')) return true;
  return /\.(png|jpe?g|webp|gif|svg)$/i.test(att.name);
}

function isPreviewablePdf(att: NormalizedAttachment): boolean {
  if (!att.url && !att.dataUrl) return false;
  if (att.mimeType === 'application/pdf') return true;
  if (att.dataUrl?.startsWith('data:application/pdf')) return true;
  return /\.pdf$/i.test(att.name);
}

function sanitizePayloadForCsv(payload: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(payload || {})) {
    if (isAttachmentObject(v)) {
      clean[k] = {
        name: v.name || v.filename,
        sizeBytes: v.sizeBytes ?? v.size,
        type: v.type || v.mimeType,
        ...(v.url ? { url: v.url } : {}),
      };
    } else if (Array.isArray(v)) {
      clean[k] = v.map((item) =>
        isAttachmentObject(item)
          ? {
              name: item.name || item.filename,
              sizeBytes: item.sizeBytes ?? item.size,
              ...(item.url ? { url: item.url } : {}),
            }
          : item
      );
    } else {
      clean[k] = v;
    }
  }
  return clean;
}

export default function AdminInzendingenPage() {
  const {
    submissions,
    services,
    updateSubmissionStatus,
    deleteSubmission,
    showToast,
  } = useCms();
  const { t, tx, isEn } = useAdminT();

  const [typeFilter, setTypeFilter] = useState<'all' | SubmissionType>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | SubmissionStatus>(
    'all'
  );
  const [selectedSubmission, setSelectedSubmission] =
    useState<FormSubmission | null>(null);
  const [previewAttachmentId, setPreviewAttachmentId] = useState<string | null>(
    null
  );
  const [submissionToDelete, setSubmissionToDelete] =
    useState<FormSubmission | null>(null);

  // Close modal with Escape key
  useEffect(() => {
    if (!selectedSubmission) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSelectedSubmission(null);
        setPreviewAttachmentId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedSubmission]);

  // Build map from service slug (NL or EN) to readable service title
  const serviceNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const srv of services) {
      map.set(srv.slug, srv.title);
      if (srv.slugEn) map.set(srv.slugEn, srv.title);
    }
    return map;
  }, [services]);

  const typeBadgeLabels: Record<SubmissionType, string> = {
    quote: t.submissions.badgeQuote,
    application: t.submissions.badgeApplication,
    course: t.submissions.badgeCourse,
    contact: t.submissions.badgeContact,
  };

  const statusLabels: Record<SubmissionStatus, string> = {
    new: t.submissions.statusNew,
    in_progress: t.submissions.statusInProgress,
    handled: t.submissions.statusHandled,
  };

  const hasCourseSubmissions = submissions.some((s) => s.type === 'course');

  const filtered = submissions.filter((s) => {
    if (typeFilter !== 'all' && s.type !== typeFilter) return false;
    if (statusFilter !== 'all' && s.status !== statusFilter) return false;
    return true;
  });

  const getSubmissionLang = (sub: FormSubmission): 'NL' | 'EN' => {
    const raw =
      sub.payload?.language ||
      sub.payload?.taal ||
      sub.payload?.locale ||
      'nl';
    return String(raw).toLowerCase().startsWith('en') ? 'EN' : 'NL';
  };

  const formatFieldLabel = (key: string) => {
    const known = PAYLOAD_FIELD_LABELS[key];
    if (known) return isEn ? known.en : known.nl;
    const spaced = key
      .replace(/([A-Z])/g, ' $1')
      .replace(/[_-]+/g, ' ')
      .trim();
    return spaced.charAt(0).toUpperCase() + spaced.slice(1);
  };

  const formatPrimitiveValue = (val: unknown): string => {
    if (val === null || val === undefined || val === '') return '—';
    if (typeof val === 'boolean') return val ? tx('Ja', 'Yes') : tx('Nee', 'No');
    if (Array.isArray(val)) {
      return val
        .map((v) =>
          typeof v === 'string'
            ? serviceNameMap.get(v) || v
            : formatPrimitiveValue(v)
        )
        .join(', ');
    }
    if (typeof val === 'object') {
      return Object.entries(val as Record<string, unknown>)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${formatFieldLabel(k)}: ${formatPrimitiveValue(v)}`)
        .join(' · ');
    }
    return String(val);
  };

  const getRowSummary = (sub: FormSubmission): string => {
    const p = sub.payload || {};
    if (sub.type === 'quote') {
      const parts: string[] = [];
      if (p.bedrijf) parts.push(String(p.bedrijf));
      if (p.locatie) parts.push(String(p.locatie));
      if (Array.isArray(p.gekozenDiensten) && p.gekozenDiensten.length > 0) {
        parts.push(
          p.gekozenDiensten
            .map((slug) => serviceNameMap.get(String(slug)) || String(slug))
            .join(', ')
        );
      }
      return parts.join(' · ');
    }
    if (sub.type === 'application') {
      const parts: string[] = [];
      if (p.vacature) parts.push(String(p.vacature));
      if (p.woonplaats) parts.push(String(p.woonplaats));
      if (p.beschikbaarheid) parts.push(String(p.beschikbaarheid));
      return parts.join(' · ');
    }
    if (sub.type === 'contact') {
      const parts: string[] = [];
      if (p.bedrijf) parts.push(String(p.bedrijf));
      if (p.bericht) {
        const msg = String(p.bericht).trim();
        parts.push(msg.length > 90 ? `${msg.slice(0, 90)}…` : msg);
      }
      return parts.join(' · ');
    }
    return '';
  };

  const handleDownloadAttachment = (att: NormalizedAttachment) => {
    const href = att.dataUrl || att.url;
    if (!href) return;
    const link = document.createElement('a');
    link.href = href;
    link.download = att.name || 'attachment';
    link.rel = 'noopener noreferrer';
    if (att.url && !att.dataUrl) {
      link.target = '_blank';
    }
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportCsv = () => {
    if (filtered.length === 0) {
      showToast(t.submissions.noExportToast, 'info');
      return;
    }

    const headers = isEn
      ? [
          'ID',
          'Date',
          'Type',
          'Status',
          'Language',
          'Name',
          'Email',
          'Phone',
          'Details (JSON)',
        ]
      : [
          'ID',
          'Datum',
          'Type',
          'Status',
          'Taal',
          'Naam',
          'Email',
          'Telefoon',
          'Details (JSON)',
        ];
    const rows = filtered.map((s) => [
      s.id,
      s.createdAt,
      typeBadgeLabels[s.type] || s.type,
      statusLabels[s.status] || s.status,
      getSubmissionLang(s),
      s.name,
      s.email,
      s.phone,
      JSON.stringify(sanitizePayloadForCsv(s.payload)),
    ]);

    const csvContent =
      'data:text/csv;charset=utf-8,' +
      [headers, ...rows]
        .map((row) =>
          row
            .map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`)
            .join(',')
        )
        .join('\n');

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute(
      'download',
      `atlas-holland-submissions-${new Date().toISOString().slice(0, 10)}.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast(t.submissions.exportedToast);
  };

  const dateLocale = isEn ? 'en-GB' : 'nl-NL';

  const openSubmissionModal = (sub: FormSubmission) => {
    setSelectedSubmission(sub);
    setPreviewAttachmentId(null);
  };

  const closeSubmissionModal = () => {
    setSelectedSubmission(null);
    setPreviewAttachmentId(null);
  };

  // Compute structured sections for the active modal submission
  const modalDetails = (() => {
    if (!selectedSubmission) return null;
    const p = selectedSubmission.payload || {};
    const { attachments, attachmentKeys } = extractAttachments(p, isEn);

    const consumedKeys = new Set<string>([
      ...HIDDEN_META_KEYS,
      ...attachmentKeys,
    ]);

    const company =
      typeof p.bedrijf === 'string' && p.bedrijf.trim()
        ? p.bedrijf.trim()
        : typeof p.organisatie === 'string' && p.organisatie.trim()
        ? p.organisatie.trim()
        : '';
    if (company) {
      consumedKeys.add('bedrijf');
      consumedKeys.add('organisatie');
    }

    const selectedServicesRaw = Array.isArray(p.gekozenDiensten)
      ? p.gekozenDiensten
      : Array.isArray(p.diensten)
      ? p.diensten
      : [];
    const selectedServices = selectedServicesRaw.map((slug) => ({
      slug: String(slug),
      label: serviceNameMap.get(String(slug)) || String(slug),
    }));
    if (selectedServices.length > 0) {
      consumedKeys.add('gekozenDiensten');
      consumedKeys.add('diensten');
    }

    // Build structured key-value cards based on submission type
    const detailItems: { label: string; value: string; icon?: React.ReactNode }[] =
      [];

    if (selectedSubmission.type === 'quote') {
      if (p.locatie) {
        detailItems.push({
          label: formatFieldLabel('locatie'),
          value: String(p.locatie),
          icon: <MapPin className="w-4 h-4 text-atlas-orange" />,
        });
        consumedKeys.add('locatie');
      }
      if (p.uitvoerdatum || p.startDatum || p.startdatum) {
        const rawDate = String(p.uitvoerdatum || p.startDatum || p.startdatum);
        const endDate = p.meerdaagseInzet && p.einddatum ? ` → ${String(p.einddatum)}` : '';
        detailItems.push({
          label: formatFieldLabel('uitvoerdatum'),
          value: `${rawDate}${endDate}`,
          icon: <Calendar className="w-4 h-4 text-atlas-orange" />,
        });
        consumedKeys.add('uitvoerdatum');
        consumedKeys.add('startDatum');
        consumedKeys.add('startdatum');
        consumedKeys.add('einddatum');
      }
      if (p.begintijd || p.eindtijd) {
        detailItems.push({
          label: tx('Werktijden', 'Working hours'),
          value: `${String(p.begintijd || '—')} – ${String(p.eindtijd || '—')}`,
          icon: <Clock className="w-4 h-4 text-atlas-orange" />,
        });
        consumedKeys.add('begintijd');
        consumedKeys.add('eindtijd');
      }
      if (typeof p.meerdaagseInzet === 'boolean') {
        detailItems.push({
          label: formatFieldLabel('meerdaagseInzet'),
          value: p.meerdaagseInzet ? tx('Ja', 'Yes') : tx('Nee', 'No'),
        });
        consumedKeys.add('meerdaagseInzet');
      }
      if (p.aantalVerkeersregelaars) {
        detailItems.push({
          label: formatFieldLabel('aantalVerkeersregelaars'),
          value: String(p.aantalVerkeersregelaars),
          icon: <Users className="w-4 h-4 text-atlas-orange" />,
        });
        consumedKeys.add('aantalVerkeersregelaars');
      }
      if (p.soortWerkzaamheden) {
        detailItems.push({
          label: formatFieldLabel('soortWerkzaamheden'),
          value: String(p.soortWerkzaamheden),
          icon: <Briefcase className="w-4 h-4 text-atlas-orange" />,
        });
        consumedKeys.add('soortWerkzaamheden');
      }
    } else if (selectedSubmission.type === 'application') {
      if (p.vacature) {
        detailItems.push({
          label: formatFieldLabel('vacature'),
          value: String(p.vacature),
          icon: <Briefcase className="w-4 h-4 text-atlas-orange" />,
        });
        consumedKeys.add('vacature');
      }
      if (p.woonplaats) {
        detailItems.push({
          label: formatFieldLabel('woonplaats'),
          value: String(p.woonplaats),
          icon: <MapPin className="w-4 h-4 text-atlas-orange" />,
        });
        consumedKeys.add('woonplaats');
      }
      if (p.ervaringAlsVerkeersregelaar || p.ervaring) {
        detailItems.push({
          label: formatFieldLabel('ervaringAlsVerkeersregelaar'),
          value: String(p.ervaringAlsVerkeersregelaar || p.ervaring),
        });
        consumedKeys.add('ervaringAlsVerkeersregelaar');
        consumedKeys.add('ervaring');
      }
      if (p.beschikbaarheid) {
        detailItems.push({
          label: formatFieldLabel('beschikbaarheid'),
          value: String(p.beschikbaarheid),
          icon: <Clock className="w-4 h-4 text-atlas-orange" />,
        });
        consumedKeys.add('beschikbaarheid');
      }
      if (p.rijbewijs) {
        detailItems.push({
          label: formatFieldLabel('rijbewijs'),
          value: String(p.rijbewijs),
        });
        consumedKeys.add('rijbewijs');
      }
    } else if (selectedSubmission.type === 'contact') {
      if (p.onderwerp) {
        detailItems.push({
          label: formatFieldLabel('onderwerp'),
          value: String(p.onderwerp),
        });
        consumedKeys.add('onderwerp');
      }
    }

    // Long-form text blocks (Message / Remarks / Motivation)
    const longTextBlocks: { label: string; text: string }[] = [];
    for (const textKey of ['bericht', 'opmerkingen', 'toelichting', 'motivatie']) {
      const val = p[textKey];
      if (typeof val === 'string' && val.trim()) {
        longTextBlocks.push({
          label: formatFieldLabel(textKey),
          text: val.trim(),
        });
        consumedKeys.add(textKey);
      }
    }

    // Any remaining unconsumed payload fields
    for (const [key, val] of Object.entries(p)) {
      if (consumedKeys.has(key)) continue;
      if (val === undefined || val === null || val === '') continue;
      detailItems.push({
        label: formatFieldLabel(key),
        value: formatPrimitiveValue(val),
      });
    }

    return {
      company,
      selectedServices,
      detailItems,
      longTextBlocks,
      attachments,
    };
  })();

  const filterTabs = [
    { key: 'all' as const, label: t.submissions.filterAllTypes },
    { key: 'quote' as const, label: t.submissions.filterQuotes },
    { key: 'application' as const, label: t.submissions.filterApplications },
    ...(hasCourseSubmissions
      ? [{ key: 'course' as const, label: t.submissions.filterCourses }]
      : []),
    { key: 'contact' as const, label: t.submissions.filterContact },
  ];

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.15em] text-atlas-orange">
              {t.submissions.eyebrow}
            </p>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-atlas-black">
              {t.submissions.title} ({submissions.length})
            </h1>
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 bg-white hover:bg-neutral-50 text-atlas-black border border-neutral-300 font-bold text-xs sm:text-sm px-4 py-2.5 rounded-xl transition-colors cursor-pointer self-start sm:self-auto"
          >
            <Download className="w-4 h-4 text-atlas-orange" />
            <span>{t.submissions.exportCsv}</span>
          </button>
        </div>

        {/* Filters */}
        <div className="bg-white rounded-2xl border border-neutral-200 p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {filterTabs.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setTypeFilter(tab.key)}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer ${
                  typeFilter === tab.key
                    ? 'bg-atlas-orange text-white'
                    : 'bg-atlas-grey text-neutral-600 hover:text-atlas-black'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-neutral-500">
              {t.submissions.statusLabel}
            </span>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | SubmissionStatus)
              }
              className="rounded-xl border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-atlas-black focus:border-atlas-orange focus:outline-none"
            >
              <option value="all">{t.submissions.filterAllStatuses}</option>
              <option value="new">{t.submissions.statusNew}</option>
              <option value="in_progress">{t.submissions.statusInProgress}</option>
              <option value="handled">{t.submissions.statusHandled}</option>
            </select>
          </div>
        </div>

        {/* Submissions List */}
        <div className="bg-white rounded-2xl border border-neutral-200 divide-y divide-neutral-200 overflow-hidden">
          {filtered.length === 0 ? (
            <div className="p-12 text-center text-sm text-neutral-500">
              {t.submissions.emptyState}
            </div>
          ) : (
            filtered.map((sub) => {
              const subLang = getSubmissionLang(sub);
              const { attachments } = extractAttachments(sub.payload, isEn);
              const summary = getRowSummary(sub);
              return (
                <div
                  key={sub.id}
                  onClick={() => openSubmissionModal(sub)}
                  className="p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 hover:bg-atlas-grey/40 transition-colors cursor-pointer"
                >
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-extrabold uppercase bg-atlas-orange-soft text-atlas-orange px-2.5 py-0.5 rounded">
                        {typeBadgeLabels[sub.type] || sub.type}
                      </span>

                      <span
                        className={`text-[11px] font-bold px-2.5 py-0.5 rounded ${
                          sub.status === 'new'
                            ? 'bg-amber-50 text-amber-700 border border-amber-200'
                            : sub.status === 'in_progress'
                            ? 'bg-blue-50 text-blue-700 border border-blue-200'
                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        }`}
                      >
                        {statusLabels[sub.status]}
                      </span>

                      <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 border border-neutral-200">
                        <Globe className="w-3 h-3 text-atlas-orange" />
                        {subLang}
                      </span>

                      {attachments.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-atlas-black/5 text-atlas-black border border-neutral-200">
                          <Paperclip className="w-3 h-3 text-atlas-orange" />
                          <span>
                            {attachments.length}{' '}
                            {attachments.length === 1
                              ? tx('bijlage', 'attachment')
                              : tx('bijlagen', 'attachments')}
                          </span>
                        </span>
                      )}

                      <span className="inline-flex items-center gap-1 text-xs text-neutral-400">
                        <Calendar className="w-3.5 h-3.5" />
                        {new Date(sub.createdAt).toLocaleString(dateLocale, {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
                      </span>
                    </div>

                    <h3 className="text-base font-extrabold text-atlas-black truncate">
                      {sub.name}
                    </h3>

                    <p className="text-xs text-neutral-600 truncate">
                      {sub.email} {sub.phone ? `· ${sub.phone}` : ''}
                    </p>

                    {summary && (
                      <p className="text-xs text-neutral-500 truncate">
                        {summary}
                      </p>
                    )}
                  </div>

                  <div
                    className="flex flex-wrap items-center gap-2 shrink-0"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <select
                      value={sub.status}
                      onChange={(e) =>
                        updateSubmissionStatus(
                          sub.id,
                          e.target.value as SubmissionStatus
                        )
                      }
                      className="rounded-lg border border-neutral-300 bg-white px-2.5 py-1.5 text-xs font-bold text-atlas-black focus:border-atlas-orange focus:outline-none"
                    >
                      <option value="new">{t.submissions.statusNew}</option>
                      <option value="in_progress">
                        {t.submissions.statusInProgress}
                      </option>
                      <option value="handled">
                        {t.submissions.statusHandled}
                      </option>
                    </select>

                    <button
                      type="button"
                      onClick={() => openSubmissionModal(sub)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-atlas-black hover:bg-neutral-800 text-white text-xs font-bold cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5 text-atlas-orange" />
                      <span>{t.submissions.viewDetails}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSubmissionToDelete(sub)}
                      aria-label={t.common.delete}
                      className="p-2 rounded-lg border border-neutral-200 text-red-600 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* FULL CENTERED SUBMISSION DETAIL MODAL */}
      {selectedSubmission && modalDetails && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="submission-modal-title"
          onClick={closeSubmissionModal}
          className="fixed inset-0 z-50 bg-atlas-black/65 backdrop-blur-xs flex items-center justify-center p-4 sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white w-full max-w-3xl max-h-[90vh] rounded-2xl shadow-2xl border border-neutral-200 flex flex-col overflow-hidden"
          >
            {/* Modal Header */}
            <div className="px-6 py-5 border-b border-neutral-200 bg-white flex items-start justify-between gap-4 shrink-0">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-extrabold uppercase bg-atlas-orange-soft text-atlas-orange px-2.5 py-0.5 rounded">
                    {typeBadgeLabels[selectedSubmission.type]}
                  </span>
                  <span
                    className={`text-[11px] font-bold px-2.5 py-0.5 rounded ${
                      selectedSubmission.status === 'new'
                        ? 'bg-amber-50 text-amber-700 border border-amber-200'
                        : selectedSubmission.status === 'in_progress'
                        ? 'bg-blue-50 text-blue-700 border border-blue-200'
                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                    }`}
                  >
                    {statusLabels[selectedSubmission.status]}
                  </span>
                  <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-neutral-100 text-neutral-600 border border-neutral-200">
                    <Globe className="w-3 h-3 text-atlas-orange" />
                    {getSubmissionLang(selectedSubmission)}
                  </span>
                  {modalDetails.attachments.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded bg-atlas-black/5 text-atlas-black border border-neutral-200">
                      <Paperclip className="w-3 h-3 text-atlas-orange" />
                      <span>
                        {modalDetails.attachments.length}{' '}
                        {modalDetails.attachments.length === 1
                          ? tx('bijlage', 'attachment')
                          : tx('bijlagen', 'attachments')}
                      </span>
                    </span>
                  )}
                </div>

                <h2
                  id="submission-modal-title"
                  className="text-xl sm:text-2xl font-extrabold text-atlas-black tracking-tight"
                >
                  {selectedSubmission.name}
                </h2>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
                  {modalDetails.company && (
                    <span className="inline-flex items-center gap-1.5 font-semibold text-atlas-ink">
                      <Building2 className="w-3.5 h-3.5 text-atlas-orange" />
                      {modalDetails.company}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-neutral-400" />
                    {t.submissions.drawerReceivedOn}:{' '}
                    <strong className="font-semibold text-neutral-700">
                      {new Date(selectedSubmission.createdAt).toLocaleString(
                        dateLocale,
                        { dateStyle: 'long', timeStyle: 'short' }
                      )}
                    </strong>
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={closeSubmissionModal}
                aria-label={t.common.close}
                className="p-2 rounded-xl text-neutral-400 hover:text-atlas-black hover:bg-neutral-100 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Organized Content */}
            <div className="p-6 overflow-y-auto flex-1 space-y-6 bg-atlas-grey/25">
              {/* Section 1: Contact Information */}
              <section className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-neutral-500">
                    {tx('Contactgegevens', 'Contact Details')}
                  </h3>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={formatMailHref(selectedSubmission.email)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-atlas-orange text-white hover:bg-atlas-orange-dark text-xs font-bold transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>{tx('Beantwoorden', 'Reply via Email')}</span>
                    </a>
                    {selectedSubmission.phone && (
                      <a
                        href={formatPhoneHref(selectedSubmission.phone)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-atlas-grey hover:bg-neutral-200 text-atlas-black text-xs font-bold transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5 text-atlas-orange" />
                        <span>{tx('Bellen', 'Call')}</span>
                      </a>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-1">
                  <div className="bg-atlas-grey/50 rounded-xl p-3.5 border border-neutral-200/70">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                      {t.submissions.drawerEmail}
                    </span>
                    <a
                      href={formatMailHref(selectedSubmission.email)}
                      className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-atlas-orange hover:underline break-all"
                    >
                      <Mail className="w-3.5 h-3.5 shrink-0" />
                      <span>{selectedSubmission.email}</span>
                    </a>
                  </div>

                  <div className="bg-atlas-grey/50 rounded-xl p-3.5 border border-neutral-200/70">
                    <span className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                      {t.submissions.drawerPhone}
                    </span>
                    {selectedSubmission.phone ? (
                      <a
                        href={formatPhoneHref(selectedSubmission.phone)}
                        className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-atlas-black hover:text-atlas-orange"
                      >
                        <Phone className="w-3.5 h-3.5 text-atlas-orange shrink-0" />
                        <span>{selectedSubmission.phone}</span>
                      </a>
                    ) : (
                      <span className="mt-1 block text-sm text-neutral-400">—</span>
                    )}
                  </div>

                  {modalDetails.company && (
                    <div className="bg-atlas-grey/50 rounded-xl p-3.5 border border-neutral-200/70">
                      <span className="block text-[11px] font-bold uppercase tracking-wider text-neutral-500">
                        {tx('Bedrijf / organisatie', 'Company / organization')}
                      </span>
                      <span className="mt-1 inline-flex items-center gap-1.5 text-sm font-bold text-atlas-black">
                        <Building2 className="w-3.5 h-3.5 text-atlas-orange shrink-0" />
                        <span>{modalDetails.company}</span>
                      </span>
                    </div>
                  )}
                </div>
              </section>

              {/* Section 2: Requested Services (Quotes) */}
              {modalDetails.selectedServices.length > 0 && (
                <section className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-3">
                  <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-neutral-500">
                    {tx('Gekozen diensten', 'Requested Services')}
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {modalDetails.selectedServices.map((srv) => (
                      <span
                        key={srv.slug}
                        className="inline-flex items-center px-3 py-1.5 rounded-xl bg-atlas-orange-soft text-atlas-orange text-xs font-extrabold border border-atlas-orange/20"
                      >
                        {srv.label}
                      </span>
                    ))}
                  </div>
                </section>
              )}

              {/* Section 3: Organized Submission Details Grid */}
              {modalDetails.detailItems.length > 0 && (
                <section className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-3.5">
                  <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-neutral-500">
                    {t.submissions.drawerPayloadTitle}
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {modalDetails.detailItems.map((item, idx) => (
                      <div
                        key={`${item.label}-${idx}`}
                        className="bg-atlas-grey/45 rounded-xl p-3.5 border border-neutral-200/70 space-y-1"
                      >
                        <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-500 flex items-center gap-1.5">
                          {item.icon}
                          <span>{item.label}</span>
                        </span>
                        <p className="text-sm font-bold text-atlas-black break-words">
                          {item.value}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Section 4: Message / Notes / Motivation */}
              {modalDetails.longTextBlocks.length > 0 && (
                <section className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-4">
                  {modalDetails.longTextBlocks.map((block) => (
                    <div key={block.label} className="space-y-2">
                      <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-neutral-500 flex items-center gap-1.5">
                        <MessageSquare className="w-3.5 h-3.5 text-atlas-orange" />
                        <span>{block.label}</span>
                      </h3>
                      <div className="bg-atlas-grey/45 rounded-xl p-4 border border-neutral-200/70 text-sm text-atlas-black leading-relaxed whitespace-pre-wrap">
                        {block.text}
                      </div>
                    </div>
                  ))}
                </section>
              )}

              {/* Section 5: Attachments */}
              {(modalDetails.attachments.length > 0 ||
                selectedSubmission.type === 'application') && (
                <section className="bg-white rounded-2xl border border-neutral-200 p-5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-extrabold uppercase tracking-[0.14em] text-neutral-500 flex items-center gap-1.5">
                      <Paperclip className="w-3.5 h-3.5 text-atlas-orange" />
                      <span>
                        {tx('Bijlagen', 'Attachments')} (
                        {modalDetails.attachments.length})
                      </span>
                    </h3>
                  </div>

                  {modalDetails.attachments.length === 0 ? (
                    <p className="text-xs text-neutral-500 bg-atlas-grey/40 rounded-xl px-4 py-3 border border-neutral-200/70">
                      {tx(
                        'Er is geen CV of bijlage meegestuurd bij deze inzending.',
                        'No CV or attachment was uploaded with this submission.'
                      )}
                    </p>
                  ) : (
                    <div className="space-y-3">
                      {modalDetails.attachments.map((att) => {
                        const fileHref = att.dataUrl || att.url;
                        const canPreviewPdf = isPreviewablePdf(att);
                        const canPreviewImg = isPreviewableImage(att);
                        const canPreview = canPreviewPdf || canPreviewImg;
                        const isPreviewOpen = previewAttachmentId === att.id;
                        const ext = getFileExtension(att.name, att.mimeType);
                        const sizeStr = formatFileSize(att.sizeBytes);

                        return (
                          <div
                            key={att.id}
                            className="rounded-xl border border-neutral-200 bg-atlas-grey/35 overflow-hidden"
                          >
                            <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                              <div className="flex items-center gap-3 min-w-0">
                                <div className="w-11 h-11 rounded-xl bg-atlas-orange-soft text-atlas-orange flex items-center justify-center shrink-0 border border-atlas-orange/20">
                                  {canPreviewImg ? (
                                    <ImageIcon className="w-5 h-5" />
                                  ) : ext === 'PDF' ||
                                    ext === 'DOC' ||
                                    ext === 'DOCX' ? (
                                    <FileText className="w-5 h-5" />
                                  ) : (
                                    <FileIcon className="w-5 h-5" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <div className="flex items-center gap-2">
                                    <span className="text-[10px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-atlas-black text-white">
                                      {ext}
                                    </span>
                                    <span className="text-xs font-bold text-neutral-500">
                                      {att.fieldLabel}
                                    </span>
                                  </div>
                                  <p className="text-sm font-extrabold text-atlas-black truncate mt-0.5">
                                    {att.name}
                                  </p>
                                  {sizeStr && (
                                    <p className="text-xs text-neutral-500">
                                      {sizeStr}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex flex-wrap items-center gap-2 shrink-0">
                                {fileHref ? (
                                  <>
                                    {canPreview && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setPreviewAttachmentId(
                                            isPreviewOpen ? null : att.id
                                          )
                                        }
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-300 text-atlas-black text-xs font-bold transition-colors cursor-pointer"
                                      >
                                        <Eye className="w-3.5 h-3.5 text-atlas-orange" />
                                        <span>
                                          {isPreviewOpen
                                            ? tx('Verberg voorbeeld', 'Hide preview')
                                            : tx('Voorbeeld', 'Preview')}
                                        </span>
                                      </button>
                                    )}

                                    {att.url && (
                                      <a
                                        href={att.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white hover:bg-neutral-50 border border-neutral-300 text-atlas-black text-xs font-bold transition-colors"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5 text-atlas-orange" />
                                        <span>{tx('Openen', 'Open')}</span>
                                      </a>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleDownloadAttachment(att)
                                      }
                                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-atlas-orange hover:bg-atlas-orange-dark text-white text-xs font-bold transition-colors cursor-pointer"
                                    >
                                      <Download className="w-3.5 h-3.5" />
                                      <span>{tx('Downloaden', 'Download')}</span>
                                    </button>
                                  </>
                                ) : (
                                  <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
                                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                                    <span>
                                      {tx(
                                        'Alleen bestandsnaam opgeslagen (oudere inzending)',
                                        'Filename only (older submission)'
                                      )}
                                    </span>
                                  </span>
                                )}
                              </div>
                            </div>

                            {isPreviewOpen && fileHref && (
                              <div className="border-t border-neutral-200 bg-white p-3">
                                {canPreviewImg ? (
                                  <img
                                    src={fileHref}
                                    alt={att.name}
                                    className="max-h-[420px] w-auto mx-auto rounded-lg border border-neutral-200 object-contain"
                                  />
                                ) : canPreviewPdf ? (
                                  <iframe
                                    src={fileHref}
                                    title={att.name}
                                    className="w-full h-[460px] rounded-lg border border-neutral-200 bg-neutral-50"
                                  />
                                ) : null}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}
            </div>

            {/* Sticky Modal Footer */}
            <div className="px-6 py-4 border-t border-neutral-200 bg-white flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2.5">
                <select
                  value={selectedSubmission.status}
                  onChange={(e) => {
                    const nextStatus = e.target.value as SubmissionStatus;
                    updateSubmissionStatus(selectedSubmission.id, nextStatus);
                    setSelectedSubmission({
                      ...selectedSubmission,
                      status: nextStatus,
                    });
                  }}
                  className="rounded-xl border border-neutral-300 bg-white px-3 py-2 text-xs font-bold text-atlas-black focus:border-atlas-orange focus:outline-none"
                >
                  <option value="new">
                    {t.submissions.statusLabel} {t.submissions.statusNew}
                  </option>
                  <option value="in_progress">
                    {t.submissions.statusLabel} {t.submissions.statusInProgress}
                  </option>
                  <option value="handled">
                    {t.submissions.statusLabel} {t.submissions.statusHandled}
                  </option>
                </select>

                <button
                  type="button"
                  onClick={() => setSubmissionToDelete(selectedSubmission)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.common.delete}</span>
                </button>
              </div>

              <button
                type="button"
                onClick={closeSubmissionModal}
                className="px-5 py-2.5 rounded-xl bg-atlas-black hover:bg-neutral-800 text-white text-xs font-bold transition-colors cursor-pointer"
              >
                {t.common.close}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(submissionToDelete)}
        title={t.submissions.deleteTitle}
        description={`${t.submissions.deleteDescPrefix} "${submissionToDelete?.name}" ${t.submissions.deleteDescSuffix}`}
        onCancel={() => setSubmissionToDelete(null)}
        onConfirm={async () => {
          if (submissionToDelete) {
            const deletedId = submissionToDelete.id;
            await deleteSubmission(deletedId);
            setSubmissionToDelete(null);
            if (selectedSubmission?.id === deletedId) {
              closeSubmissionModal();
            }
          }
        }}
      />
    </AdminShell>
  );
}
