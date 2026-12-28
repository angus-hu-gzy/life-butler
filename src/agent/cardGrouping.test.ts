import { describe, expect, it } from 'vitest';
import type { ActionCard } from '@/domain/types';
import {
  formatBatchItemLabel,
  getBatchHeaderTitle,
  groupActionCards,
  isDestructiveCard,
} from '@/agent/cardGrouping';

function makeCard(overrides: Partial<ActionCard> & Pick<ActionCard, 'cardId' | 'toolName' | 'tier'>): ActionCard {
  return {
    status: overrides.tier === 'tier1' ? 'executed' : 'pending_confirm',
    title: '删除提醒',
    summary: '确定删除？',
    args: {},
    ...overrides,
  };
}

describe('cardGrouping', () => {
  it('keeps single tier1 and single tier2 cards standalone', () => {
    const cards: ActionCard[] = [
      makeCard({ cardId: 'c1', toolName: 'create_memo', tier: 'tier1', title: '已创建备忘' }),
      makeCard({ cardId: 'c2', toolName: 'delete_reminder', tier: 'tier2', title: '删除提醒' }),
    ];
    const groups = groupActionCards(cards);
    expect(groups.map((g) => g.kind)).toEqual(['tier1', 'tier2_single']);
  });

  it('merges same-type tier2 cards at first occurrence order and keeps other types separate', () => {
    const cards: ActionCard[] = [
      makeCard({ cardId: 'r1', toolName: 'delete_reminder', tier: 'tier2', summary: '删 A' }),
      makeCard({ cardId: 'm1', toolName: 'create_memo', tier: 'tier1', title: '记备忘' }),
      makeCard({ cardId: 'r2', toolName: 'delete_reminder', tier: 'tier2', summary: '删 B' }),
      makeCard({ cardId: 'dm1', toolName: 'delete_memo', tier: 'tier2', title: '删除备忘', summary: '删备忘 1' }),
      makeCard({ cardId: 'r3', toolName: 'delete_reminder', tier: 'tier2', summary: '删 C' }),
      makeCard({ cardId: 'dm2', toolName: 'delete_memo', tier: 'tier2', title: '删除备忘', summary: '删备忘 2' }),
    ];
    const groups = groupActionCards(cards);
    expect(groups.map((g) => g.kind)).toEqual([
      'tier2_batch',
      'tier1',
      'tier2_batch',
    ]);
    if (groups[0].kind === 'tier2_batch') {
      expect(groups[0].toolName).toBe('delete_reminder');
      expect(groups[0].cards.map((c) => c.cardId)).toEqual(['r1', 'r2', 'r3']);
    }
    if (groups[2].kind === 'tier2_batch') {
      expect(groups[2].toolName).toBe('delete_memo');
      expect(groups[2].cards.map((c) => c.cardId)).toEqual(['dm1', 'dm2']);
    }
  });

  it('identifies destructive cards and formats clean batch item labels', () => {
    const delRem = makeCard({
      cardId: 'd1',
      toolName: 'delete_reminder',
      tier: 'tier2',
      summary: '确定删除「学习：错题回顾」？',
      diffPreview: [{ label: '操作', before: '学习：错题回顾', after: '删除' }],
    });
    const delMem = makeCard({
      cardId: 'd2',
      toolName: 'update_or_delete_memory',
      tier: 'tier2',
      args: { action: 'delete' },
      diffPreview: [{ label: '内容', before: '喜欢晚上学编程', after: '删除' }],
    });
    const updMem = makeCard({
      cardId: 'u1',
      toolName: 'update_or_delete_memory',
      tier: 'tier2',
      args: { action: 'update' },
      summary: '更新偏好记忆',
      diffPreview: [{ label: '内容', before: '晚上', after: '早上' }],
    });

    expect(isDestructiveCard(delRem)).toBe(true);
    expect(isDestructiveCard(delMem)).toBe(true);
    expect(isDestructiveCard(updMem)).toBe(false);

    expect(formatBatchItemLabel(delRem)).toEqual({ primary: '学习：错题回顾' });
    expect(formatBatchItemLabel(updMem)).toEqual({
      primary: '更新偏好记忆',
      detail: '内容: 晚上 → 早上',
    });
    expect(getBatchHeaderTitle([delRem])).toBe('批量删除提醒');
  });
});
