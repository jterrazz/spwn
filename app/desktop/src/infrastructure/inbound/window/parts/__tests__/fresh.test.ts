import { describe, expect, test } from 'vitest';

import type { Read } from '../../../../../application/fleet/read.ts';
import { fresh } from '../fresh.ts';

describe('fresh', () => {
    test.each(['later', 'at once'])('a list read %s decides once', (when) => {
        // Given - a list kept from before, then two answers of the engine
        const heard: ((read: Read<string>) => void)[] = [];
        const decided: unknown[] = [];
        let open = 1;
        const answer = (value: string): Read<string> => ({
            at: 1,
            kept: false,
            kind: 'read',
            value,
        });
        fresh<string>(
            (hear) => {
                heard.push(hear);
                hear({ at: 1, kept: true, kind: 'read', value: 'old' });
                if (when === 'at once') {
                    hear(answer('new'));
                }
                return () => {
                    open -= 1;
                };
            },
            (read) => {
                decided.push(read.kind === 'read' ? read.value : read.kind);
            },
        );
        heard[0]?.(answer('new'));
        heard[0]?.(answer('newer'));

        // Then - on the first new one, and the list is followed no more
        expect(decided).toStrictEqual(['new']);
        expect(open).toBeLessThan(1);
    });
});
