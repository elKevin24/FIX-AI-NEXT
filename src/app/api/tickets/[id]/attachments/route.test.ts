import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest } from 'next/server';

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  getTenantPrisma: vi.fn(),
  put: vi.fn(),
  del: vi.fn(),
  checkActionRateLimit: vi.fn(),
  ticketFindFirst: vi.fn(),
  attachmentCreate: vi.fn(),
  attachmentFindFirst: vi.fn(),
  attachmentDelete: vi.fn(),
}));

vi.mock('@/auth', () => ({
  auth: mocks.auth,
}));

vi.mock('@/lib/tenant-prisma', () => ({
  getTenantPrisma: mocks.getTenantPrisma,
}));

vi.mock('@vercel/blob', () => ({
  put: mocks.put,
  del: mocks.del,
}));

vi.mock('@/lib/rate-limit', () => ({
  checkActionRateLimit: mocks.checkActionRateLimit,
}));

import { POST, DELETE } from './route';

const TENANT_ID = '11111111-1111-4111-8111-111111111111';
const USER_ID = '22222222-2222-4222-8222-222222222222';
const OTHER_USER_ID = '33333333-3333-4333-8333-333333333333';
const TICKET_ID = '44444444-4444-4444-8444-444444444444';
const ATTACHMENT_ID = '55555555-5555-4555-8555-555555555555';

const TINY_PNG_BYTES = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function createUploadRequest(file: File | null): NextRequest {
  const formData = {
    get: (key: string) => (key === 'file' ? file : null),
  } as unknown as FormData;

  return {
    formData: async () => formData,
  } as unknown as NextRequest;
}

function createFakeFile(name: string, type: string, content: Uint8Array): File {
  const buf = content.buffer.slice(content.byteOffset, content.byteOffset + content.byteLength);
  return {
    name,
    type,
    size: content.byteLength,
    arrayBuffer: async () => buf,
  } as unknown as File;
}

