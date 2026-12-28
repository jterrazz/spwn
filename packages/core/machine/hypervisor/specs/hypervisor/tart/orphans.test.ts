import { settled } from '@spwn/test/double';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { Command, Ending, Ran } from '../../../../../engine/system/contract/local.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Disk } from '../../../__tests__/environment/disk.ts';
import { Runner } from '../../../__tests__/environment/runner.adapter.ts';
import { disk } from '../../../__tests__/hypervisor/disk.adapter.ts';
import { binary, configured, data } from '../../../__tests__/hypervisor/places.ts';
import { hosting, none } from '../../../__tests__/hypervisor/told.ts';
import { workingOn } from '../../../contract/work.ts';
import { createTart } from '../../../internal/infrastructure/tart/own.ts';
import type { Tart } from '../../../internal/infrastructure/tart/tart.ts';

const context = background();

type Row = { readonly parent: number; readonly started: string; readonly words: string };

// value: the pid every run of the runner's double is given, and the engine that starts it.
const pid = 4242;
const engine = 900;
const start = 'Thu Dec 24 10:00:00 2026';

// value: the processes of a computer, each by its pid, as its `ps` says them; a signal to a group ends the one that
// leads it, and `outlasts` holds the signals they ignore. `signals` is what was sent, `lists` the lists of `tart`.
class Processes {
    readonly rows = new Map<number, Row>();
    readonly signals: string[] = [];
    readonly outlasts = new Set<Ending>();
    lists = 0;
    readonly #tart: (command: Command) => Promise<Ran> | Ran;

    constructor(tart: (command: Command) => Promise<Ran> | Ran = none) {
        this.#tart = tart;
    }

    technology(folder: Disk): Tart {
        const runner = new Runner(
            {
                [binary]: { answers: async (command) => await this.#ran(command) },
                '/bin/ps': { answers: ({ args = [] }) => this.#said(Number(args.at(-1))) },
            },
            (leader, signal) => {
                this.#signalled(leader, signal);
            },
        );
        const technology = createTart(runner, data, binary, hosting);
        technology.reads(folder.files);
        return technology;
    }

    // value: the run a `tart` is while it answers, a child of the engine.
    async #ran(command: Command): Promise<Ran> {
        const args = command.args ?? [];
        if (args[0] === 'list') {
            this.lists += 1;
            return none(command);
        }
        this.rows.set(pid, { parent: engine, started: start, words: [binary, ...args].join(' ') });
        try {
            return await this.#tart(command);
        } finally {
            this.rows.delete(pid);
        }
    }

    #said(asked: number): Ran {
        const row = this.rows.get(asked);
        return row === undefined
            ? { errors: '', exit: 1, output: '' }
            : {
                  errors: '',
                  exit: 0,
                  output: `  ${String(row.parent)} ${row.started} ${row.words}\n`,
              };
    }

    #signalled(leader: number, signal: Ending): void {
        this.signals.push(`${signal} ${String(leader)}`);
        if (!this.outlasts.has(signal)) {
            this.rows.delete(leader);
        }
    }
}

const source =
    'ghcr.io/cirruslabs/macos-tahoe-base@sha256:65c3133a633fda8753cf1f71f2d55727792d534a2125b0032466563dcc8e58fd';
const words = `${binary} clone ${source} macos`;
const kept = `${String(pid)}-${String(Date.parse(`${start} UTC`))}`;
const child = { act: 'fetch', guest: 'macos', parent: engine, pid, started: start, words };
const orphan = { act: 'fetch', guest: 'macos', kept } as const;
const orphaned: Row = { parent: 1, started: start, words };

// value: the runs written down in the engine's folder of data, each as it reads.
function written(folder: Disk): readonly string[] {
    const at = join(folder.root, 'runs');
    return existsSync(at)
        ? readdirSync(at).map((name) => readFileSync(join(at, name), 'utf8'))
        : [];
}

// value: a computer where a clone an earlier engine wrote down is the process given, none when none is.
async function leftBy(row: Row | undefined, document: unknown = child) {
    const processes = new Processes();
    if (row !== undefined) {
        processes.rows.set(pid, row);
    }
    const folder = await disk();
    folder.lay(`runs/${kept}`, JSON.stringify(document), 0o600);
    const { works } = processes.technology(folder);
    return { folder, processes, works };
}

async function failed(done: Promise<unknown>): Promise<boolean> {
    return await done.then(() => false).catch(() => true);
}

