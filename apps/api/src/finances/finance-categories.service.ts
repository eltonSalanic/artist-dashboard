import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  builtInCategoryNamed,
  can,
  categoryLabel,
  customCategoryKey,
  parseCustomCategory,
  type CreateFinanceCategoryDto,
  type FinanceKind,
  type FinanceCustomCategoryDto,
} from '@artist/shared';
import { PrismaService } from '../prisma/prisma.service.js';
import type { FinanceActor } from './finances.service.js';

const toDto = (row: {
  id: string;
  kind: FinanceKind;
  name: string;
}): FinanceCustomCategoryDto => ({
  id: row.id,
  kind: row.kind,
  name: row.name,
  key: customCategoryKey(row.kind, row.name),
});

/**
 * A band's own expense and income categories, offered beside the built-in
 * ones (a name can exist once per kind). Anyone
 * who can log money can add one, since whoever is holding the receipt is the
 * one who knows what it was for; only admins take one off the list. Entries
 * store the name (`custom:<name>` or `custom-income:<name>`), so taking one off never rewrites history.
 */
@Injectable()
export class FinanceCategoriesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(
    boardId: string,
    actor: FinanceActor,
  ): Promise<FinanceCustomCategoryDto[]> {
    this.require(actor, 'finance.view');
    const rows = await this.prisma.financeCustomCategory.findMany({
      where: { boardId },
      orderBy: [{ kind: 'asc' }, { name: 'asc' }],
    });
    return rows.map(toDto);
  }

  /**
   * Adding a name the band already has for that kind (in any case) hands
   * back the one it has, so two people adding "Van repairs" end up with one.
   */
  async create(
    boardId: string,
    actor: FinanceActor,
    dto: CreateFinanceCategoryDto,
  ): Promise<FinanceCustomCategoryDto> {
    this.require(actor, 'finance.create');
    const builtIn = builtInCategoryNamed(dto.kind, dto.name);
    if (builtIn) {
      throw new BadRequestException(
        `“${categoryLabel(builtIn)}” is already a category`,
      );
    }
    const existing = await this.findNamed(boardId, dto.kind, dto.name);
    if (existing) return toDto(existing);
    try {
      return toDto(
        await this.prisma.financeCustomCategory.create({
          data: { boardId, kind: dto.kind, name: dto.name },
        }),
      );
    } catch (error) {
      // Someone added the same name a moment ago.
      const raced = await this.findNamed(boardId, dto.kind, dto.name);
      if (raced) return toDto(raced);
      throw error;
    }
  }

  /** Off the list. Entries already filed under it keep it. */
  async remove(boardId: string, actor: FinanceActor, categoryId: string) {
    this.require(actor, 'finance.manage');
    const { count } = await this.prisma.financeCustomCategory.deleteMany({
      where: { id: categoryId, boardId },
    });
    if (count === 0) throw new NotFoundException('Category not found');
    return { ok: true };
  }

  /**
   * A new or changed entry may only use a built-in key or a category on the
   * band's list, so a typo in an API call can't invent one.
   */
  async assertUsable(boardId: string, key: string) {
    const custom = parseCustomCategory(key);
    if (!custom) return;
    const { kind, name } = custom;
    const found = await this.prisma.financeCustomCategory.findFirst({
      where: { boardId, kind, name },
      select: { id: true },
    });
    if (!found) {
      throw new BadRequestException(
        `“${name}” isn’t one of this band’s categories`,
      );
    }
  }

  private findNamed(boardId: string, kind: FinanceKind, name: string) {
    return this.prisma.financeCustomCategory.findFirst({
      where: { boardId, kind, name: { equals: name, mode: 'insensitive' } },
    });
  }

  private require(actor: FinanceActor, action: Parameters<typeof can>[1]) {
    if (!can(actor.role, action)) {
      throw new ForbiddenException('Only board admins can do that');
    }
  }
}
