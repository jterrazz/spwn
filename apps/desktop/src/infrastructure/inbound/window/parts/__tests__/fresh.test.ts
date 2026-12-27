import { describe, expect, test } from 'vitest';

import type { Read } from '../../../../../application/fleet/read.ts';
import { fresh } from '../fresh.ts';

const answer = (value: string): Read<string> => ({ at: 1, kept: false, kind: 'read', value });

describe('fresh', () => {
    test.each(['later', 'at once'])('a list read %s decides once', (when) => {
        // Given - a list kept from before, then two answers of the engine
        const heard: ((read: Read<string>) => void)[] = [];
        const decided: unknown[] = [];
        let open = 1;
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

    test('a list drawn as old decides only by why it could not be read again', () => {
        // Given - the last list kept, asked again, then not read
        const decided: unknown[] = [];
        const kept = { at: 1, kept: true, kind: 'read', value: 'old' } as const;
        const heard: ((read: Read<string>) => void)[] = [];
        fresh<string>(
            (hear) => {
                heard.push(hear);
                return () => undefined;
            },
            (read) => {
                decided.push(read);
            },
        );
        heard[0]?.({ ...kept, refresh: { kind: 'waiting' } });
        const early = decided.length;
        heard[0]?.({ ...kept, refresh: { kind: 'unread', said: 'no' } });

        // Then - nothing before the failure, and the failure alone after it
        expect(early).toBe(0);
        expect(decided).toStrictEqual([{ kind: 'unread', said: 'no' }]);
    });
});
