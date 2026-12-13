import 'server-only';
import { NextResponse } from 'next/server';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import { runWithSystemContext } from '@/lib/system-prisma';
import { sendEmail } from '@/lib/email-service';
import { SLABreachEmail } from '@/emails/SLABreach';
import { formatDate } from '@/lib/utils';
import crypto from 'crypto';

export const dynamic = 'force-dynamic';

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

export async function GET(request: Request) {
    const authHeader = request.headers.get('authorization');
    if (!isValidCronAuth(authHeader)) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    try {
        const settings = await runWithSystemContext((db) =>
            db.tenantSettings.findMany({
                where: { OR: [{ slaEmailEnabled: true }, { slaInAppEnabled: true }] },
            })
        );

        let notificationsSent = 0;

        for (const setting of settings) {
            const tenantDb = getTenantPrisma(setting.tenantId);
            const overdueTickets = await tenantDb.ticket.findMany({
                where: {
                    tenantId: setting.tenantId,
                    status: { notIn: ['CLOSED', 'CANCELLED', 'RESOLVED', 'DELETED', 'REJECTED'] },
                    dueDate: { not: null },
                    assignedToId: { not: null },
                },
                include: { assignedTo: { select: { id: true, name: true, email: true } } },
            });

            for (const ticket of overdueTickets) {
                if (!ticket.dueDate || !ticket.assignedTo) continue;

                try {
                    const now = new Date();
                    const due = new Date(ticket.dueDate);
                    const createdAt = new Date(ticket.createdAt);

                    const totalDuration = due.getTime() - createdAt.getTime();
                    if (totalDuration <= 0) continue;

                    const elapsed = now.getTime() - createdAt.getTime();
                    const consumptionPercentage = (elapsed / totalDuration) * 100;

                    const isCritical = consumptionPercentage >= setting.slaCriticalPercent;
                    const isWarning =
                        consumptionPercentage >= setting.slaWarningPercent && !isCritical;

                    if (!isCritical && !isWarning) continue;

                    // Deduplicate notification to prevent spam within 24 hours
                    const existingNotification = await tenantDb.notification.findFirst({
                        where: {
                            userId: ticket.assignedTo.id,
                            link: { contains: ticket.id },
                            title: { contains: isCritical ? 'CRÍTICO' : 'Advertencia' },
                            createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
                        },
                    });

                    if (existingNotification) continue;

                    const title = `SLA ${isCritical ? 'CRÍTICO' : 'Advertencia'}: ${ticket.ticketNumber || ticket.title}`;
                    const message = `El ticket (ID: ${ticket.ticketNumber}) ha consumido el ${consumptionPercentage.toFixed(0)}% del tiempo asignado. Vence: ${formatDate(due)}`;

                    // Email notification
                    if (setting.slaEmailEnabled && ticket.assignedTo.email) {
                        const baseUrl = process.env['NEXT_PUBLIC_APP_URL'] || 'https://fix-ai-next.vercel.app';
                        const remainingMs = Math.max(0, due.getTime() - now.getTime());
                        const remainingHours = Math.round(remainingMs / (1000 * 60 * 60));
                        const timeRemaining = remainingHours > 0 ? `~${remainingHours} horas` : 'Plazo vencido';

                        await sendEmail({
                            to: ticket.assignedTo.email,
                            subject: `[FIX-AI] ${title}`,
                            text: message,
                            react: SLABreachEmail({
                                ticketNumber: ticket.ticketNumber || undefined,
                                title: ticket.title,
                                status: isCritical ? 'CRITICAL' : 'WARNING',
                                timeRemaining,
                                ticketLink: `${baseUrl}/dashboard/tickets/${ticket.id}`,
                            }),
                        });
                    }

                    // In-App notification
                    if (setting.slaInAppEnabled) {
                        await tenantDb.notification.create({
                            data: {
                                userId: ticket.assignedTo.id,
                                tenantId: setting.tenantId,
                                type: isCritical ? 'SLA_CRITICAL' : 'SLA_WARNING',
                                title,
                                message,
                                link: `/dashboard/tickets/${ticket.id}`,
                            },
                        });
                    }
                    notificationsSent++;
                } catch (ticketError) {
                    console.error(`[SLACheck] Failed processing SLA for ticket ${ticket.id}:`, ticketError);
                }
            }
        }

        return NextResponse.json({ success: true, notificationsSent });
    } catch (error) {
        console.error('[SLACheck] SLA Cron Error:', error);
        return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
    }
}
