const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) {
    return `[${value.map(stableJson).join(',')}]`;
  }
  if (value !== null && typeof value === 'object') {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
    return `{${entries
      .map(([key, child]) => `${JSON.stringify(key)}:${stableJson(child)}`)
      .join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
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
