import { describe, it, expect, vi } from 'vitest';
import {
    CreateManagedUserUseCase,
    UpdateManagedUserUseCase,
    DeleteUserUseCase,
    DeactivateUserUseCase,
    ReactivateUserUseCase,
    ResetPasswordUseCase,
} from '@/use-cases/users/UserManagementUseCases';
import { AuthorizationError } from '@/lib/auth-utils';

describe('UserManagementUseCases (Unit Testing)', () => {
    const mockDb: any = {
        user: {
            findUnique: vi.fn(),
            findFirst: vi.fn(),
            findMany: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            delete: vi.fn(),
            count: vi.fn(),
        },
        auditLog: {
            create: vi.fn(),
        },
    };

    it('should prevent creating a user if email already exists', async () => {
        mockDb.user.findFirst.mockResolvedValueOnce({
            id: 'user-existing',
            email: 'admin@example.com',
            tenantId: 'tenant-1',
        });

        await expect(
            CreateManagedUserUseCase.execute(
                { email: 'admin@example.com', password: 'Password123!', role: 'ADMIN', firstName: 'Admin', lastName: 'User' },
                'user-1',
                'ADMIN',
                'tenant-1',
                mockDb
            )
        ).rejects.toThrow('El usuario ya existe');
    });

    it('should create user when email is unique', async () => {
        mockDb.user.findFirst.mockResolvedValueOnce(null);
        mockDb.user.create.mockResolvedValueOnce({
            id: 'user-new',
            email: 'tech@example.com',
            role: 'TECHNICIAN',
            name: 'Tech Person',
        });
        mockDb.auditLog.create.mockResolvedValueOnce({});

        const res = await CreateManagedUserUseCase.execute(
            { email: 'tech@example.com', password: 'Password123!', role: 'TECHNICIAN', firstName: 'Tech', lastName: 'Person' },
            'user-1',
            'ADMIN',
            'tenant-1',
            mockDb
        );

        expect(mockDb.user.create).toHaveBeenCalledWith(expect.objectContaining({
            data: expect.objectContaining({
                email: 'tech@example.com',
                role: 'TECHNICIAN',
                tenantId: 'tenant-1',
            }),
        }));
        expect(res.newUser.id).toBe('user-new');
    });

    it('should create a user through an injected IUserRepository (#114)', async () => {
        const mockUserRepo = {
            findById: vi.fn(),
            findByEmail: vi.fn().mockResolvedValueOnce(null),
            findMany: vi.fn(),
            create: vi.fn().mockResolvedValueOnce({ id: 'user-new', email: 'tech@example.com', role: 'TECHNICIAN' }),
            update: vi.fn(),
            updateStatus: vi.fn(),
            delete: vi.fn(),
            count: vi.fn(),
        };
        mockDb.user.create.mockClear();
        mockDb.auditLog.create.mockResolvedValueOnce({});

        const res = await CreateManagedUserUseCase.execute(
            { email: 'tech@example.com', password: 'Password123!', role: 'TECHNICIAN' },
            'user-1',
            'ADMIN',
            'tenant-1',
            mockDb,
            mockUserRepo
        );

        expect(mockUserRepo.findByEmail).toHaveBeenCalledWith('tech@example.com', 'tenant-1');
        expect(mockUserRepo.create).toHaveBeenCalledWith(
            expect.objectContaining({ email: 'tech@example.com', tenantId: 'tenant-1' })
        );
        expect(mockDb.user.create).not.toHaveBeenCalled();
        expect(res.newUser.id).toBe('user-new');
    });

    it('should map a P2002 unique constraint race to a generic email field error (#118)', async () => {
        const mockUserRepo = {
            findById: vi.fn(),
            findByEmail: vi.fn().mockResolvedValueOnce(null),
            findMany: vi.fn(),
            create: vi.fn().mockRejectedValueOnce(Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })),
            update: vi.fn(),
            updateStatus: vi.fn(),
            delete: vi.fn(),
            count: vi.fn(),
        };

        await expect(
            CreateManagedUserUseCase.execute(
                { email: 'race@example.com', password: 'Password123!', role: 'TECHNICIAN' },
                'user-1',
                'ADMIN',
                'tenant-1',
                mockDb,
                mockUserRepo
            )
        ).rejects.toMatchObject({
            message: 'El usuario ya existe',
            fieldErrors: { email: ['Email ya registrado'] },
        });
    });

    it('should prevent self-deletion', async () => {
        await expect(
            DeleteUserUseCase.execute('user-1', 'tenant-1', 'user-1', 'ADMIN', mockDb)
        ).rejects.toThrow('No puedes eliminar tu propio usuario');
    });

    it('should prevent creating a user with SUPER_ADMIN role', async () => {
        const promise = CreateManagedUserUseCase.execute(
            { email: 'fake@example.com', password: 'Password123!', role: 'SUPER_ADMIN' as any },
            'user-1',
            'ADMIN',
            'tenant-1',
            mockDb
        );
        await expect(promise).rejects.toThrow(AuthorizationError);
        await expect(promise).rejects.toThrow('No está permitido crear usuarios con el rol Super Administrador');
    });

    it('should prevent assigning SUPER_ADMIN role in update', async () => {
        const promise = UpdateManagedUserUseCase.execute(
            { userId: 'user-2', email: 'user@example.com', role: 'SUPER_ADMIN' as any },
            'user-1',
            'ADMIN',
            'tenant-1',
            mockDb
        );
        await expect(promise).rejects.toThrow(AuthorizationError);
        await expect(promise).rejects.toThrow('No está permitido asignar el rol Super Administrador');
    });

    it('should prevent non-self modification of SUPER_ADMIN', async () => {
        mockDb.user.findUnique.mockResolvedValueOnce({
            id: 'super-admin-id',
            name: 'Super Admin',
            email: 'kevcordon5@gmail.com',
            role: 'SUPER_ADMIN',
            tenantId: 'tenant-1',
        });

        await expect(
            UpdateManagedUserUseCase.execute(
                { userId: 'super-admin-id', name: 'Tampered Name', email: 'kevcordon5@gmail.com', role: 'ADMIN' },
                'other-user-id',
                'ADMIN',
                'tenant-1',
                mockDb
            )
        ).rejects.toThrow('No autorizado para modificar al Super Administrador');
    });

    it('should prevent deleting SUPER_ADMIN user', async () => {
        mockDb.user.findUnique.mockResolvedValueOnce({
            id: 'super-admin-id',
            name: 'Super Admin',
            email: 'kevcordon5@gmail.com',
            role: 'SUPER_ADMIN',
            tenantId: 'tenant-1',
        });

        const promise = DeleteUserUseCase.execute('super-admin-id', 'tenant-1', 'other-user-id', 'ADMIN', mockDb);
        await expect(promise).rejects.toThrow(AuthorizationError);
        await expect(promise).rejects.toThrow('No es posible eliminar al Super Administrador del sistema');
    });

    it('should prevent ADMIN from deleting another ADMIN (#98)', async () => {
        mockDb.user.findUnique.mockResolvedValueOnce({
            id: 'admin-target',
            name: 'Other Admin',
            email: 'other-admin@example.com',
            role: 'ADMIN',
            tenantId: 'tenant-1',
        });

        const promise = DeleteUserUseCase.execute('admin-target', 'tenant-1', 'admin-actor', 'ADMIN', mockDb);
        await expect(promise).rejects.toThrow(AuthorizationError);
        await expect(promise).rejects.toThrow('No puedes eliminar usuarios de igual o mayor jerarquía');
        expect(mockDb.user.delete).not.toHaveBeenCalled();
    });

    it('should prevent MANAGER from deleting a user (#98)', async () => {
        const promise = DeleteUserUseCase.execute('tech-target', 'tenant-1', 'manager-actor', 'MANAGER', mockDb);
        await expect(promise).rejects.toThrow(AuthorizationError);
        expect(mockDb.user.delete).not.toHaveBeenCalled();
    });

    it('should prevent MANAGER from reactivating an ADMIN (#98)', async () => {
        mockDb.user.findUnique.mockResolvedValueOnce({
            id: 'admin-target',
            name: 'Inactive Admin',
            email: 'admin@example.com',
            role: 'ADMIN',
            isActive: false,
            tenantId: 'tenant-1',
        });

        const promise = ReactivateUserUseCase.execute('admin-target', 'manager-actor', 'MANAGER', 'tenant-1', mockDb);
        await expect(promise).rejects.toThrow(AuthorizationError);
        await expect(promise).rejects.toThrow('No puedes reactivar usuarios de igual o mayor jerarquía');
        expect(mockDb.user.update).not.toHaveBeenCalled();
    });

    it('should allow MANAGER to reactivate a TECHNICIAN (#98)', async () => {
        mockDb.user.findUnique.mockResolvedValueOnce({
            id: 'tech-target',
            name: 'Inactive Tech',
            email: 'tech@example.com',
            role: 'TECHNICIAN',
            isActive: false,
            tenantId: 'tenant-1',
        });
        mockDb.user.update.mockResolvedValueOnce({ id: 'tech-target', isActive: true });
        mockDb.auditLog.create.mockResolvedValueOnce({});

        const result = await ReactivateUserUseCase.execute('tech-target', 'manager-actor', 'MANAGER', 'tenant-1', mockDb);
        expect(result.success).toBe(true);
        expect(mockDb.user.update).toHaveBeenCalledWith(
            expect.objectContaining({
                where: { id: 'tech-target' },
                data: expect.objectContaining({ isActive: true }),
            })
        );
    });

    it('should NOT persist bcrypt password hash in auditLog.create when updating password', async () => {
        mockDb.user.findUnique.mockResolvedValueOnce({
            id: 'user-tech-1',
            name: 'Tech User',
            firstName: 'Tech',
            lastName: 'User',
            email: 'tech@example.com',
            role: 'TECHNICIAN',
            tenantId: 'tenant-1',
        });
        mockDb.user.update.mockResolvedValueOnce({
            id: 'user-tech-1',
            email: 'tech@example.com',
            role: 'TECHNICIAN',
            tenantId: 'tenant-1',
        });
        mockDb.auditLog.create.mockClear();
        mockDb.auditLog.create.mockResolvedValueOnce({});

        const newPlainPassword = 'NewSecurePassword123!';
        await UpdateManagedUserUseCase.execute(
            {
                userId: 'user-tech-1',
                name: 'Tech User Updated',
                password: newPlainPassword,
            },
            'admin-1',
            'ADMIN',
            'tenant-1',
            mockDb
        );

        expect(mockDb.auditLog.create).toHaveBeenCalledTimes(1);
        const auditArg = mockDb.auditLog.create.mock.calls[0]?.[0];
        const rawDetails: string = auditArg.data.details;
        const parsedDetails = JSON.parse(rawDetails);

        expect(parsedDetails.changes.passwordChanged).toBe(true);
        expect(parsedDetails.changes.password).toBeUndefined();
        expect(rawDetails).not.toContain('$2');
        expect(rawDetails).not.toContain(newPlainPassword);
    });

    it('should throw AuthorizationError when MANAGER attempts to update ADMIN or SUPER_ADMIN (#98)', async () => {
        mockDb.user.update.mockClear();

        for (const targetRole of ['ADMIN', 'SUPER_ADMIN'] as const) {
            mockDb.user.findUnique.mockResolvedValueOnce({
                id: 'target-user',
                name: 'Target User',
                email: 'target@example.com',
                role: targetRole,
                tenantId: 'tenant-1',
            });

            await expect(
                UpdateManagedUserUseCase.execute(
                    { userId: 'target-user', name: 'Tampered' },
                    'manager-actor',
                    'MANAGER',
                    'tenant-1',
                    mockDb
                )
            ).rejects.toThrow(AuthorizationError);
        }

        expect(mockDb.user.update).not.toHaveBeenCalled();
    });

    it('should throw AuthorizationError when MANAGER attempts to deactivate or reset password of ADMIN/SUPER_ADMIN (#98)', async () => {
        mockDb.user.update.mockClear();

        for (const targetRole of ['ADMIN', 'SUPER_ADMIN'] as const) {
            mockDb.user.findUnique.mockResolvedValueOnce({
                id: 'target-user',
                name: 'Target User',
                email: 'target@example.com',
                role: targetRole,
                isActive: true,
                tenantId: 'tenant-1',
            });

            await expect(
                DeactivateUserUseCase.execute('target-user', 'manager-actor', 'MANAGER', 'tenant-1', mockDb)
            ).rejects.toThrow(AuthorizationError);

            mockDb.user.findUnique.mockResolvedValueOnce({
                id: 'target-user',
                name: 'Target User',
                email: 'target@example.com',
                role: targetRole,
                isActive: true,
                tenantId: 'tenant-1',
            });

            await expect(
                ResetPasswordUseCase.execute('target-user', undefined, 'manager-actor', 'MANAGER', 'tenant-1', mockDb)
            ).rejects.toThrow(AuthorizationError);
        }

        expect(mockDb.user.update).not.toHaveBeenCalled();
    });

    it('should throw AuthorizationError when MANAGER attempts to create ADMIN or SUPER_ADMIN (#98)', async () => {
        mockDb.user.create.mockClear();

        for (const requestedRole of ['ADMIN', 'SUPER_ADMIN'] as const) {
            await expect(
                CreateManagedUserUseCase.execute(
                    {
                        email: `new-${requestedRole.toLowerCase()}@example.com`,
                        password: 'Password123!',
                        role: requestedRole,
                        firstName: 'Test',
                        lastName: 'User',
                    },
                    'manager-actor',
                    'MANAGER',
                    'tenant-1',
                    mockDb
                )
            ).rejects.toThrow(AuthorizationError);
        }

        expect(mockDb.user.create).not.toHaveBeenCalled();
    });

    it('should throw AuthorizationError when TECHNICIAN or VIEWER attempts to deactivate a VIEWER (#98)', async () => {
        mockDb.user.update.mockClear();

        for (const actorRole of ['TECHNICIAN', 'VIEWER'] as const) {
            mockDb.user.findUnique.mockResolvedValueOnce({
                id: 'viewer-target',
                name: 'Viewer Target',
                email: 'viewer@example.com',
                role: 'VIEWER',
                isActive: true,
                tenantId: 'tenant-1',
            });

            await expect(
                DeactivateUserUseCase.execute('viewer-target', 'actor-1', actorRole, 'tenant-1', mockDb)
            ).rejects.toThrow(AuthorizationError);
        }

        expect(mockDb.user.update).not.toHaveBeenCalled();
    });

    it('should throw AuthorizationError when TECHNICIAN or VIEWER attempts to reset password of another user (#98)', async () => {
        mockDb.user.update.mockClear();

        for (const actorRole of ['TECHNICIAN', 'VIEWER'] as const) {
            mockDb.user.findUnique.mockResolvedValueOnce({
                id: 'viewer-target',
                name: 'Viewer Target',
                email: 'viewer@example.com',
                role: 'VIEWER',
                isActive: true,
                tenantId: 'tenant-1',
            });

            await expect(
                ResetPasswordUseCase.execute('viewer-target', undefined, 'actor-1', actorRole, 'tenant-1', mockDb)
            ).rejects.toThrow(AuthorizationError);
        }

        expect(mockDb.user.update).not.toHaveBeenCalled();
    });

    it('should prevent hard deleting user with historical records (#116)', async () => {
        mockDb.user.findUnique.mockReset();
        mockDb.user.delete.mockClear();
        mockDb.user.findUnique.mockResolvedValueOnce({
            id: 'tech-with-history',
            name: 'Tech With History',
            email: 'history@example.com',
            role: 'TECHNICIAN',
            tenantId: 'tenant-1',
            _count: {
                createdInvoices: 2,
                receivedPayments: 0,
                posSales: 1,
                posQuotations: 0,
                cashTransactions: 0,
                creditNotesCreated: 0,
                uploadedAttachments: 0,
                assignedTickets: 3,
            },
        });

        await expect(
            DeleteUserUseCase.execute('tech-with-history', 'tenant-1', 'admin-actor', 'ADMIN', mockDb)
        ).rejects.toThrow('tiene registros históricos asociados (2 factura(s), 1 venta(s) POS, 3 ticket(s) asignados)');

        expect(mockDb.user.delete).not.toHaveBeenCalled();
    });

    it('should delete user via injected IUserRepository when user has no historical dependencies (#114, #116)', async () => {
        const mockUserRepo = {
            findById: vi.fn(),
            findByEmail: vi.fn(),
            findMany: vi.fn(),
            create: vi.fn(),
            update: vi.fn(),
            updateStatus: vi.fn(),
            delete: vi.fn().mockResolvedValueOnce({ id: 'clean-tech' }),
            count: vi.fn(),
        };

        mockDb.user.findUnique.mockResolvedValueOnce({
            id: 'clean-tech',
            name: 'Clean Tech',
            email: 'clean@example.com',
            role: 'TECHNICIAN',
            tenantId: 'tenant-1',
            _count: {
                createdInvoices: 0,
                receivedPayments: 0,
                posSales: 0,
                posQuotations: 0,
                cashTransactions: 0,
                creditNotesCreated: 0,
                uploadedAttachments: 0,
                assignedTickets: 0,
            },
        });
        mockDb.auditLog.create.mockResolvedValueOnce({});

        const deleted = await DeleteUserUseCase.execute(
            'clean-tech',
            'tenant-1',
            'admin-actor',
            'ADMIN',
            mockDb,
            mockUserRepo
        );

        expect(deleted).toEqual({ id: 'clean-tech' });
        expect(mockUserRepo.delete).toHaveBeenCalledWith('clean-tech');
    });
});
