import { example } from '@spwn/extensions/example';

import { adapted, on } from '../../../../../extension/adapter.ts';
import { defineCall } from '../../../../../extension/bind.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import type { Document } from '../../../../../extension/page.ts';
import { Router } from '../../../../../kernel/call/call.ts';
import { typed } from '../../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../kernel/record/process.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import type { Histories } from '../gateway/histories.ts';
import type { Fleet } from '../machinery.ts';
import { composeParts } from '../parts.ts';

// value: histories that keep nothing, which no page of the proof reads.
function unkept(): Histories {
    return {
        append: async () => {
            await Promise.resolve();
        },
        read: async () => await Promise.resolve([]),
    };
}

// value: histories that keep nothing and write down what they are handed: the store, the machine and the document.
function writing(appended: string[]): Histories {
    return {
        append: async (_context, at, document) => {
            appended.push(`${at.history}/${at.machine}: ${document}`);
            await Promise.resolve();
        },
        read: async () => await Promise.resolve([]),
    };
}

// value: a part of the proofs that keeps one history, `notes`, and whose check notes the machine it is read on.
function noting(): Extension {
    return {
        checks: [
            {
                name: 'noted',
                read: async (context, machine) => {
                    await machine.remember(context, 'notes', '{"n":1}');
                    return [];
                },
            },
        ],
        histories: [{ description: 'The notes a part took.', keeps: 5, name: 'notes' }],
        name: 'noter',
        summary: 'A part of the proofs that keeps notes.',
    };
}

// value: a part of the proofs granted nothing, whose check runs `id` on the machine it is read on.
function prying(): Extension {
    return {
        checks: [
            {
                name: 'pried',
                read: async (context, machine) => {
                    await machine.run(context, 'id');
                    return [];
                },
            },
        ],
        name: 'prier',
        summary: 'A part of the proofs that runs a command from a check.',
    };
}

// value: a part of the proofs with one call, which answers nothing on the machine it is asked of.
function pinging(): Extension {
    return {
        calls: [
            defineCall({
                declaration: {
                    answers: wire.document('', {}),
                    errors: [],
                    example: 'pinger ping',
                    inputs: {},
                    mark: 'reads',
                    name: 'pinger.ping',
                    summary: 'Answer nothing.',
                },
                run: async () => await Promise.resolve({}),
                command: { on: 'machine', refuses: [] },
            }),
        ],
        name: 'pinger',
        summary: 'A part of the proofs with one call.',
    };
}

// value: a part of the proofs placed on Linux, whose one job does nothing.
function linuxOnly(): Extension {
    return {
        adapters: [adapted('reading', [on('linux')])],
        jobs: [
            {
                every: 60,
                name: 'idle',
                run: async () => {
                    await Promise.resolve();
                },
                why: 'a job of the proofs',
            },
        ],
        name: 'idler',
        summary: 'A part of the proofs that runs on Linux alone.',
    };
}

