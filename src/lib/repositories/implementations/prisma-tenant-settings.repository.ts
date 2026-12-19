import 'server-only';
import { Prisma, type TenantSettings } from '@prisma/client';
import { getTenantPrisma } from '@/lib/tenant-prisma';
import type {
    ITenantSettingsRepository,
    TenantSettingsUpdateInput,
} from '../interfaces/tenant-settings.repository.interface';

export class PrismaTenantSettingsRepository implements ITenantSettingsRepository {
    constructor(
        private readonly tenantId: string,
        private readonly userId: string = '',
        private readonly customDb?: ReturnType<typeof getTenantPrisma>
    ) {}

    private get db() {
        return this.customDb ?? getTenantPrisma(this.tenantId, this.userId);
    }

    async getSettings(): Promise<TenantSettings | null> {
        let settings = await this.db.tenantSettings.findUnique({
            where: { tenantId: this.tenantId },
        });

        if (!settings) {
            settings = await this.db.tenantSettings.create({
                data: {
                    tenantId: this.tenantId,
                },
            });
        }

        return settings;
    }

    async updateSettings(data: TenantSettingsUpdateInput): Promise<TenantSettings> {
        const { taxRate, ...rest } = data;
        const updateData: Prisma.TenantSettingsUncheckedUpdateInput = { ...rest };
        const createData: Prisma.TenantSettingsUncheckedCreateInput = {
            tenantId: this.tenantId,
            ...rest,
        };
        if (taxRate !== undefined) {
            const decimalRate = new Prisma.Decimal(taxRate);
            updateData.taxRate = decimalRate;
            createData.taxRate = decimalRate;
        }

        return await this.db.tenantSettings.upsert({
            where: { tenantId: this.tenantId },
            update: updateData,
            create: createData,
        });
    }

    async getTaxRate(): Promise<number> {
        const settings = await this.getSettings();
        return settings?.taxRate ? Number(settings.taxRate) : 12;
    }
}
