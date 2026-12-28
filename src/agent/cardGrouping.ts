import type { ActionCard } from '@/domain/types';

export type DisplayCardGroup =
  | { kind: 'tier1'; key: string; card: ActionCard }
  | { kind: 'tier2_single'; key: string; card: ActionCard }
  | { kind: 'tier2_batch'; key: string; toolName: string; cards: ActionCard[] };

const BATCH_TITLES: Record<string, string> = {
  delete_reminder: '批量删除提醒',
  update_reminder: '批量修改提醒',
  create_reminder: '批量创建强提醒',
  delete_memo: '批量删除备忘',
  update_memo: '批量修改备忘',
  update_or_delete_memory: '批量处理记忆',
};

/**
 * 将同一消息内相同 toolName 的 Tier 2 卡片合并为 1 组批量确认卡（保持首次出现位置顺序）。
 * Tier 1 卡片与单条 Tier 2 卡片保持原样展示。
 */
export function groupActionCards(cards: ActionCard[]): DisplayCardGroup[] {
  const tier2Buckets = new Map<string, ActionCard[]>();
  for (const card of cards) {
    if (card.tier === 'tier2') {
      const bucket = tier2Buckets.get(card.toolName);
      if (bucket) {
        bucket.push(card);
      } else {
        tier2Buckets.set(card.toolName, [card]);
      }
    }
  }

  const emittedBatchTools = new Set<string>();
  const groups: DisplayCardGroup[] = [];

  for (const card of cards) {
    if (card.tier === 'tier1') {
      groups.push({ kind: 'tier1', key: card.cardId, card });
      continue;
    }

    const bucket = tier2Buckets.get(card.toolName) ?? [card];
    if (bucket.length < 2) {
      groups.push({ kind: 'tier2_single', key: card.cardId, card });
      continue;
    }

    if (emittedBatchTools.has(card.toolName)) continue;
    emittedBatchTools.add(card.toolName);
    groups.push({
      kind: 'tier2_batch',
      key: `batch:${card.toolName}:${bucket[0].cardId}`,
      toolName: card.toolName,
      cards: bucket,
    });
  }

  return groups;
}

export function isDestructiveCard(card: ActionCard): boolean {
  if (card.toolName.startsWith('delete_')) return true;
  if (card.toolName === 'update_or_delete_memory' && card.args?.action === 'delete') return true;
  return false;
}

export function formatBatchItemLabel(card: ActionCard): { primary: string; detail?: string } {
  if (isDestructiveCard(card)) {
    const before = card.diffPreview?.[0]?.before?.trim();
    return { primary: before || card.summary };
  }

  const detailParts = (card.diffPreview ?? [])
    .map((row) => {
      if (row.before && row.after) return `${row.label}: ${row.before} → ${row.after}`;
      if (row.after) return `${row.label}: ${row.after}`;
      return '';
    })
    .filter(Boolean);

  return {
    primary: card.summary,
    detail: detailParts.length > 0 ? detailParts.join(' · ') : undefined,
  };
}

export function getBatchHeaderTitle(cards: ActionCard[]): string {
  const first = cards[0];
  if (!first) return '批量操作';
  const mapped = BATCH_TITLES[first.toolName];
  if (mapped) return mapped;
  return first.title.startsWith('批量') ? first.title : `批量${first.title}`;
}
