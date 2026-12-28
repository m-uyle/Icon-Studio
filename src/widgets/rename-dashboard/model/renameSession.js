import { reindexQueueSelection } from "../../../entities/icon/index.js";

/**
 * Sorts `state.batchQueue` while preserving active and compared icon selections.
 */
export const sortQueueWithSelection = (state, comparator) => {
  if (!comparator || state.batchQueue.length < 2) {
    return false;
  }
  const activeId = state.batchQueue[state.batchIndex]?.id ?? null;
  const comparedIds = new Set(
    [...state.selectedCompareIndices]
      .map((i) => state.batchQueue[i]?.id)
      .filter(Boolean)
  );

  state.batchQueue.sort(comparator);
  reindexQueueSelection(state, activeId, comparedIds);
  return true;
};

/**
 * Builds an index comparator matching the saved initial session order.
 */
export const createInitialOrderComparator = (initialOrder) => {
  const orderMap = new Map(initialOrder.map((id, idx) => [id, idx]));
  return (a, b) => (orderMap.get(a.id) ?? 0) - (orderMap.get(b.id) ?? 0);
};
