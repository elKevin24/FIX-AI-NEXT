import { PrismaClient } from '@prisma/client';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaPg } from '@prisma/adapter-pg';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import 'dotenv/config';

/**
 * Script de utilidad para sincronizar y aplicar la migración baseline squasheada (`0_init`)
 * en bases de datos existentes que contengan el historial antiguo de 27 migraciones.
 *
 * Uso: npx tsx scripts/sync-migration-baseline.ts
 */
async function syncBaseline() {
  const connectionString = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('❌ Error: DATABASE_URL o DIRECT_DATABASE_URL no está definida en las variables de entorno.');
    process.exit(1);
  }

  const migrationPath = path.join(process.cwd(), 'prisma', 'migrations', '0_init', 'migration.sql');
  const migrationSql = fs.readFileSync(migrationPath, 'utf8');
  const checksum = crypto.createHash('sha256').update(migrationSql).digest('hex');

  const adapter =
    connectionString.includes('neon.tech') ||
    connectionString.includes('neon.build') ||
    process.env.PRISMA_ADAPTER === 'neon'
      ? new PrismaNeon({ connectionString })
      : new PrismaPg({ connectionString });
  const prisma = new PrismaClient({ adapter });

  console.log('🚀 Iniciando sincronización de baseline de migraciones en PostgreSQL/Neon...');

  try {
    await prisma.$transaction(async (tx) => {
      console.log('📦 1. Creando backup de auditoría en _prisma_migrations_archive...');
      await tx.$executeRawUnsafe(`
        CREATE TABLE IF NOT EXISTS "_prisma_migrations_archive" AS 
        SELECT * FROM "_prisma_migrations";
      `);

      const existing = await tx.$queryRawUnsafe<any[]>(`
        SELECT id, migration_name FROM "_prisma_migrations" WHERE migration_name = '0_init';
      `);

      if (existing.length > 0) {
        console.log('✅ La migración baseline "0_init" ya se encuentra registrada como aplicada.');
      } else {
        console.log('🧹 2. Limpiando registros históricos desfasados de _prisma_migrations...');
        await tx.$executeRawUnsafe(`DELETE FROM "_prisma_migrations";`);

        console.log('✨ 3. Registrando 0_init como migración baseline aplicada...');
        await tx.$executeRaw`
          INSERT INTO "_prisma_migrations" (
            id, checksum, finished_at, migration_name, logs, rolled_back_at, started_at, applied_steps_count
          ) VALUES (
            gen_random_uuid()::text,
            ${checksum},
            NOW(),
            '0_init',
            'Squashed baseline migration v2.0',
            NULL,
            NOW(),
            1
          );
        `;
        console.log('✅ Baseline 0_init registrado con éxito.');
      }
    });

    console.log('🎉 Sincronización completada exitosamente.');
  } catch (error) {
    console.error('❌ Error durante la sincronización del baseline:', error);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

syncBaseline();