// invariant: a clone or a program of a fetch or a build is written down while it lasts, by its pid, its start and its
// words. One whose engine ended is found by the three together, and it alone is ever signalled.
describe('orphans', () => {
    afterEach(settled);

    test('a clone of a fetch is written down from its start to its end, closed to others', async () => {
        // Given - a `tart` whose clone holds until the proof lets it go
        const held = Promise.withResolvers<undefined>();
        const begun = Promise.withResolvers<undefined>();
        const processes = new Processes(async (command) => {
            if (command.args?.[0] === 'clone') {
                begun.resolve(undefined);
                await held.promise;
            }
            return none(command);
        });
        const folder = await disk();
        folder.lay(configured('macos'), '{"os":"darwin"}', 0o600);
        const technology = processes.technology(folder);

        // When - macos is fetched for its fetch, read while the clone holds, and the clone is let go
        const work = workingOn(context, { act: 'fetch', guest: 'macos' });
        const fetching = technology.fetch(work, 'macos', source);
        await begun.promise;
        // hazard: the writer creates a private draft before renaming it to the recorded run.
        while (!folder.there(`runs/${kept}`)) {
            await Bun.sleep(5);
        }
        const during = [written(folder), folder.modeOf(`runs/${kept}`)];
        const listed = await technology.works.left(context);
        held.resolve(undefined);
        await fetching;

        // Then - it was written while it ran, never listed as left by an engine that ended, and nothing stays of it
        expect([during, listed, written(folder)]).toStrictEqual([
            [[JSON.stringify(child)], 0o600],
            [],
            [],
        ]);
    });

    test('a program of a build is written down without what it runs, and one of no image is never written', async () => {
        // Given - a `tart` that says what is written down while it answers
        const seen: (readonly string[])[] = [];
        const folder = await disk();
        const processes = new Processes(async (command) => {
            await Bun.sleep(100);
            seen.push(written(folder));
            return none(command);
        });
        const technology: Tart = processes.technology(folder);

        // When - a program is run in a guest for its build, then in one for no image
        const run = ['/bin/sh', '-c', 'a private word'] as const;
        const work = workingOn(context, { act: 'build', guest: 'build-dev' });
        await technology.exec(work, 'build-dev', run);
        await technology.exec(context, 'dev', run);

        // Then - the first was written by its guest alone, the second not at all
        const [first = [], second] = seen;
        expect([
            first.length,
            first.join('').includes(`exec build-dev"`),
            first.join('').includes('private'),
            second,
        ]).toStrictEqual([1, true, false, []]);
    });

    test.each<[string, readonly Ending[], readonly Ending[]]>([
        ['ends at the first signal', [], ['SIGTERM']],
        ['ignores the first signal is killed', ['SIGTERM'], ['SIGTERM', 'SIGKILL']],
        ['outlasts both is said', ['SIGTERM', 'SIGKILL'], ['SIGTERM', 'SIGKILL']],
    ])(
        'a clone whose engine ended is listed, and one that %s, its layers taken back once it ended',
        async (_, outlasts, sent) => {
            // Given - the clone an ended engine wrote down, now a child of the system
            const { folder, processes, works } = await leftBy(orphaned);
            for (const signal of outlasts) {
                processes.outlasts.add(signal);
            }
            const stays = outlasts.length === 2;

            // When - what is left is listed, and it is ended
            const left = await works.left(context);
            const said = await failed(works.end(context, orphan));

            // Then - the group it leads was told, and `tart` run after it ended alone; one still there is a failure
            expect([left, said, processes.signals]).toStrictEqual([
                [orphan],
                stays,
                sent.map((signal) => `${signal} ${String(pid)}`),
            ]);
            expect([processes.lists, written(folder).length]).toStrictEqual(
                stays ? [0, 1] : [1, 0],
            );
        },
    );

    test.each<[string, Row | undefined, unknown]>([
        ['ended since', undefined, child],
        [
            'is a clone a person began later by hand, its number the same',
            { ...orphaned, started: 'Thu Dec 24 10:00:05 2026' },
            child,
        ],
        [
            'is another program now, begun in the same second',
            { ...orphaned, words: '/opt/homebrew/bin/tart clone a b' },
            child,
        ],
        ['was written down by no engine', orphaned, { ...child, pid: 1 }],
    ])('what %s is never listed nor signalled, and is forgotten', async (_, row, document) => {
        // Given - what is written down of a clone, and the process that has its number
        const { folder, processes, works } = await leftBy(row, document);

        // When - what is left is listed, and that one is told to end
        const left = await works.left(context);
        folder.lay(`runs/${kept}`, JSON.stringify(document), 0o600);
        await works.end(context, orphan);

        // Then - nothing is listed, no signal was sent, and nothing stays written
        expect([left, processes.signals, written(folder)]).toStrictEqual([[], [], []]);
    });

    test('a clone of an engine that still runs is neither listed nor signalled, and stays written', async () => {
        // Given - the clone of a living engine, its parent the one written down
        const { folder, processes, works } = await leftBy({ ...orphaned, parent: engine });

        // When - what is left is listed
        const left = await works.left(context);

        // Then - none, and its record stays for the day its engine is killed
        expect([left, processes.signals, written(folder).length]).toStrictEqual([[], [], 1]);
    });

    test('a record on its way to its name, and one its own run drops at once, fail no list and lose nothing', async () => {
        // Given - the draft a write lands through, and the record of a run that ends as the list drops it
        const { folder, works } = await leftBy(undefined);
        const draft = `runs/.${kept}.spwn-0`;
        folder.lay(draft, '', 0o600);
        const remove = folder.files.remove.bind(folder.files);
        Object.assign(folder.files, {
            remove: async (...asked: Parameters<typeof remove>) => {
                await remove(...asked);
                await remove(...asked);
            },
        });

        // When - what is left is listed
        const left = await works.left(context);

        // Then - none, the record is gone, and the draft stays for its write
        expect([left, folder.there(draft), written(folder)]).toStrictEqual([[], true, ['']]);
    });
});