// value: the words a reach was refused in, none when it answered.
async function refusal(reach: () => Promise<unknown>): Promise<string> {
    try {
        await reach();
        return '';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: what the parts of a proof are composed with, over the histories given, before its extensions and its machinery.
function handing(
    histories: () => Histories,
): Omit<Parameters<typeof composeParts>[0], 'extensions' | 'machinery'> {
    const shelf = inProcess();
    return {
        effects: [],
        faces: [],
        file: undefined,
        histories,
        homed: undefined,
        needs: async () => await Promise.resolve([]),
        now: () => new Date(0),
        peers: new Router(),
        process: 0,
        releasing: [],
        reach: {
            aged: () => undefined,
            carries: [],
            started: async () => {
                await Promise.resolve();
            },
            follow: async () => {
                await Promise.resolve();
            },
            forget: async () => await Promise.resolve(0),
            homed: undefined,
            mark: () => '',
            now: () => new Date(0),
            own: async () => await Promise.reject(new Error('no device key in this proof')),
            paired: async () => await Promise.resolve(false),
            sign: async () => await Promise.reject(new Error('no device key in this proof')),
            tell: () => undefined,
        },
        shelf: () => shelf,
    };
}

// value: whether each page the parts give says when its part is on, by the page's id.
function switchedPages(composed: ReturnType<typeof composeParts>): readonly [string, boolean][] {
    return (composed.pages ?? []).map((page) => [page.id, page.on !== undefined]);
}

// value: the machinery of a proof whose machines all run Debian and say one line of themselves.
function running(): Partial<Fleet> {
    return {
        locate: async (_context, machine) => await Promise.resolve(machine),
        place: async (_context, machine) =>
            await Promise.resolve({ actions: [], blocks: [], says: `${machine} · running` }),
        run: async () => await Promise.resolve({ exit: 0, output: 'Linux\naarch64\nID=debian\n' }),
    };
}

// value: the labels of the cards of a machine's home, in their order, none when it has no cards.
function cardsOf(home?: Document): readonly string[] {
    const block = home?.blocks.find((one) => one.kind === 'cards');
    return block?.kind === 'cards' ? block.cards.map((one) => one.label) : [];
}

describe('parts', () => {
    test('a page of a part of the core is on everywhere, and a page of an extension the program listed follows its switch', () => {
        // Given - the specimen handed once as a part of the core, once as an extension the program listed
        const handed = handing(unkept);
        const ofCore = composeParts({
            ...handed,
            extensions: [],
            machinery: { parts: () => [example()] },
        });
        const listed = composeParts({ ...handed, extensions: [example()], machinery: {} });

        // When - their pages are read
        const pages = [switchedPages(ofCore), switchedPages(listed)];

        // Then - no switch turns the page of the core's part; the extension's page reads its switch
        expect(pages).toStrictEqual([[['example', false]], [['example', true]]]);
    });

    test('a part of the core with a page is no card of a machine home, and the same part listed as an extension is one', async () => {
        // Given - the specimen handed once as a part of the core, once as an extension, over a machine dev that runs
        const handed = handing(unkept);
        const ofCore = composeParts({
            ...handed,
            extensions: [],
            machinery: { fleet: running, parts: () => [example()] },
        });
        const listed = composeParts({
            ...handed,
            extensions: [example()],
            machinery: { fleet: running },
        });

        // When - the home of dev is read on each
        const homes = [
            await ofCore.place?.(background(), 'dev'),
            await listed.place?.(background(), 'dev'),
        ];

        // Then - an owner turns no part of the core, so it has no card; the extension has its own
        expect(homes.map(cardsOf)).toStrictEqual([[], ['Example']]);
    });

    test('a part reaches the histories of the memory through the handle the engine opens for it, in a store of its own name', async () => {
        // Given - a part that keeps a history, over machinery whose machines are all there, and histories that write
        const appended: string[] = [];
        const composed = composeParts({
            ...handing(() => writing(appended)),
            extensions: [noting()],
            machinery: {
                fleet: () => ({
                    locate: async (_context, machine) => await Promise.resolve(machine),
                }),
            },
        });

        // When - its check is read on dev
        await composed.checks[0]?.read(background(), 'dev');

        // Then - the note reached the histories the engine composed, in the store named after the part
        expect(appended).toStrictEqual(['noter.notes/dev: {"n":1}']);
    });

    test(
        'the name This Mac has is read from the machinery, over the shelf of the memory, and it or This Mac confirms a call on This Mac',
        storedName,
    );

    test('a check is read through the handle its part is scoped to: a part with no grant runs nothing on a machine', async () => {
        // Given - a part granted nothing whose check runs `id`, over machinery whose machines run every command they are asked
        const ran: string[] = [];
        const composed = composeParts({
            ...handing(unkept),
            extensions: [prying()],
            machinery: {
                fleet: () => ({
                    locate: async (_context, machine) => await Promise.resolve(machine),
                    run: async (_context, machine, command) => {
                        ran.push(`${machine}: ${command.join(' ')}`);
                        return await Promise.resolve({ exit: 0, output: 'uid=0(root)' });
                    },
                }),
            },
        });

        // When - the needs read its check on dev
        let said = '';
        try {
            await composed.checks[0]?.read(background(), 'dev');
        } catch (error) {
            said = error instanceof Error ? error.message : String(error);
        }

        // Then - refused in the words of the grant it lacks, and nothing ran on dev
        expect([said, ran]).toStrictEqual(['extension.not-granted: prier: run-on-machine', []]);
    });

    test('a machine the beat sees stopped is asked what it is again at the next asking after it runs', async () => {
        // Given - a part placed on Linux with one job, over machinery whose Debian guest dev answers, running
        const asked: string[] = [];
        let stopped = false;
        const composed = composeParts({
            ...handing(unkept),
            extensions: [linuxOnly()],
            machinery: {
                fleet: () => ({
                    locate: async (_context, machine) => await Promise.resolve(machine),
                    run: async (_context, machine, command) => {
                        asked.push(`${machine}: ${command.join(' ')}`);
                        return await Promise.resolve({
                            exit: 0,
                            output: 'Linux\naarch64\nID=debian\n',
                        });
                    },
                    stopped: async () => await Promise.resolve(stopped),
                }),
            },
        });
        const job = composed.jobs[0];

        // When - its job is judged twice, the beat sees dev stopped, then dev runs again and the job is judged
        const applies = [
            await job?.applies?.(background(), 'dev'),
            await job?.applies?.(background(), 'dev'),
        ];
        stopped = true;
        const seen = await composed.stopped(background(), 'dev');
        stopped = false;
        applies.push(await job?.applies?.(background(), 'dev'));

        // Then - dev was asked once for each start, and the job applies each time
        expect([applies, seen, asked.length]).toStrictEqual([[true, true, true], true, 2]);
    });
});

async function storedName(): Promise<void> {
    // Given - a local part whose device name comes from storage
    const shelves: unknown[] = [];
    const handed = handing(unkept);
    const composed = composeParts({
        ...handed,
        extensions: [],
        machinery: {
            fleet: () => ({
                locate: async (_context, machine) => await Promise.resolve(machine),
            }),
            here: (shelf) => {
                shelves.push(shelf);
                return async () => await Promise.resolve(['Studio', true] as const);
            },
            parts: () => [pinging()],
        },
    });
    const ping = composed.calls.find((one) => one.meta().name === 'pinger.ping');

    // When - confirm with the stored name and the local alias
    const said = [
        await refusal(async () => await ping?.invoke(typed(background(), 'Studio'), '{}')),
        await refusal(async () => await ping?.invoke(typed(background(), thisMac), '{}')),
    ];

    // Then - both spellings confirm the call using one shared shelf
    expect([said, shelves.length]).toStrictEqual([['', ''], 1]);
}
