import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { FinanceCategoriesService } from './finance-categories.service.js';
import type { FinanceActor } from './finances.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('FinanceCategoriesService', () => {
  const admin: FinanceActor = { userId: 'u1', role: 'ADMIN' };
  const member: FinanceActor = { userId: 'u2', role: 'USER' };

  const prisma = {
    financeCustomCategory: {
      findMany: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      deleteMany: vi.fn(),
    },
  };
  const service = new FinanceCategoriesService(
    prisma as unknown as PrismaService,
  );

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('lists the band’s own categories of both kinds with the key entries store', async () => {
    prisma.financeCustomCategory.findMany.mockResolvedValue([
      { id: 'c1', kind: 'EXPENSE', name: 'Van repairs' },
      { id: 'c2', kind: 'INCOME', name: 'Patreon' },
    ]);
    await expect(service.list('b1', member)).resolves.toEqual([
      {
        id: 'c1',
        kind: 'EXPENSE',
        name: 'Van repairs',
        key: 'custom:Van repairs',
      },
      {
        id: 'c2',
        kind: 'INCOME',
        name: 'Patreon',
        key: 'custom-income:Patreon',
      },
    ]);
  });

  it('lets any member add one', async () => {
    prisma.financeCustomCategory.findFirst.mockResolvedValue(null);
    prisma.financeCustomCategory.create.mockResolvedValue({
      id: 'c1',
      kind: 'EXPENSE',
      name: 'Van repairs',
    });
    await expect(
      service.create('b1', member, { kind: 'EXPENSE', name: 'Van repairs' }),
    ).resolves.toMatchObject({ key: 'custom:Van repairs' });
    expect(prisma.financeCustomCategory.create).toHaveBeenCalledWith({
      data: { boardId: 'b1', kind: 'EXPENSE', name: 'Van repairs' },
    });
  });

  it('adds an income category under its own key', async () => {
    prisma.financeCustomCategory.findFirst.mockResolvedValue(null);
    prisma.financeCustomCategory.create.mockResolvedValue({
      id: 'c2',
      kind: 'INCOME',
      name: 'Patreon',
    });
    await expect(
      service.create('b1', member, { kind: 'INCOME', name: 'Patreon' }),
    ).resolves.toMatchObject({ kind: 'INCOME', key: 'custom-income:Patreon' });
    expect(prisma.financeCustomCategory.create).toHaveBeenCalledWith({
      data: { boardId: 'b1', kind: 'INCOME', name: 'Patreon' },
    });
  });

  it('hands back the one the band has when the name differs only in case', async () => {
    prisma.financeCustomCategory.findFirst.mockResolvedValue({
      id: 'c1',
      kind: 'EXPENSE',
      name: 'Van repairs',
    });
    await expect(
      service.create('b1', member, { kind: 'EXPENSE', name: 'van REPAIRS' }),
    ).resolves.toMatchObject({ id: 'c1', name: 'Van repairs' });
    expect(prisma.financeCustomCategory.create).not.toHaveBeenCalled();
  });

  it('only looks for a duplicate within the same kind', async () => {
    prisma.financeCustomCategory.findFirst.mockResolvedValue(null);
    prisma.financeCustomCategory.create.mockResolvedValue({
      id: 'c3',
      kind: 'INCOME',
      name: 'Van repairs',
    });
    await service.create('b1', member, { kind: 'INCOME', name: 'Van repairs' });
    expect(prisma.financeCustomCategory.findFirst).toHaveBeenCalledWith({
      where: {
        boardId: 'b1',
        kind: 'INCOME',
        name: { equals: 'Van repairs', mode: 'insensitive' },
      },
    });
  });

  it('won’t copy a built-in category of the same kind', async () => {
    await expect(
      service.create('b1', admin, { kind: 'EXPENSE', name: 'gear' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.create('b1', admin, { kind: 'INCOME', name: 'show FEE' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('only lets admins take one off the list', async () => {
    await expect(service.remove('b1', member, 'c1')).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    prisma.financeCustomCategory.deleteMany.mockResolvedValue({ count: 1 });
    await expect(service.remove('b1', admin, 'c1')).resolves.toEqual({
      ok: true,
    });
    expect(prisma.financeCustomCategory.deleteMany).toHaveBeenCalledWith({
      where: { id: 'c1', boardId: 'b1' },
    });
  });

  it('lets built-in keys through without a lookup', async () => {
    await service.assertUsable('b1', 'GEAR');
    expect(prisma.financeCustomCategory.findFirst).not.toHaveBeenCalled();
  });

  it('checks a custom key against the band’s list for its kind', async () => {
    prisma.financeCustomCategory.findFirst.mockResolvedValue({ id: 'c2' });
    await service.assertUsable('b1', 'custom-income:Patreon');
    expect(prisma.financeCustomCategory.findFirst).toHaveBeenCalledWith({
      where: { boardId: 'b1', kind: 'INCOME', name: 'Patreon' },
      select: { id: true },
    });
    prisma.financeCustomCategory.findFirst.mockResolvedValue(null);
    await expect(
      service.assertUsable('b1', 'custom-income:Nope'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
