import { createHash } from 'node:crypto';

import type { Digest } from '../../application/gateway/digest.ts';

// value: the SHA-256 of a text, drawn from the bytes it is written in.
export const sha256: Digest = (text) => createHash('sha256').update(text).digest('hex');
