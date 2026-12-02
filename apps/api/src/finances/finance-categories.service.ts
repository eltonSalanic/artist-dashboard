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
  isCustomCategory,
  type CreateFinanceCategoryDto,
  type FinanceCustomCategoryDto,
} from '@artist/shared';
import { PrismaService } from '../prisma/prisma.service';
import type { FinanceActor } from './finances.service';

const toDto = (row: { id: string; name: string }): FinanceCustomCategoryDto => ({
  id: row.id,
  name: row.name,
  key: customCategoryKey(row.name),
});

/**
 * A band's own expense categories, offered beside the built-in ones. Anyone
 * who can log money can add one, since whoever is holding the receipt is the
 * one who knows what it was for; only admins take one off the list. Entries
 * store the name (`custom:<name>`), so taking one off never rewrites history.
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
      orderBy: { name: 'asc' },
    });
    return rows.map(toDto);
  }

  /**
   * Adding a name the band already has (in any case) hands back the one it
   * has, so two people adding "Van repairs" end up with one category.
   */
  async create(
    boardId: string,
    actor: FinanceActor,
    dto: CreateFinanceCategoryDto,
  ): Promise<FinanceCustomCategoryDto> {
    this.require(actor, 'finance.create');
    const builtIn = builtInCategoryNamed('EXPENSE', dto.name);
    if (builtIn) {
      throw new BadRequestException(
        `“${categoryLabel(builtIn)}” is already a category`,
      );
    }
    const existing = await this.findNamed(boardId, dto.name);
    if (existing) return toDto(existing);
    try {
      return toDto(
        await this.prisma.financeCustomCategory.create({
          data: { boardId, name: dto.name },
        }),
      );
    } catch (error) {
      // Someone added the same name a moment ago.
      const raced = await this.findNamed(boardId, dto.name);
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
    if (!isCustomCategory(key)) return;
    const name = categoryLabel(key);
    const found = await this.prisma.financeCustomCategory.findFirst({
      where: { boardId, name },
      select: { id: true },
    });
    if (!found) {
      throw new BadRequestException(
        `“${name}” isn’t one of this band’s categories`,
      );
    }
  }

  private findNamed(boardId: string, name: string) {
    return this.prisma.financeCustomCategory.findFirst({
      where: { boardId, name: { equals: name, mode: 'insensitive' } },
    });
  }

  private require(actor: FinanceActor, action: Parameters<typeof can>[1]) {
    if (!can(actor.role, action)) {
      throw new ForbiddenException('Only board admins can do that');
    }
  }
}
