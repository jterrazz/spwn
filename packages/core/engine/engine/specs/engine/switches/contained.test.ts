import { defineCall } from '../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { document } from '../../../../../extension/page.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { nowhere } from '../../../../host/nowhere.ts';
import { composed, listedOn, toldOf } from '../../../__tests__/engine/switches/composed.ts';
import type { Ground } from '../../../__tests__/engine/switches/composed.ts';
import { watched } from '../../../__tests__/engine/switches/watcher.ts';
import { openSwitches, store } from '../../../internal/application/rows.ts';
import { Switches } from '../../../internal/application/switches.ts';

const none = (): Ground => ({ declared: '', follows: '' });

const follows = (declared: string): Ground => ({ declared, follows: 'Machinefile' });

// value: which of the two said a need, in its order: the check of the lines of the file, or the watcher's own.
const saidBy = (needs: string): string[] =>
    [...needs.matchAll(/"check":"(?<check>switches|watching)"/gu)].map(
        (one) => one.groups?.check ?? '',
    );

// value: what the holder did, in its order: `lets go <machine>` for a run of the job that ends its hold, `begins
// <machine>` for a run of the job that would begin one, and `says <machine>` for its line on the overview.
const did: string[] = [];

function told(what: string, name: string): string {
    did.push(`${what} ${name}`);
    return `held on ${name}`;
}

// value: a part that holds something on a machine: one job only ends the hold, which the program lists as releasing, another begins one, and its page says
// a line of the machine.
function holder(): Extension {
    return {
        calls: [
            defineCall({
                command: { on: 'machine', refuses: [] },
                declaration: {
                    answers: wire.document('', { held: wire.bool() }),
                    errors: [],
                    example: 'holder show --on dev',
                    inputs: {},
                    mark: 'reads',
                    name: 'holder.show',
                    summary: 'Say whether the holder holds a machine.',
                },
                run: async () => await Promise.resolve({ held: true }),
            }),
        ],
        jobs: [
            {
                every: 60,
                name: 'guard',
                run: async (_context, machine) => {
                    await Promise.resolve(told('lets go', machine.name()));
                },
                why: 'a job of the proofs',
            },
            {
                every: 60,
                name: 'begin',
                run: async (_context, machine) => {
                    await Promise.resolve(told('begins', machine.name()));
                },
                why: 'a job of the proofs',
            },
        ],
        name: 'holder',
        pages: [
            {
                answers: 'holder.show',
                blocks: () => document({ says: 'the holder' }),
                brief: async (_context, machine) =>
                    await Promise.resolve(told('says', machine.name())),
                icon: 'database',
                id: 'holder',
                order: 9,
                pattern: 'dashboard',
                title: 'Holder',
            },
        ],
        space: machineSpace,
        summary: 'A part of the proofs whose hold must end whatever its switch says.',
    };
}

