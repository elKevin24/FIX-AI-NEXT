import { PrismaClient } from '@prisma/client';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';
import bcryptjs from 'bcryptjs';
import 'dotenv/config';

const connectionString = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!connectionString) {
    console.error('❌ Error: DATABASE_URL o DIRECT_DATABASE_URL es requerido.');
    process.exit(1);
}

const adapter =
  connectionString.includes('neon.tech') ||
  connectionString.includes('neon.build') ||
  process.env.PRISMA_ADAPTER === 'neon'
    ? new PrismaNeon({ connectionString })
    : new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

async function createSuperAdmin() {
    const email = process.env.SUPERADMIN_EMAIL?.trim().toLowerCase();
    const rawPassword = process.env.SUPERADMIN_PASSWORD;
    const name = process.env.SUPERADMIN_NAME?.trim() || 'Platform Super Admin';

    if (!email || !rawPassword || rawPassword.length < 12) {
        console.error('❌ Error: Define SUPERADMIN_EMAIL y SUPERADMIN_PASSWORD (mínimo 12 caracteres) en las variables de entorno.');
        process.exit(1);
    }

    console.log(`🚀 Configurando Super Admin (${email})...`);

    let tenant = await prisma.tenant.findFirst({
        orderBy: { createdAt: 'asc' }
    });

    if (!tenant) {
        console.log('⚠️ No se encontró ningún tenant. Creando "Default Workshop"...');
        tenant = await prisma.tenant.create({
            data: {
                name: 'Default Workshop',
                slug: 'default',
            }
        });
    }

    console.log(`✅ Asociando a tenant: ${tenant.name}`);

    const password = await bcryptjs.hash(rawPassword, 12);
    const existing = await prisma.user.findFirst({
        where: {
            OR: [{ email }, { role: 'SUPER_ADMIN' }],
        }
    });

    if (existing) {
        const forceReset = process.env.FORCE_RESET_SUPERADMIN === 'true';
        if (!forceReset) {
            console.log('ℹ️ Ya existe un Super Admin. Define FORCE_RESET_SUPERADMIN=true para actualizar sus credenciales.');
            return;
        }
        await prisma.user.update({
            where: { id: existing.id },
            data: {
                email,
                role: 'SUPER_ADMIN',
                password,
                name,
                tenantId: tenant.id,
                isActive: true,
                failedLoginAttempts: 0,
                lockedUntil: null,
            },
        });
    } else {
        await prisma.user.create({
            data: {
                email,
                name,
                password,
                role: 'SUPER_ADMIN',
                tenantId: tenant.id,
                isActive: true,
            },
        });
    }

    console.log('✅ Super Admin configurado exitosamente.');
    console.log('🌍 Entorno: ' + (connectionString!.includes('neon') ? 'NEON (Cloud)' : 'LOCAL'));
}

createSuperAdmin()
    .then(() => prisma.$disconnect())
    .catch((e) => {
        console.error(e);
        prisma.$disconnect();
        process.exit(1);
    });
