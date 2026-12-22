import { settled } from '@spwn/test/double';

import { wordsOf } from '../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import { strict } from '../../../../../extension/strict.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { changed } from '../../../contract/documents.ts';
import { installing, recordOf, removal, zed } from '../__setup__/bench.ts';
import { inWorld } from '../__setup__/store.ts';

const tool = '@fleet/tool';
const names = { brew: 'jq', cask: 'zed' } as const;

type Side = keyof typeof names;

type World = ReturnType<typeof inWorld>;

function held(side: Side): string {
    return `${side === 'brew' ? 'formula' : 'cask'}:${names[side]}`;
}

function nothing(_line: string): void {
    // value: nothing happens on the machine as a line is asked.
}

// value: every call the Mac and its shelf are asked, the one of a number failing once, and Homebrew's answers to a
// removal, which the world does not give.
function watched(dev: World) {
    const { run } = dev;
    const on = { calls: [] as string[], failing: 0, when: nothing };
    const call = (line: string): boolean => {
        on.calls.push(line);
        on.when(line);
        return on.calls.length === on.failing;
    };
    Object.defineProperty(dev, 'run', {
        value: async (...args: Parameters<typeof run>) => {
            const line = wordsOf(args).join(' ');
            if (call(line)) {
                return { exit: 1, output: '' };
            }
            if (line.includes('brew uninstall ')) {
                dev.held.delete(held(line.includes('--formula') ? 'brew' : 'cask'));
                return { exit: 0, output: '' };
            }
            return line.startsWith('brew uses --installed ')
                ? { exit: 0, output: '' }
                : await run(...args);
        },
    });
    dev.shelf.putting = () => {
        if (call('put')) {
            throw new Error('disk full');
        }
    };
    return on;
}

// value: a Mac whose tool was installed by one side of Homebrew, and whose plugin now offers both.
async function mover(from: Side) {
    const to: Side = from === 'brew' ? 'cask' : 'brew';
    const beside = new Map([[tool, zed.replace('cask: zed', `${from}: ${names[from]}`)]]);
    const dev = inWorld('bare macos', { beside, store: false });
    dev.held.add('brew');
    const [exit] = await dev.command(...installing(tool));
    if (exit !== 0) {
        throw new Error('the first install failed');
    }
    beside.set(tool, zed.replace('cask: zed', 'cask: zed\n        brew: jq'));
    const on = watched(dev);
    return {
        calls: on.calls,
        dev,
        // value: the call of that number, from the next one on, fails once; 0 for none.
        failAt: (at: number) => {
            on.calls.length = 0;
            on.failing = at;
        },
        // value: what happens on the machine as a line is asked.
        during: (happens: (line: string) => void) => {
            on.when = happens;
        },
        has: (side: Side) => dev.held.has(held(side)),
        put: (side: Side) => {
            dev.held.delete(held(side));
            dev.held.add(held(side));
        },
        move: async () => await dev.command('plugins', 'move', '--on', 'dev', tool, '--to', to),
        remove: async () => await dev.command(...removal(tool)),
        to,
        tool,
    };
}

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

            // Then - install, record, uninstall; the answer says both steps, and the new copy is Spwn's to take back
            expect([exit, stood]).toStrictEqual([0, [false, true]]);
            expect(order.map((line) => verb(line) || line)).toStrictEqual([
                'install',
                'put',
                'uninstall',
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
