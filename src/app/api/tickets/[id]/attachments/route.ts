import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import crypto from 'crypto';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { put, del } from '@vercel/blob';
import { hasPermission, isAdmin, isManager } from '@/lib/auth-utils';
import { checkActionRateLimit } from '@/lib/rate-limit';
import { uuidField } from '@/lib/schemas';
import type { UserRole } from '@prisma/client';

const MAX_SIZE = 10 * 1024 * 1024; // 10MB

function hasControlCharacters(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}
const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
];

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!hasPermission(session.user.role as UserRole, 'canEditTickets')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const resolvedParams = await params;
    const parsedTicketId = uuidField('Invalid ticket ID').safeParse(resolvedParams.id);
    if (!parsedTicketId.success) {
      return NextResponse.json({ error: 'Invalid ticket ID' }, { status: 400 });
    }
    const ticketId = parsedTicketId.data;

    const rateLimit = await checkActionRateLimit(
      `${session.user.tenantId}:${session.user.id}`,
      'ticket-attachments',
      20,
      60
    );
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many requests' },
        {
          status: 429,
          headers: rateLimit.retryAfter
            ? { 'Retry-After': String(rateLimit.retryAfter) }
            : undefined,
        }
      );
    }

    // Verify ticket exists and belongs to the current tenant before accepting file upload
    const tenantDb = getTenantPrisma(session.user.tenantId, session.user.id);
    const ticket = await tenantDb.ticket.findFirst({
      where: { id: ticketId },
      select: { id: true, assignedToId: true },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    if (session.user.role === 'TECHNICIAN' && ticket.assignedToId !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const formData = await request.formData();
    const rawFile = formData.get('file');

    if (!rawFile || typeof rawFile === 'string') {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }
    const file = rawFile as File;

    // Validation
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: 'File size exceeds 10MB limit' }, { status: 400 });
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json({ error: 'File type not supported' }, { status: 400 });
    }

    // Filename sanitization & path traversal protection
    const baseName = file.name.split(/[/\\]/).pop() ?? '';
    if (
      !baseName ||
      baseName === '.' ||
      baseName === '..' ||
      baseName.includes('..') ||
      file.name.includes('..') ||
      hasControlCharacters(file.name) ||
      hasControlCharacters(baseName)
    ) {
      return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
    }

    const safeFilename = baseName.replace(/[^a-zA-Z0-9._-]/g, '_');
    if (
      !safeFilename ||
      safeFilename === '.' ||
      safeFilename === '..' ||
      safeFilename.includes('..')
    ) {
      return NextResponse.json({ error: 'Invalid filename' }, { status: 400 });
    }

    // Magic Number / content validation
    const buffer = await file.arrayBuffer();
    const rawBytes = new Uint8Array(buffer);
    const bytes = rawBytes.subarray(0, 4);
    const hex = Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');

    let isValidMagic = false;
    if (file.type === 'text/plain') {
      if (rawBytes.length === 0 || rawBytes.includes(0)) {
        isValidMagic = false;
      } else {
        try {
          new TextDecoder('utf-8', { fatal: true }).decode(rawBytes);
          isValidMagic = true;
        } catch {
          isValidMagic = false;
        }
      }
    } else if (file.type === 'image/webp') {
      const webpBytes = rawBytes.subarray(8, 12);
      const webpStr = Array.from(webpBytes).map((b) => String.fromCharCode(b)).join('');
      if (hex.startsWith('52494646') && webpStr === 'WEBP') { // 52494646 = RIFF
        isValidMagic = true;
      }
    } else {
      const MAGIC = {
        'image/jpeg': ['ffd8ff'],
        'image/png': ['89504e47'],
        'application/pdf': ['25504446'],
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['504b0304', '504b0506', '504b0708'],
        'application/msword': ['d0cf11e0'],
      };
      const expected = MAGIC[file.type as keyof typeof MAGIC];
      if (expected && expected.some((magic) => hex.startsWith(magic))) {
        isValidMagic = true;
      }
    }

    if (!isValidMagic) {
      return NextResponse.json({ error: 'Invalid file content (Magic number mismatch)' }, { status: 400 });
    }

    // Upload to Vercel Blob or dev-only fallback
    const storageKey = `tickets/${session.user.tenantId}/${ticketId}/${crypto.randomUUID()}-${safeFilename}`;
    let blobUrl = '';
    if (process.env['BLOB_READ_WRITE_TOKEN']) {
      const blob = await put(storageKey, file, {
        access: 'public',
        addRandomSuffix: true,
        token: process.env['BLOB_READ_WRITE_TOKEN'],
      });
      blobUrl = blob.url;
    } else if (process.env.NODE_ENV === 'production') {
      return NextResponse.json(
        { error: 'File storage service is not configured' },
        { status: 503 }
      );
    } else {
      // Dev/test fallback when Vercel Blob is not configured
      const base64 = Buffer.from(buffer).toString('base64');
      blobUrl = `data:${file.type};base64,${base64}`;
    }

    // Save to DB (stores real storage URL for server-side proxy & cleanup)
    const attachment = await tenantDb.ticketAttachment.create({
      data: {
        ticketId,
        filename: safeFilename,
        originalName: baseName,
        mimeType: file.type,
        size: file.size,
        url: blobUrl,
        uploadedById: session.user.id,
      },
      include: {
        uploadedBy: {
          select: { name: true, email: true },
        },
      },
    });

    // Never leak raw Vercel Blob or data: URLs to clients
    return NextResponse.json({
      ...attachment,
      url: `/api/tickets/${ticketId}/attachments/${attachment.id}`,
    });
  } catch (error) {
    console.error('Upload error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!hasPermission(session.user.role as UserRole, 'canEditTickets')) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const resolvedParams = await params;
    const parsedTicketId = uuidField('Invalid ticket ID').safeParse(resolvedParams.id);
    if (!parsedTicketId.success) {
      return NextResponse.json({ error: 'Invalid ticket ID' }, { status: 400 });
    }
    const ticketId = parsedTicketId.data;

    const rateLimit = await checkActionRateLimit(
      `${session.user.tenantId}:${session.user.id}`,
      'ticket-attachments-delete',
      20,
      60
    );
    if (!rateLimit.success) {
      return NextResponse.json(
        { error: 'Too many requests' },
        {
          status: 429,
          headers: rateLimit.retryAfter
            ? { 'Retry-After': String(rateLimit.retryAfter) }
            : undefined,
        }
      );
    }

    const queryAttachmentId = request.nextUrl?.searchParams?.get('attachmentId');
    let bodyAttachmentId: unknown;
    if (!queryAttachmentId) {
      const body = await request.json().catch(() => ({}));
      bodyAttachmentId = body?.attachmentId;
    }

    const rawAttachmentId = queryAttachmentId ?? bodyAttachmentId;
    const parsedAttachmentId = uuidField('Invalid attachment ID').safeParse(rawAttachmentId);
    if (!parsedAttachmentId.success) {
      return NextResponse.json({ error: 'Invalid attachment ID' }, { status: 400 });
    }
    const attachmentId = parsedAttachmentId.data;

    const tenantDb = getTenantPrisma(session.user.tenantId, session.user.id);

    // Verify tenant, ticket binding, assignment, and ownership
    const attachment = await tenantDb.ticketAttachment.findFirst({
      where: { id: attachmentId, ticketId },
      include: {
        ticket: {
          select: { tenantId: true, assignedToId: true },
        },
      },
    });

    if (!attachment || attachment.ticket.tenantId !== session.user.tenantId) {
      return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
    }

    if (
      session.user.role === 'TECHNICIAN' &&
      attachment.ticket.assignedToId !== session.user.id
    ) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const userRole = session.user.role as UserRole;
    const canDeleteAny = isAdmin(userRole) || isManager(userRole);
    if (!canDeleteAny && attachment.uploadedById !== session.user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Delete from Blob
    if (
      attachment.url &&
      !attachment.url.startsWith('data:') &&
      process.env['BLOB_READ_WRITE_TOKEN']
    ) {
      try {
        await del(attachment.url, {
          token: process.env['BLOB_READ_WRITE_TOKEN'],
        });
      } catch (blobError) {
        console.error('Blob delete error:', blobError);
        // Continue to delete from DB even if blob fails (avoid zombie records)
      }
    }

    // Delete from DB
    await tenantDb.ticketAttachment.delete({
      where: { id: attachmentId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Delete error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
