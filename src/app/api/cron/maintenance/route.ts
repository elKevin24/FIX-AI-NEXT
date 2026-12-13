import 'server-only';
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { runWithSystemContext } from '@/lib/system-prisma';
import { RunLogsMaintenanceUseCase } from '@/use-cases/audit/AuditUseCases';

export const dynamic = 'force-dynamic';

const STALE_SESSION_DAYS = 30;

function isValidCronAuth(header: string | null): boolean {
  const secret = process.env['CRON_SECRET'];
  if (!header || !secret) return false;
  const expected = `Bearer ${secret}`;
  const headerBuf = Buffer.from(header);
  const expectedBuf = Buffer.from(expected);
  if (headerBuf.length !== expectedBuf.length) {
    crypto.timingSafeEqual(headerBuf, headerBuf);
    return false;
  }
  return crypto.timingSafeEqual(headerBuf, expectedBuf);
}

/**
 * Scheduled maintenance endpoint (#119):
 * 1. Executes PostgreSQL `purge_old_audit_data()` retention routine.
 * 2. Purges expired password reset tokens.
 * 3. Marks stale ACTIVE session logs (>30d inactive) as EXPIRED.
 */
export async function GET(request: Request) {
  const authHeader = request.headers.get('authorization');
  if (!isValidCronAuth(authHeader)) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const now = new Date();
    const staleThreshold = new Date(now.getTime() - STALE_SESSION_DAYS * 24 * 60 * 60 * 1000);

    const auditMaintenance = await RunLogsMaintenanceUseCase.execute();

    const { deletedTokens, expiredSessions } = await runWithSystemContext(async (db) => {
      const deleted = await db.passwordResetToken.deleteMany({
        where: {
          expires: { lt: now },
        },
      });

      const expired = await db.sessionLog.updateMany({
        where: {
          status: 'ACTIVE',
          lastActivityAt: { lt: staleThreshold },
        },
        data: {
          status: 'EXPIRED',
          logoutAt: now,
        },
      });

      return { deletedTokens: deleted, expiredSessions: expired };
    });

    return NextResponse.json({
      success: true,
      auditPurge: auditMaintenance.success,
      deletedExpiredResetTokens: deletedTokens.count,
      expiredStaleSessions: expiredSessions.count,
      executedAt: now.toISOString(),
    });
  } catch (error) {
    console.error('[MaintenanceCron] Error executing maintenance:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