describe('/api/tickets/[id]/attachments route', () => {
  const prevBlobToken = process.env['BLOB_READ_WRITE_TOKEN'];

  beforeEach(() => {
    vi.clearAllMocks();
    delete process.env['BLOB_READ_WRITE_TOKEN'];
    mocks.auth.mockResolvedValue({
      user: { id: USER_ID, tenantId: TENANT_ID, role: 'ADMIN' },
    });
    mocks.checkActionRateLimit.mockResolvedValue({ success: true });
    mocks.getTenantPrisma.mockReturnValue({
      ticket: { findFirst: mocks.ticketFindFirst },
      ticketAttachment: {
        create: mocks.attachmentCreate,
        findFirst: mocks.attachmentFindFirst,
        delete: mocks.attachmentDelete,
      },
    });
    mocks.ticketFindFirst.mockResolvedValue({ id: TICKET_ID, assignedToId: USER_ID });
  });

  afterEach(() => {
    if (prevBlobToken === undefined) delete process.env['BLOB_READ_WRITE_TOKEN'];
    else process.env['BLOB_READ_WRITE_TOKEN'] = prevBlobToken;
  });

  describe('POST', () => {
    it('returns 401 when unauthenticated', async () => {
      mocks.auth.mockResolvedValue(null);
      const res = await POST(createUploadRequest(null), {
        params: Promise.resolve({ id: TICKET_ID }),
      });
      expect(res.status).toBe(401);
    });

    it('returns 403 for VIEWER role without canEditTickets', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: USER_ID, tenantId: TENANT_ID, role: 'VIEWER' },
      });
      const res = await POST(createUploadRequest(null), {
        params: Promise.resolve({ id: TICKET_ID }),
      });
      expect(res.status).toBe(403);
    });

    it('returns 400 when ticket id is not a valid UUID', async () => {
      const res = await POST(createUploadRequest(null), {
        params: Promise.resolve({ id: 'not-a-uuid' }),
      });
      expect(res.status).toBe(400);
    });

    it('returns 404 when the ticket does not belong to the tenant', async () => {
      mocks.ticketFindFirst.mockResolvedValue(null);

      const res = await POST(createUploadRequest(null), {
        params: Promise.resolve({ id: TICKET_ID }),
      });
      expect(res.status).toBe(404);
    });

    it('returns 400 when no file is provided', async () => {
      const res = await POST(createUploadRequest(null), {
        params: Promise.resolve({ id: TICKET_ID }),
      });
      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({ error: 'No file provided' });
    });

    it('rejects files over 10MB and unsupported MIME types', async () => {
      const oversized = {
        name: 'big.png',
        type: 'image/png',
        size: 10 * 1024 * 1024 + 1,
        arrayBuffer: async () => new ArrayBuffer(0),
      } as unknown as File;
      const tooBig = await POST(createUploadRequest(oversized), {
        params: Promise.resolve({ id: TICKET_ID }),
      });
      expect(tooBig.status).toBe(400);
      await expect(tooBig.json()).resolves.toEqual({ error: 'File size exceeds 10MB limit' });

      const unsupported = createFakeFile(
        'malware.exe',
        'application/x-msdownload',
        new TextEncoder().encode('MZ')
      );
      const badType = await POST(createUploadRequest(unsupported), {
        params: Promise.resolve({ id: TICKET_ID }),
      });
      expect(badType.status).toBe(400);
      await expect(badType.json()).resolves.toEqual({ error: 'File type not supported' });
    });

    it('rejects content whose magic number does not match the declared MIME type', async () => {
      const fakePng = createFakeFile('fake.png', 'image/png', new TextEncoder().encode('not a png'));

      const res = await POST(createUploadRequest(fakePng), {
        params: Promise.resolve({ id: TICKET_ID }),
      });

      expect(res.status).toBe(400);
      await expect(res.json()).resolves.toEqual({
        error: 'Invalid file content (Magic number mismatch)',
      });
      expect(mocks.attachmentCreate).not.toHaveBeenCalled();
    });

    it('accepts a valid WebP magic number', async () => {
      const webpBytes = Uint8Array.from([
        0x52, 0x49, 0x46, 0x46, 0x00, 0x00, 0x00, 0x00, 0x57, 0x45, 0x42, 0x50,
      ]);
      const webp = createFakeFile('photo.webp', 'image/webp', webpBytes);
      mocks.attachmentCreate.mockResolvedValue({
        id: ATTACHMENT_ID,
        ticketId: TICKET_ID,
        url: 'data:image/webp;base64,xxx',
      });

      const res = await POST(createUploadRequest(webp), {
        params: Promise.resolve({ id: TICKET_ID }),
      });

      expect(res.status).toBe(200);
    });

    it('returns 503 in production when blob storage is not configured', async () => {
      vi.stubEnv('NODE_ENV', 'production');
      try {
        const txt = createFakeFile('notes.txt', 'text/plain', new TextEncoder().encode('ok'));
        const res = await POST(createUploadRequest(txt), {
          params: Promise.resolve({ id: TICKET_ID }),
        });
        expect(res.status).toBe(503);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it('returns 429 when attachment upload rate limit is exceeded', async () => {
      mocks.checkActionRateLimit.mockResolvedValue({ success: false, retryAfter: 60 });
      const res = await POST(createUploadRequest(null), {
        params: Promise.resolve({ id: TICKET_ID }),
      });
      expect(res.status).toBe(429);
      expect(mocks.checkActionRateLimit).toHaveBeenCalledWith(
        `${TENANT_ID}:${USER_ID}`,
        'ticket-attachments',
        20,
        60
      );
    });

    it('returns 403 when TECHNICIAN uploads to an unassigned ticket', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: USER_ID, tenantId: TENANT_ID, role: 'TECHNICIAN' },
      });
      mocks.ticketFindFirst.mockResolvedValue({ id: TICKET_ID, assignedToId: OTHER_USER_ID });

      const file = createFakeFile('photo.png', 'image/png', TINY_PNG_BYTES);
      const res = await POST(createUploadRequest(file), {
        params: Promise.resolve({ id: TICKET_ID }),
      });
      expect(res.status).toBe(403);
    });

    it('rejects path traversal filenames (.., ., empty basename) with 400', async () => {
      for (const badName of ['', 'dir/', '..', '.', '../secret.png', '..\\secret.png', 'a..b.png']) {
        const file = createFakeFile(badName, 'image/png', TINY_PNG_BYTES);
        const res = await POST(createUploadRequest(file), {
          params: Promise.resolve({ id: TICKET_ID }),
        });
        expect(res.status).toBe(400);
      }
    });

    it('rejects filenames with null bytes or ASCII control characters with 400 without creating DB record (#99)', async () => {
      const txtBytes = new TextEncoder().encode('Clean text body');
      for (const badName of ['evil\x00.txt', 'dir\x00/clean.txt', 'evil\n.txt', 'evil\x7f.txt']) {
        const file = createFakeFile(badName, 'text/plain', txtBytes);
        const res = await POST(createUploadRequest(file), {
          params: Promise.resolve({ id: TICKET_ID }),
        });
        expect(res.status).toBe(400);
      }
      expect(mocks.attachmentCreate).not.toHaveBeenCalled();
    });

    it('rejects empty, null-byte, and invalid UTF-8 text/plain uploads with 400', async () => {
      const emptyTxt = createFakeFile('empty.txt', 'text/plain', new Uint8Array(0));
      expect(
        (await POST(createUploadRequest(emptyTxt), { params: Promise.resolve({ id: TICKET_ID }) })).status
      ).toBe(400);

      const nullByteTxt = createFakeFile(
        'null.txt',
        'text/plain',
        Uint8Array.from([0x48, 0x69, 0x00, 0x21])
      );
      expect(
        (await POST(createUploadRequest(nullByteTxt), { params: Promise.resolve({ id: TICKET_ID }) })).status
      ).toBe(400);

      const badUtf8Txt = createFakeFile(
        'bad.txt',
        'text/plain',
        Uint8Array.from([0xff, 0xfe, 0xfd])
      );
      expect(
        (await POST(createUploadRequest(badUtf8Txt), { params: Promise.resolve({ id: TICKET_ID }) })).status
      ).toBe(400);
    });

    it('accepts valid UTF-8 text/plain and masks returned url to proxy path', async () => {
      const txtBytes = new TextEncoder().encode('Diagnostico OK');
      const validTxt = createFakeFile('notes.txt', 'text/plain', txtBytes);
      mocks.attachmentCreate.mockResolvedValue({
        id: ATTACHMENT_ID,
        ticketId: TICKET_ID,
        filename: 'notes.txt',
        originalName: 'notes.txt',
        mimeType: 'text/plain',
        size: txtBytes.byteLength,
        url: 'data:text/plain;base64,RGlhZ25vc3RpY28gT0s=',
        uploadedById: USER_ID,
        uploadedBy: { name: 'Admin', email: 'admin@test.com' },
      });

      const res = await POST(createUploadRequest(validTxt), {
        params: Promise.resolve({ id: TICKET_ID }),
      });

      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.url).toBe(`/api/tickets/${TICKET_ID}/attachments/${ATTACHMENT_ID}`);
      expect(json.url).not.toContain('data:');
    });

    it('uploads to Vercel Blob with UUID-prefixed storage key + addRandomSuffix and masks blob.url in response', async () => {
      process.env['BLOB_READ_WRITE_TOKEN'] = 'vercel_blob_rw_test_token';
      const rawBlobUrl = 'https://abc123.public.blob.vercel-storage.com/tickets/secret-file.png';
      mocks.put.mockResolvedValue({ url: rawBlobUrl });
      mocks.attachmentCreate.mockResolvedValue({
        id: ATTACHMENT_ID,
        ticketId: TICKET_ID,
        filename: 'photo.png',
        originalName: 'photo.png',
        mimeType: 'image/png',
        size: TINY_PNG_BYTES.byteLength,
        url: rawBlobUrl,
        uploadedById: USER_ID,
        uploadedBy: { name: 'Admin', email: 'admin@test.com' },
      });

      const file = createFakeFile('dir/photo.png', 'image/png', TINY_PNG_BYTES);
      const res = await POST(createUploadRequest(file), {
        params: Promise.resolve({ id: TICKET_ID }),
      });

      expect(res.status).toBe(200);
      expect(mocks.put).toHaveBeenCalledWith(
        expect.stringMatching(
          new RegExp(`^tickets/${TENANT_ID}/${TICKET_ID}/[0-9a-f-]{36}-photo\\.png$`)
        ),
        file,
        expect.objectContaining({
          access: 'public',
          addRandomSuffix: true,
          token: 'vercel_blob_rw_test_token',
        })
      );
      expect(mocks.attachmentCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            filename: 'photo.png',
            originalName: 'photo.png',
            url: rawBlobUrl,
          }),
        })
      );

      const json = await res.json();
      expect(json.url).toBe(`/api/tickets/${TICKET_ID}/attachments/${ATTACHMENT_ID}`);
      expect(json.url).not.toContain('blob.vercel-storage.com');
    });
  });

  describe('DELETE', () => {
    it('accepts attachmentId from query string without JSON body', async () => {
      mocks.attachmentFindFirst.mockResolvedValue({
        id: ATTACHMENT_ID,
        ticketId: TICKET_ID,
        uploadedById: USER_ID,
        url: 'data:image/png;base64,iVBORw0KGgo=',
        ticket: { tenantId: TENANT_ID, assignedToId: USER_ID },
      });
      mocks.attachmentDelete.mockResolvedValue({ id: ATTACHMENT_ID });

      const req = new NextRequest(
        `http://localhost:3000/api/tickets/${TICKET_ID}/attachments?attachmentId=${ATTACHMENT_ID}`,
        { method: 'DELETE' }
      );
      const res = await DELETE(req, { params: Promise.resolve({ id: TICKET_ID }) });

      expect(res.status).toBe(200);
      expect(mocks.attachmentDelete).toHaveBeenCalledWith({ where: { id: ATTACHMENT_ID } });
    });

    it('accepts attachmentId from JSON body', async () => {
      mocks.attachmentFindFirst.mockResolvedValue({
        id: ATTACHMENT_ID,
        ticketId: TICKET_ID,
        uploadedById: USER_ID,
        url: 'data:image/png;base64,iVBORw0KGgo=',
        ticket: { tenantId: TENANT_ID, assignedToId: USER_ID },
      });
      mocks.attachmentDelete.mockResolvedValue({ id: ATTACHMENT_ID });

      const req = new NextRequest(
        `http://localhost:3000/api/tickets/${TICKET_ID}/attachments`,
        {
          method: 'DELETE',
          body: JSON.stringify({ attachmentId: ATTACHMENT_ID }),
          headers: { 'content-type': 'application/json' },
        }
      );
      const res = await DELETE(req, { params: Promise.resolve({ id: TICKET_ID }) });

      expect(res.status).toBe(200);
    });

    it('returns 400 for invalid attachmentId UUID', async () => {
      const req = new NextRequest(
        `http://localhost:3000/api/tickets/${TICKET_ID}/attachments?attachmentId=invalid-id`,
        { method: 'DELETE' }
      );
      const res = await DELETE(req, { params: Promise.resolve({ id: TICKET_ID }) });
      expect(res.status).toBe(400);
    });

    it('returns 404 when attachment belongs to a different tenant', async () => {
      mocks.attachmentFindFirst.mockResolvedValue({
        id: ATTACHMENT_ID,
        ticketId: TICKET_ID,
        uploadedById: OTHER_USER_ID,
        url: 'data:image/png;base64,iVBORw0KGgo=',
        ticket: { tenantId: '99999999-9999-4999-8999-999999999999', assignedToId: null },
      });

      const req = new NextRequest(
        `http://localhost:3000/api/tickets/${TICKET_ID}/attachments?attachmentId=${ATTACHMENT_ID}`,
        { method: 'DELETE' }
      );
      const res = await DELETE(req, { params: Promise.resolve({ id: TICKET_ID }) });
      expect(res.status).toBe(404);
      expect(mocks.attachmentDelete).not.toHaveBeenCalled();
    });

    it('returns 403 when TECHNICIAN deletes attachment uploaded by someone else or on unassigned ticket', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: USER_ID, tenantId: TENANT_ID, role: 'TECHNICIAN' },
      });

      // Case 1: assigned to tech, but uploaded by another user
      mocks.attachmentFindFirst.mockResolvedValueOnce({
        id: ATTACHMENT_ID,
        ticketId: TICKET_ID,
        uploadedById: OTHER_USER_ID,
        url: 'data:image/png;base64,iVBORw0KGgo=',
        ticket: { tenantId: TENANT_ID, assignedToId: USER_ID },
      });
      const req1 = new NextRequest(
        `http://localhost:3000/api/tickets/${TICKET_ID}/attachments?attachmentId=${ATTACHMENT_ID}`,
        { method: 'DELETE' }
      );
      expect((await DELETE(req1, { params: Promise.resolve({ id: TICKET_ID }) })).status).toBe(403);

      // Case 2: uploaded by tech, but ticket assigned to another user
      mocks.attachmentFindFirst.mockResolvedValueOnce({
        id: ATTACHMENT_ID,
        ticketId: TICKET_ID,
        uploadedById: USER_ID,
        url: 'data:image/png;base64,iVBORw0KGgo=',
        ticket: { tenantId: TENANT_ID, assignedToId: OTHER_USER_ID },
      });
      const req2 = new NextRequest(
        `http://localhost:3000/api/tickets/${TICKET_ID}/attachments?attachmentId=${ATTACHMENT_ID}`,
        { method: 'DELETE' }
      );
      expect((await DELETE(req2, { params: Promise.resolve({ id: TICKET_ID }) })).status).toBe(403);
      expect(mocks.attachmentDelete).not.toHaveBeenCalled();
    });

    it('allows MANAGER to delete attachment uploaded by another user in same tenant', async () => {
      mocks.auth.mockResolvedValue({
        user: { id: USER_ID, tenantId: TENANT_ID, role: 'MANAGER' },
      });
      mocks.attachmentFindFirst.mockResolvedValue({
        id: ATTACHMENT_ID,
        ticketId: TICKET_ID,
        uploadedById: OTHER_USER_ID,
        url: 'data:image/png;base64,iVBORw0KGgo=',
        ticket: { tenantId: TENANT_ID, assignedToId: OTHER_USER_ID },
      });
      mocks.attachmentDelete.mockResolvedValue({ id: ATTACHMENT_ID });

      const req = new NextRequest(
        `http://localhost:3000/api/tickets/${TICKET_ID}/attachments?attachmentId=${ATTACHMENT_ID}`,
        { method: 'DELETE' }
      );
      const res = await DELETE(req, { params: Promise.resolve({ id: TICKET_ID }) });
      expect(res.status).toBe(200);
      expect(mocks.attachmentDelete).toHaveBeenCalled();
    });

    it('returns 401 when unauthenticated and 403 for a role without edit permission', async () => {
      mocks.auth.mockResolvedValueOnce(null);
      const req = new NextRequest(
        `http://localhost:3000/api/tickets/${TICKET_ID}/attachments?attachmentId=${ATTACHMENT_ID}`,
        { method: 'DELETE' }
      );
      expect((await DELETE(req, { params: Promise.resolve({ id: TICKET_ID }) })).status).toBe(401);

      mocks.auth.mockResolvedValueOnce({
        user: { id: USER_ID, tenantId: TENANT_ID, role: 'VIEWER' },
      });
      expect((await DELETE(req, { params: Promise.resolve({ id: TICKET_ID }) })).status).toBe(403);
    });

    it('returns 429 with Retry-After when the delete rate limit is exceeded', async () => {
      mocks.checkActionRateLimit.mockResolvedValueOnce({ success: false, retryAfter: 30 });

      const req = new NextRequest(
        `http://localhost:3000/api/tickets/${TICKET_ID}/attachments?attachmentId=${ATTACHMENT_ID}`,
        { method: 'DELETE' }
      );
      const res = await DELETE(req, { params: Promise.resolve({ id: TICKET_ID }) });

      expect(res.status).toBe(429);
      expect(res.headers.get('Retry-After')).toBe('30');
      expect(mocks.checkActionRateLimit).toHaveBeenCalledWith(
        `${TENANT_ID}:${USER_ID}`,
        'ticket-attachments-delete',
        20,
        60
      );
    });

    it('still deletes the DB record when blob deletion fails', async () => {
      process.env['BLOB_READ_WRITE_TOKEN'] = 'vercel_blob_rw_test_token';
      mocks.attachmentFindFirst.mockResolvedValue({
        id: ATTACHMENT_ID,
        ticketId: TICKET_ID,
        uploadedById: USER_ID,
        url: 'https://abc.public.blob.vercel-storage.com/tickets/file.png',
        ticket: { tenantId: TENANT_ID, assignedToId: USER_ID },
      });
      mocks.del.mockRejectedValueOnce(new Error('blob unavailable'));
      mocks.attachmentDelete.mockResolvedValue({ id: ATTACHMENT_ID });
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      const req = new NextRequest(
        `http://localhost:3000/api/tickets/${TICKET_ID}/attachments?attachmentId=${ATTACHMENT_ID}`,
        { method: 'DELETE' }
      );
      const res = await DELETE(req, { params: Promise.resolve({ id: TICKET_ID }) });

      expect(res.status).toBe(200);
      expect(mocks.del).toHaveBeenCalledWith(
        'https://abc.public.blob.vercel-storage.com/tickets/file.png',
        { token: 'vercel_blob_rw_test_token' }
      );
      expect(mocks.attachmentDelete).toHaveBeenCalledWith({ where: { id: ATTACHMENT_ID } });
      expect(consoleError).toHaveBeenCalledWith('Blob delete error:', expect.any(Error));
      consoleError.mockRestore();
    });
  });
});
