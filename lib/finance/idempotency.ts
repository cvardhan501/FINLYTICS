export function isDuplicateKeyError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const errObj = error as { code?: unknown; cause?: { code?: unknown } };
  return errObj.code === 11000 || errObj.cause?.code === 11000;
}
