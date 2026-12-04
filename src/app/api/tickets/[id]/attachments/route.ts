import 'server-only';

import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { put, del } from '@vercel/blob';
import { hasPermission } from '@/lib/auth-utils';
import type { UserRole } from '@prisma/client';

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
    const ticketId = resolvedParams.id;

    // Verify ticket exists and belongs to the current tenant before accepting file upload
    const tenantDb = getTenantPrisma(session.user.tenantId, session.user.id);
    const ticket = await tenantDb.ticket.findFirst({
      where: { id: ticketId },
      select: { id: true },
    });

    if (!ticket) {
      return NextResponse.json({ error: 'Ticket not found' }, { status: 404 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // Validation
    const MAX_SIZE = 10 * 1024 * 1024; // 10MB
    const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf', 'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'text/plain'];

    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: 'File size exceeds 10MB limit' }, { status: 400 });
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
         return NextResponse.json({ error: 'File type not supported' }, { status: 400 });
    }

    // Magic Number validation
    const buffer = await file.arrayBuffer();
    const bytes = new Uint8Array(buffer).subarray(0, 4);
    const hex = Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');

    let isValidMagic = false;
    if (file.type === 'text/plain') {
        isValidMagic = true;
    } else if (file.type === 'image/webp') {
        const webpBytes = new Uint8Array(buffer).subarray(8, 12);
        const webpStr = Array.from(webpBytes).map(b => String.fromCharCode(b)).join('');
        if (hex.startsWith('52494646') && webpStr === 'WEBP') { // 52494646 = RIFF
            isValidMagic = true;
        }
    } else {
        const MAGIC = {
            'image/jpeg': ['ffd8ff'],
            'image/png': ['89504e47'],
            'application/pdf': ['25504446'],
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['504b0304', '504b0506', '504b0708'],
            'application/msword': ['d0cf11e0']
        };
        const expected = MAGIC[file.type as keyof typeof MAGIC];
        if (expected && expected.some(magic => hex.startsWith(magic))) {
            isValidMagic = true;
        }
    }

    if (!isValidMagic) {
        return NextResponse.json({ error: 'Invalid file content (Magic number mismatch)' }, { status: 400 });
    }

    // Upload to Vercel Blob or dev-only fallback
    const safeFilename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    let blobUrl = '';
    if (process.env['BLOB_READ_WRITE_TOKEN']) {
      const blob = await put(`tickets/${session.user.tenantId}/${ticketId}/${safeFilename}`, file, {
        access: 'public',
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

    // Save to DB
    const attachment = await tenantDb.ticketAttachment.create({
      data: {
        ticketId,
        filename: safeFilename,
        originalName: file.name,
        mimeType: file.type,
        size: file.size,
        url: blobUrl,
        uploadedById: session.user.id,
      },
      include: {
        uploadedBy: {
          select: { name: true, email: true }
        }
      }
    });

    return NextResponse.json(attachment);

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

        const { id: ticketId } = await params;
        const { attachmentId } = await request.json();
        if (!attachmentId || typeof attachmentId !== 'string') {
            return NextResponse.json({ error: 'Attachment ID required' }, { status: 400 });
        }

        const tenantDb = getTenantPrisma(session.user.tenantId, session.user.id);
        
        // Verify ownership/tenant and ticket binding
        const attachment = await tenantDb.ticketAttachment.findUnique({
            where: { id: attachmentId },
            include: { ticket: true }
        });

        if (!attachment || attachment.ticketId !== ticketId) {
            return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
        }

        if (attachment.ticket.tenantId !== session.user.tenantId) {
             return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
        }

        // Delete from Blob
        if (attachment.url && !attachment.url.startsWith('data:') && process.env['BLOB_READ_WRITE_TOKEN']) {
            try {
                await del(attachment.url, {
                    token: process.env['BLOB_READ_WRITE_TOKEN']
                });
            } catch (blobError) {
                console.error('Blob delete error:', blobError);
                // Continue to delete from DB even if blob fails (avoid zombie records)
            }
        }

        // Delete from DB
        await tenantDb.ticketAttachment.delete({
            where: { id: attachmentId }
        });

        return NextResponse.json({ success: true });

    } catch (error) {
        console.error('Delete error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
