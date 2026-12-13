import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

export const dynamic = 'force-dynamic';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_EXTENSIONS = /\.(pdf|doc|docx|png|jpe?g|webp)$/i;

function normalizeSupabaseUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || trimmed.includes('MY_')) return '';
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get('file');

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: 'Geen geldig bestand ontvangen.' },
        { status: 400 }
      );
    }

    if (!ALLOWED_EXTENSIONS.test(file.name)) {
      return NextResponse.json(
        { error: 'Bestandstype niet ondersteund. Gebruik PDF, DOC, DOCX of een afbeelding.' },
        { status: 400 }
      );
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      return NextResponse.json(
        { error: 'Bestand is groter dan 5 MB.' },
        { status: 400 }
      );
    }

    const rawUrl =
      process.env.NEXT_PUBLIC_SUPABASE_URL ||
      process.env.VITE_SUPABASE_URL ||
      '';
    const rawServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const supabaseUrl = normalizeSupabaseUrl(rawUrl);
    const serviceRoleKey = rawServiceKey.trim().includes('MY_')
      ? ''
      : rawServiceKey.trim();

    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ uploaded: false });
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `submissions/${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 7)}-${safeName}`;

    const arrayBuffer = await file.arrayBuffer();
    const { error: uploadErr } = await adminClient.storage
      .from('atlas-media')
      .upload(storagePath, Buffer.from(arrayBuffer), {
        contentType: file.type || 'application/octet-stream',
        upsert: false,
      });

    if (uploadErr) {
      return NextResponse.json({ uploaded: false, reason: uploadErr.message });
    }

    const { data: publicUrlData } = adminClient.storage
      .from('atlas-media')
      .getPublicUrl(storagePath);

    return NextResponse.json({
      uploaded: true,
      url: publicUrlData.publicUrl,
      storagePath,
      name: file.name,
      sizeBytes: file.size,
      type: file.type || 'application/octet-stream',
    });
  } catch (err) {
    return NextResponse.json(
      {
        uploaded: false,
        reason: err instanceof Error ? err.message : 'Upload error',
      },
      { status: 200 }
    );
  }
}
