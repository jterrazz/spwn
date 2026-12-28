import { settled } from '@spwn/test/double';

import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { recordOf } from '../../../__tests__/plugin/bench.ts';
import { mover } from '../../../__tests__/plugin/ownership/mover.adapter.ts';
import type { Side } from '../../../__tests__/plugin/ownership/mover.adapter.ts';
import { changed } from '../../../contract/documents.ts';

const context = background();
const sides: readonly Side[] = ['brew', 'cask'];

function verb(line: string): string {
    return / (?<verb>install|uninstall) /u.exec(line)?.groups?.verb ?? '';
}

afterEach(settled);

describe('move', () => {
    test.each(sides)(
        'from %s, the new copy is installed and recorded before the old one goes',
        async (from) => {
            // Given - a tool Spwn installed
            const one = await mover(from);

            // When - it is moved, then removed
            one.failAt(0);
            const [exit, output] = await one.move();
            const order = one.calls.filter((line) => line === 'put' || verb(line) !== '');
            const record = await recordOf(one.dev.shelf, context, one.tool);
            const stood = [one.has(from), one.has(one.to)];
            const [removed] = await one.remove();

            // Then - the move is noted, then install, record, uninstall, and the note goes; the answer says both steps, and the new copy is Spwn's to take back
            expect([exit, stood]).toStrictEqual([0, [false, true]]);
            expect(order.map((line) => verb(line) || line)).toStrictEqual([
                'put',
                'install',
                'put',
                'uninstall',
                'put',
            ]);
            expect(strict(output, changed).steps).toHaveLength(2);
            expect([record?.way, record?.receipts?.length]).toStrictEqual([one.to, 1]);
            expect([removed, one.has(one.to)]).toStrictEqual([0, false]);
        },
    );

    test.each(sides)(
        'from %s, a move asked for its plan says both steps it then runs, and moves nothing',
        async (from) => {
            // Given - a tool Spwn installed
            const one = await mover(from);
            one.failAt(0);

            // When - the move is asked for its plan, then runs
            const words = ['plugins', 'move', '--on', 'dev', one.tool, '--to', one.to];
            const [exit, plan] = await one.dev.command(...words, '--plan');
            const during = one.calls.filter((line) => line === 'put' || verb(line) !== '');
            const stood = [one.has(from), one.has(one.to)];
            const [, output] = await one.move();

            // Then - the steps the move says it ran, the old copy untouched by the plan
            expect([exit, during, stood]).toStrictEqual([0, [], [true, false]]);
            const steps = strict(output, changed).steps.map(
                (step) => `${step.plugin}: ${step.does}`,
            );
            expect(JSON.parse(plan)).toMatchObject({ steps });
        },
    );

    test.each(sides)(
        'from %s, one failure at any call leaves a working copy, and a retry finishes the move',
        async (from) => {
            // Given - every call of a move that succeeds
            const healthy = await mover(from);
            healthy.failAt(0);
            await healthy.move();
            const count = healthy.calls.length;
            expect(count).toBeGreaterThan(5);

            // When - each call alone fails, then the move is asked again
            const told = [];
            for (let at = 1; at <= count; at += 1) {
                const one = await mover(from);
                one.failAt(at);
                const [exit, , said] = await one.move();
                const [kept, brought] = [one.has(from), one.has(one.to)];
                one.failAt(0);
                const [again] = await one.move();
                told.push({
                    at,
                    finished: again === 0 && one.has(one.to),
                    said: exit === 0 || kept || said.includes('installed by'),
                    stands: kept || brought,
                });
            }

            // Then - a copy always stands, a refusal before the new one is recorded keeps the old, and the retry ends well
            expect(told).toStrictEqual(
                told.map(({ at }) => ({ at, finished: true, said: true, stands: true })),
            );
        },
        60_000,
    );

    test.each(sides)(
        'from %s, a copy the owner reinstalled under the same name stays, whenever he did',
        async (from) => {
            // Given - his reinstall before the move, and his reinstall while the new copy installs
            const before = await mover(from);
            before.put(from);
            const during = await mover(from);
            during.during((line) => {
                if (verb(line) === 'install') {
                    during.put(from);
                }
            });

            // When - each is moved
            const [exit, output] = await before.move();
            const [refused, , said] = await during.move();

            // Then - both copies stand, and each answer names the one that was left
            expect([exit, before.has(from), before.has(before.to)]).toStrictEqual([0, true, true]);
            expect(strict(output, changed).notices?.join('\n')).toContain('changed');
            expect([refused, during.has(from), during.has(during.to)]).toStrictEqual([
                1,
                true,
                true,
            ]);
            expect(said).toContain('is still there');
        },
    );

    test('a destination that cannot be installed says the copy in use is untouched', async () => {
        // Given - a tool installed by a formula, and a cask that fails
        const one = await mover('brew');
        one.dev.fails.add(
            'env HOMEBREW_NO_AUTO_UPDATE=1 HOMEBREW_NO_AUTOREMOVE=1 brew install --cask',
        );
        const before = await recordOf(one.dev.shelf, context, one.tool);

        // Then - refused in those words, with its record as it was
        const [exit, , said] = await one.move();
        expect([exit, one.has('brew'), one.has('cask')]).toStrictEqual([1, true, false]);
        expect(said).toContain(`${one.tool}: the copy installed by brew is untouched`);
        const after = await recordOf(one.dev.shelf, context, one.tool);
        expect(after).toStrictEqual(before);
    });
});
