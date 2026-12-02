import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { FinanceCategoriesService } from './finance-categories.service';
import type { FinanceActor } from './finances.service';
import { PrismaService } from '../prisma/prisma.service';

describe('FinanceCategoriesService', () => {
  const admin: FinanceActor = { userId: 'u1', role: 'ADMIN' };
  const member: FinanceActor = { userId: 'u2', role: 'USER' };

  const prisma = {
    financeCustomCategory: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      deleteMany: jest.fn(),
    },
  };
  const service = new FinanceCategoriesService(
    prisma as unknown as PrismaService,
  );

  beforeEach(() => jest.clearAllMocks());

  it('lists the band’s own categories with the key entries store', async () => {
    prisma.financeCustomCategory.findMany.mockResolvedValue([
      { id: 'c1', name: 'Van repairs' },
    ]);
    await expect(service.list('b1', member)).resolves.toEqual([
      { id: 'c1', name: 'Van repairs', key: 'custom:Van repairs' },
    ]);
  });

  it('lets any member add one', async () => {
    prisma.financeCustomCategory.findFirst.mockResolvedValue(null);
    prisma.financeCustomCategory.create.mockResolvedValue({
      id: 'c1',
      name: 'Van repairs',
    });
    await expect(
      service.create('b1', member, { name: 'Van repairs' }),
    ).resolves.toMatchObject({ key: 'custom:Van repairs' });
    expect(prisma.financeCustomCategory.create).toHaveBeenCalledWith({
      data: { boardId: 'b1', name: 'Van repairs' },
    });
  });

  it('hands back the one the band has when the name differs only in case', async () => {
    prisma.financeCustomCategory.findFirst.mockResolvedValue({
      id: 'c1',
      name: 'Van repairs',
    });
    await expect(
      service.create('b1', member, { name: 'van REPAIRS' }),
    ).resolves.toMatchObject({ id: 'c1', name: 'Van repairs' });
    expect(prisma.financeCustomCategory.create).not.toHaveBeenCalled();
  });

  it('won’t copy a built-in category', async () => {
    await expect(
      service.create('b1', admin, { name: 'gear' }),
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
});
