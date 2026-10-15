/** Drops id/timestamps from an update payload so callers can pass whole rows. */
export function cleanUpdates<T extends Record<string, any>>(updates: T): Omit<T, 'id' | 'createdAt' | 'updatedAt'> {
  const { id, createdAt, updatedAt, ...clean } = updates;
  return clean;
}
