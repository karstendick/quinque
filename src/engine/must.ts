/** For lookups that cannot miss. If one does, that is a bug, so fail here and not somewhere later. */
export function must<T>(value: T | undefined): T {
  if (value === undefined)
    throw new Error('Expected a value, found none');
  return value;
}
