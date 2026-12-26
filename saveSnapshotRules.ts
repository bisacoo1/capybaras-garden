const stableJson = (value: unknown, depth = 0): string => {
  // Saves are plain JSON-shaped data; the depth cap keeps a (hypothetical) cyclic or absurdly
  // deep value from overflowing the stack while comparing snapshots for sync.
  if (depth > 100) return '"[truncated]"';
  if (Array.isArray(value)) {
    return `[${value.map((child) => stableJson(child, depth + 1)).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries
      .map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child, depth + 1)}`)
      .join(',')}}`;
  }
  try {
    return JSON.stringify(value) ?? 'null';
  } catch {
    return '"[unserializable]"';
  }
};

export const areSavesEqual = (left: unknown, right: unknown) =>
  stableJson(left) === stableJson(right);

export const resolveSaveForSync = <T>({
  localSave,
  cloudSave,
  baselineSave,
}: {
  localSave: T;
  cloudSave: T | null;
  baselineSave: T;
}): { kind: 'sync-local'; snapshot: T } | { kind: 'restore-cloud'; snapshot: T } => {
  if (
    cloudSave !== null &&
    !areSavesEqual(cloudSave, baselineSave) &&
    !areSavesEqual(cloudSave, localSave)
  ) {
    return { kind: 'restore-cloud', snapshot: cloudSave };
  }
  return { kind: 'sync-local', snapshot: localSave };
};
