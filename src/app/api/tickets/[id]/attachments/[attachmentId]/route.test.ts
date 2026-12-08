import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getTenantPrisma: vi.fn(),
  attachmentFindFirst: vi.fn(),
}));

vi.mock('@/auth', () => ({
  auth: mocks.auth,
}));

vi.mock('@/lib/tenant-prisma', () => ({
  getTenantPrisma: mocks.getTenantPrisma,
}));

import { GET } from './route';

const TENANT_ID = '11111111-1111-4111-8111-111111111111';
const OTHER_TENANT_ID = '99999999-9999-4999-8999-999999999999';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_USER_ID = '33333333-3333-4333-8333-333333333333';
const TICKET_ID = '44444444-4444-4444-8444-444444444444';
const ATTACHMENT_ID = '55555555-5555-4555-8555-555555555555';

describe('GET /api/tickets/[id]/attachments/[attachmentId]', () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    mocks.auth.mockResolvedValue({
      user: { id: USER_ID, tenantId: TENANT_ID, role: 'ADMIN' },
    });
    mocks.getTenantPrisma.mockReturnValue({
      ticketAttachment: { findFirst: mocks.attachmentFindFirst },
    });
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it('returns 401 when unauthenticated', async () => {
    mocks.auth.mockResolvedValue(null);
    const req = new NextRequest(
      `http://localhost:3000/api/tickets/${TICKET_ID}/attachments/${ATTACHMENT_ID}`
    );
    const res = await GET(req, {
      params: Promise.resolve({ id: TICKET_ID, attachmentId: ATTACHMENT_ID }),
    });
    expect(res.status).toBe(401);
  });

  it('returns 400 when ticketId or attachmentId is not a valid UUID', async () => {
    const req = new NextRequest(
      `http://localhost:3000/api/tickets/bad/attachments/${ATTACHMENT_ID}`
    );
    const res = await GET(req, {
      params: Promise.resolve({ id: 'bad', attachmentId: ATTACHMENT_ID }),
    });
    expect(res.status).toBe(400);
  });

  it('returns 404 when attachment is missing or belongs to another tenant', async () => {
    mocks.attachmentFindFirst.mockResolvedValue({
      id: ATTACHMENT_ID,
      ticketId: TICKET_ID,
      filename: 'test.png',
      originalName: 'test.png',
      mimeType: 'image/png',
      url: 'data:image/png;base64,iVBORw0KGgo=',
      ticket: { tenantId: OTHER_TENANT_ID, assignedToId: null },
    });

    const req = new NextRequest(
      `http://localhost:3000/api/tickets/${TICKET_ID}/attachments/${ATTACHMENT_ID}`
    );
    const res = await GET(req, {
      params: Promise.resolve({ id: TICKET_ID, attachmentId: ATTACHMENT_ID }),
    });
    expect(res.status).toBe(404);
  });

  it('returns 403 when TECHNICIAN accesses attachment on unassigned ticket', async () => {
    mocks.auth.mockResolvedValue({
      user: { id: USER_ID, tenantId: TENANT_ID, role: 'TECHNICIAN' },
    });
    mocks.attachmentFindFirst.mockResolvedValue({
      id: ATTACHMENT_ID,
      ticketId: TICKET_ID,
      filename: 'test.png',
      originalName: 'test.png',
      mimeType: 'image/png',
      url: 'data:image/png;base64,iVBORw0KGgo=',
      ticket: { tenantId: TENANT_ID, assignedToId: OTHER_USER_ID },
    });

    const req = new NextRequest(
      `http://localhost:3000/api/tickets/${TICKET_ID}/attachments/${ATTACHMENT_ID}`
    );
    const res = await GET(req, {
      params: Promise.resolve({ id: TICKET_ID, attachmentId: ATTACHMENT_ID }),
    });
    expect(res.status).toBe(403);
  });

  it('blocks non-Vercel-Blob URLs with 403 (SSRF guard)', async () => {
    const fetchSpy = vi.fn();
    global.fetch = fetchSpy as unknown as typeof fetch;

    mocks.attachmentFindFirst.mockResolvedValue({
      id: ATTACHMENT_ID,
      ticketId: TICKET_ID,
      filename: 'evil.png',
      originalName: 'evil.png',
      mimeType: 'image/png',
      url: 'http://169.254.169.254/latest/meta-data/',
      ticket: { tenantId: TENANT_ID, assignedToId: USER_ID },
    });

    const req = new NextRequest(
      `http://localhost:3000/api/tickets/${TICKET_ID}/attachments/${ATTACHMENT_ID}`
    );
    const res = await GET(req, {
      params: Promise.resolve({ id: TICKET_ID, attachmentId: ATTACHMENT_ID }),
    });

    expect(res.status).toBe(403);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('decodes data: URL and sets strict security headers (attachment by default, inline only for raster + ?inline=1)', async () => {
    const payloadB64 = Buffer.from('PNG_BYTES').toString('base64');
    mocks.attachmentFindFirst.mockResolvedValue({
      id: ATTACHMENT_ID,
      ticketId: TICKET_ID,
      filename: 'photo.png',
      originalName: 'photo.png',
      mimeType: 'image/png',
      url: `data:image/png;base64,${payloadB64}`,
      ticket: { tenantId: TENANT_ID, assignedToId: USER_ID },
    });

    const reqDefault = new NextRequest(
      `http://localhost:3000/api/tickets/${TICKET_ID}/attachments/${ATTACHMENT_ID}`
    );
    const resDefault = await GET(reqDefault, {
      params: Promise.resolve({ id: TICKET_ID, attachmentId: ATTACHMENT_ID }),
    });
    expect(resDefault.status).toBe(200);
    expect(resDefault.headers.get('content-type')).toBe('image/png');
    expect(resDefault.headers.get('content-disposition')).toBe('attachment; filename="photo.png"');
    expect(resDefault.headers.get('x-content-type-options')).toBe('nosniff');
    expect(resDefault.headers.get('cache-control')).toBe('private, no-store');
    expect(resDefault.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");

    const reqInline = new NextRequest(
      `http://localhost:3000/api/tickets/${TICKET_ID}/attachments/${ATTACHMENT_ID}?inline=1`
    );
    const resInline = await GET(reqInline, {
      params: Promise.resolve({ id: TICKET_ID, attachmentId: ATTACHMENT_ID }),
    });
    expect(resInline.status).toBe(200);
    expect(resInline.headers.get('content-disposition')).toBe('inline; filename="photo.png"');
  });

  it('forces attachment disposition for PDF even when ?inline=1 and streams from Vercel Blob allowlist', async () => {
    const blobUrl = 'https://xyz123.public.blob.vercel-storage.com/tickets/doc.pdf';
    global.fetch = vi.fn(async () => new Response(Buffer.from('%PDF-1.4'), { status: 200 })) as unknown as typeof fetch;

    mocks.attachmentFindFirst.mockResolvedValue({
      id: ATTACHMENT_ID,
      ticketId: TICKET_ID,
      filename: 'doc.pdf',
      originalName: 'doc.pdf',
      mimeType: 'application/pdf',
      url: blobUrl,
      ticket: { tenantId: TENANT_ID, assignedToId: USER_ID },
    });

    const req = new NextRequest(
      `http://localhost:3000/api/tickets/${TICKET_ID}/attachments/${ATTACHMENT_ID}?inline=1`
    );
    const res = await GET(req, {
      params: Promise.resolve({ id: TICKET_ID, attachmentId: ATTACHMENT_ID }),
    });

    expect(res.status).toBe(200);
    expect(global.fetch).toHaveBeenCalledWith(blobUrl, { cache: 'no-store' });
    expect(res.headers.get('content-type')).toBe('application/pdf');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="doc.pdf"');
  });
});
