import type { Need } from '../../contract/findings.ts';
import { basis, written } from '../domain/rank.ts';
import type { Draft } from '../domain/rank.ts';
import type { Digest } from './gateway/digest.ts';

// value: what gives a need its id: the first eight letters of the sum of what it says.
export type Identify = (draft: Draft) => Need;

export function identifier(digest: Digest): Identify {
    return (draft) => written(draft, digest(basis(draft)).slice(0, 8));
}
