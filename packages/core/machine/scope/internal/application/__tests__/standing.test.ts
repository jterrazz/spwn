import { admitting } from '../../../../../engine/device/contract/presented.ts';
import { given, withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Granted } from '../../../contract/scope.ts';
import { looks } from '../../domain/level.ts';
import { Standing } from '../standing.ts';

const creation = 'dev@20261130T000000Z';
const owner = given(background());
const manage = 2;
const paired = { channels: [], fingerprint: 'SHA256:mini', name: 'mini', paired: '' };

// value: what stands for dev over a memory that keeps each act asked of it.
async function standing(damaged = false) {
    const acts: string[] = [];
    const held = new Standing(
        {
            drop: async () => {
                acts.push('drop');
                await Promise.resolve();
            },
            read: async () => await Promise.resolve({ damaged, granted: undefined }),
            write: async (_context, { scopes = [] }: Granted) => {
                acts.push(`write ${scopes.join(',')}`);
                await Promise.resolve();
            },
        },
        {
            disk: async () => await Promise.resolve('mark'),
            find: async () =>
                await Promise.resolve({ by: '', creation, disk: 'mark', id: 'dev', name: 'dev' }),
            now: () => new Date('2026-11-30T00:00:00Z'),
            same: (kept, now) => kept === now,
        },
    );
    return { acts, held, now: await held.now(owner, 'dev', true) };
}

describe('standing', () => {
    test.each([
        ['the owner who said yes', owner, true, ['write machines:manage']],
        ['the owner who said nothing', background(), false, []],
        ['a paired Mac that said yes', admitting(owner, paired), false, []],
        ['a run nobody watches, handed a yes', withheld(owner), false, []],
    ] as const)('a row is written for %s: %#', async (_, context, wrote, done) => {
        // Given - dev, which only looks
        const { acts, held, now } = await standing();

        // When - a step asks for more
        const next = { file: undefined, guarded: false, level: manage };
        const written = await held.write(context, now, next);

        // Then - only the owner's own yes writes
        expect([written, acts]).toStrictEqual([wrote, [...done]]);
    });

    test('a damaged row is written over, and dropped only when nothing is left to keep', async () => {
        // Given - a row that cannot be read
        const { acts, held, now } = await standing(true);

        // When - it is written with a scope, then with nothing
        await held.write(owner, now, { file: undefined, guarded: false, level: manage });
        await held.write(owner, now, { file: undefined, guarded: false, level: looks });

        // Then - one act each
        expect(acts).toStrictEqual(['write machines:manage', 'drop']);
    });
});
