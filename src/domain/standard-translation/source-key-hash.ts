import { createHash } from 'node:crypto';

/**
 * What the unique index holds for a `sourceKey`, which can be too long to
 * index. Apart from `match-form`, which the browser loads too, and from the
 * repository, so a seed can use it without the app's database client.
 */
export const sourceKeyHashOf = (sourceKey: string): string => createHash('sha256').update(sourceKey).digest('hex');