describe('contained', () => {
    test('one value that cannot be read stops its own extension alone: the others keep the switch their file or their owner gave them', async () => {
        // Given - dev follows a file that turns example off, and two lines that cannot be read
        const { run } = await composed(follows('{"example":"off","gone":"on","probe":"maybe"}'));

        // When - the parts are asked, the watcher is turned off, and the probe is
        const probe = await toldOf(run, 'probe', 'turned', '--on', 'dev');
        const beaten = await toldOf(run, 'engine', 'beat', 'dev');
        const listed = await listedOn(run, 'machine/dev/example');
        const other = await toldOf(run, 'extensions', 'off', 'watcher', '--machine', 'dev');
        const itself = await toldOf(run, 'extensions', 'on', 'probe', '--machine', 'dev');

        // Then - the probe alone is stopped, by its own line, and every other switch reads and turns
        expect(probe[2]).toStartWith(
            'engine.switch-unread: probe on dev: engine.bad-switches: probe: maybe',
        );
        expect([beaten[0], beaten[1].includes('watcher.watch')]).toStrictEqual([0, true]);
        expect(listed).toBe(false);
        expect(other[0]).toBe(0);
        expect(itself).toStrictEqual([2, '', 'engine.bad-switches: probe: maybe']);
    });

    test('each line of a file that is not read is one need of the machine, with every way back', async () => {
        // Given - the same two lines, one of a word that is no switch and one of a newer build
        const { run } = await composed(follows('{"gone":"on","probe":true}'));

        // When - the needs are listed
        const [, needs] = await toldOf(run, 'needs', 'list');

        // Then - each line is said by the file and its name, and what mends it
        expect(needs).toContain('Machinefile: `probe` under `extensions:` is neither on nor off');
        expect(needs).toContain('Machinefile: `gone` under `extensions:` is no extension of this');
        expect(needs).toContain('machinefile unfollow --on dev');
    });

    test('a line that cannot be read of a part with a check and a job is one need, fails no beat, and is mended by its repair', async () => {
        // Given - dev follows a file whose line of the watcher is no switch
        const on = follows('{"watcher":"maybe"}');
        const { beats, run } = await composed(on);
        const alerts: string[] = [];
        const read = async () => {
            const [, needs] = await toldOf(run, 'needs', 'list');
            const [exit] = await toldOf(run, 'engine', 'beat', 'dev');
            return [...saidBy(needs), exit];
        };

        // When - the needs are listed and dev is beaten, before and after the line says `on`
        const before = await read();
        for (const at of [0, 60_000, 120_000]) {
            await beats.tick(background(), at, (one) => {
                alerts.push(one);
            });
        }
        const ran = [...watched];
        on.declared = '{"watcher":"on"}';
        // invariant: the words of the needs are read again behind the first who asks, and said again 100 ms later.
        await toldOf(run, 'needs', 'list');
        await Bun.sleep(200);
        const after = [await read(), watched.includes('job dev')];

        // Then - one need and no failed beat, nothing of it ran, and `on` starts its job and its check again
        expect(before).toStrictEqual(['switches', 0]);
        expect([alerts, ran]).toStrictEqual([[], []]);
        expect(after).toStrictEqual([['watching', 0], true]);
    });

    test('a key `extensions` that names nothing one by one is one need, and starts nothing', async () => {
        // Given - dev follows a file that lists the watcher in place of a line for it
        const { run } = await composed(follows('["watcher"]'));

        // When - the needs are listed, and dev is beaten
        const [, needs] = await toldOf(run, 'needs', 'list');
        const [exit] = await toldOf(run, 'engine', 'beat', 'dev');

        // Then - the need says what is wrong and how to write it, and no check of the watcher says it again
        expect(saidBy(needs)).toStrictEqual(['switches']);
        expect(needs).toContain('Machinefile: what is under `extensions:` is not each extension');
        expect(needs).toContain('write one line per extension under it');
        expect([exit, watched]).toStrictEqual([0, []]);
    });

    test('a file that names no extension of this build is refused by its plan, with the nearest name and every one it holds', async () => {
        // Given - the key `extensions` as the engine gives it to the file
        const { key } = await composed(none());

        // When - it plans a misspelt watcher beside a known name, and a name near none
        const said: string[] = [];
        for (const wanted of ['{"example":"off","watchr":"off"}', '{"telescope":"on"}']) {
            try {
                await key().prepare?.(background(), nowhere, wanted, []);
                said.push('planned');
            } catch (error) {
                said.push(error instanceof Error ? error.message : String(error));
            }
        }

        // Then - each is refused, never said beside a plan that goes on
        expect(said).toStrictEqual([
            'engine.unknown-extension: no extension of this build: `watchr`, the nearest it has is `watcher`',
            'engine.unknown-extension: no extension of this build: `telescope`, which a newer Spwn may know',
        ]);
    });

    test('what only lets a hold go runs while its switch is off or cannot be read, and nothing else of the part does', async () => {
        // Given - the holder on, on dev
        const on = none();
        const { run } = await composed(on, holder());
        const ran: string[][] = [];

        // When - dev is beaten while the holder is on, then off, then unread
        for (const declared of ['{}', '{"holder":"off"}', '{"holder":"maybe"}']) {
            Object.assign(on, follows(declared));
            did.splice(0);
            await toldOf(run, 'engine', 'beat', 'dev');
            ran.push([...did]);
        }

        // Then - the hold may end each time, and a new one begins only while the holder is on
        expect(ran).toStrictEqual([
            ['lets go dev', 'begins dev'],
            ['lets go dev'],
            ['lets go dev'],
        ]);
    });

    test('the overview reads the line of a page only while its extension is on', async () => {
        // Given - the briefs the engine hands the overview
        const on = none();
        const { briefs } = await composed(on, holder());
        const brief = briefs().find((one) => one.id === 'holder');
        const said: string[] = [];

        // When - the holder is on, off, then unread
        for (const declared of ['{}', '{"holder":"off"}', '{"holder":"maybe"}']) {
            Object.assign(on, follows(declared));
            said.push(
                await (brief?.on?.(background(), 'dev') ?? Promise.resolve('unasked'))
                    .then(String)
                    .catch((error: unknown) => String(error).slice(0, 34)),
            );
        }

        // Then - it is on, off, and said unread
        expect(said).toStrictEqual(['true', 'false', 'FailureError: engine.switch-unread']);
    });

    test('the plan of a switch says a row that cannot be read is written again, and a hold still left is let go again', async () => {
        // Given - a watcher that lets something go, off on dev, and a probe whose row is damaged
        const shelf = inProcess();
        const encoder = new TextEncoder();
        shelf.plant(store.name, 'dev/watcher', encoder.encode('{"kind":"switch","on":false}'));
        shelf.plant(store.name, 'dev/probe', encoder.encode('garbage'));
        const switches = new Switches({
            book: () => openSwitches(shelf),
            declared: async () => await Promise.resolve(['', '', false] as const),
            leaves: ['watcher'],
            locate: async (_context, name) => await Promise.resolve(name),
            names: ['probe', 'watcher'],
            opted: [],
        });
        const plan = switches.foretold(false);

        // When - turning each off is planned
        const again = await plan(background(), { extension: 'watcher', machine: 'dev' });
        const unread = await plan(background(), { extension: 'probe', machine: 'dev' });

        // Then - the first tries what is left again, the second says the row is written again
        expect(again.steps).toStrictEqual([
            'watcher is already off on dev',
            'it is asked again to let go of anything it still keeps alive there',
        ]);
        expect(unread.steps[0]).toBe(
            'the switch of probe on dev could not be read: it is written again, off',
        );
    });
});
