import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { uuidField } from '@/lib/schemas';

const ALLOWED_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'text/plain',
]);

const SAFE_RASTER_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; attachmentId: string }> }
) {
  try {
    const session = await auth();
    if (!session?.user?.tenantId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const resolvedParams = await params;
    const parsedTicketId = uuidField('Invalid ticket ID').safeParse(resolvedParams.id);
    const parsedAttachmentId = uuidField('Invalid attachment ID').safeParse(
      resolvedParams.attachmentId
    );

    if (!parsedTicketId.success || !parsedAttachmentId.success) {
      return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 });
    }

    const ticketId = parsedTicketId.data;
    const attachmentId = parsedAttachmentId.data;

    const tenantDb = getTenantPrisma(session.user.tenantId, session.user.id);
    const attachment = await tenantDb.ticketAttachment.findFirst({
      where: { id: attachmentId, ticketId },
      include: {
        ticket: {
          select: {
            tenantId: true,
            assignedToId: true,
          },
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

    const contentType = ALLOWED_TYPES.has(attachment.mimeType)
      ? attachment.mimeType
      : 'application/octet-stream';
    const isSafeRasterImage = SAFE_RASTER_IMAGE_TYPES.has(contentType);
    const inlineParam = request.nextUrl?.searchParams?.get('inline');
    const wantsInline = inlineParam === '1' || inlineParam === 'true';
    const disposition = isSafeRasterImage && wantsInline ? 'inline' : 'attachment';
    const safeDownloadName = (
      attachment.originalName ||
      attachment.filename ||
      'attachment'
    ).replace(/[^a-zA-Z0-9._-]/g, '_');

    const responseHeaders: Record<string, string> = {
      'Content-Type': contentType,
      'Content-Disposition': `${disposition}; filename="${safeDownloadName}"`,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'private, no-store',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    };

    if (attachment.url.startsWith('data:')) {
      const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(attachment.url);
      if (!match || !match[2]) {
        return NextResponse.json({ error: 'Invalid attachment payload' }, { status: 500 });
      }
      const buffer = Buffer.from(match[2], 'base64');
      return new NextResponse(buffer, {
        status: 200,
        headers: responseHeaders,
      });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(attachment.url);
    } catch {
      return NextResponse.json({ error: 'Invalid attachment URL' }, { status: 400 });
    }

    if (
      parsedUrl.protocol !== 'https:' ||
      !parsedUrl.hostname.endsWith('.public.blob.vercel-storage.com')
    ) {
      return NextResponse.json({ error: 'Forbidden storage origin' }, { status: 403 });
    }

    const upstream = await fetch(parsedUrl.toString(), { cache: 'no-store' });
    if (!upstream.ok) {
      return NextResponse.json(
        { error: 'Failed to retrieve attachment' },
        { status: upstream.status === 404 ? 404 : 502 }
      );
    }

    const body = upstream.body ?? (await upstream.arrayBuffer());
    return new NextResponse(body, {
      status: 200,
      headers: responseHeaders,
    });
  } catch (error) {
    console.error('Attachment proxy error:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
