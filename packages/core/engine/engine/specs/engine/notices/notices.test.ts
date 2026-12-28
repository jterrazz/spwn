import { defineCall } from '../../../../../extension/bind.ts';
import { machineSpace } from '../../../../../extension/extension.ts';
import type { Extension } from '../../../../../extension/extension.ts';
import { thisMac } from '../../../../../extension/machine.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { failed, refused } from '../../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../../kernel/failure/mode.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { noMachine } from '../../../../host/host.ts';
import { opened } from '../../../__tests__/engine/opened.ts';
import { over } from '../../../composition.ts';
import type { Core } from '../../../composition.ts';
import type { Notice } from '../../../contract/notices.ts';

// value: things that arrive one by one, each waited for in turn; past `most` held unread, the next is lost.
class Arrivals<T> {
    readonly #held: T[] = [];
    readonly #waiting: ((one: T) => void)[] = [];
    readonly #most: number;

    constructor(most: number) {
        this.#most = most;
    }

    put(one: T): void {
        const waiter = this.#waiting.shift();
        if (waiter !== undefined) {
            waiter(one);
        } else if (this.#held.length < this.#most) {
            this.#held.push(one);
        }
    }

    async next(): Promise<T> {
        const held = this.#held.shift();
        if (held !== undefined) {
            return held;
        }
        return await new Promise<T>((resolve) => {
            this.#waiting.push(resolve);
        });
    }
}

// value: a check of the proofs whose words the proof sets, which says each time it was read; while `down`, the machines
// cannot be listed, so a reading of the needs fails, and says so in `failed`.
type Sayer = {
    down: boolean;
    readonly failed: Arrivals<true>;
    readonly read: Arrivals<true>;
    reads: number;
    says: readonly string[];
};

function sayer(held: number): Sayer {
    return {
        down: false,
        failed: new Arrivals(held),
        read: new Arrivals(held),
        reads: 0,
        says: [],
    };
}

function text(value: unknown): string {
    return typeof value === 'string' ? value : '';
}

// value: a document the watch hands, read as the notice it is.
function noticeOf(document: unknown): Notice {
    if (typeof document !== 'object' || document === null) {
        throw new TypeError('the watch handed no notice');
    }
    const { body, kind, machine, title } = {
        body: '',
        kind: '',
        machine: '',
        title: '',
        ...document,
    };
    return {
        body: text(body),
        kind: text(kind),
        ...(text(machine) === '' ? {} : { machine: text(machine) }),
        title: text(title),
    };
}

const probed = {
    answers: wire.document('', {}),
    errors: [],
    example: 'noticer probe',
    inputs: {},
    mark: 'reads',
    name: 'noticer.probe',
    summary: 'Answer nothing.',
} as const;

// value: an act of the proofs that changes nothing itself: it begins and ends, as any act does.
const turning = {
    answers: wire.document('', {}),
    errors: [],
    example: 'noticer turn',
    inputs: {},
    mark: 'acts',
    name: 'noticer.turn',
    summary: 'Change nothing.',
} as const;

function noticer(s: Sayer): Extension {
    return {
        calls: [
            defineCall({
                declaration: probed,
                run: async () => await Promise.resolve({}),
                command: { on: 'machine', refuses: [] },
            }),
            defineCall({
                declaration: turning,
                run: async () => await Promise.resolve({}),
                command: { on: 'machine', refuses: [] },
            }),
        ],
        checks: [
            {
                name: 'disk',
                read: async () => {
                    s.reads += 1;
                    const found = s.says.map((says) => ({ repair: 'set it right by hand', says }));
                    s.read.put(true);
                    return await Promise.resolve(found);
                },
            },
        ],
        name: 'noticer',
        space: machineSpace,
        summary: 'A part of the proofs whose check says what the proof sets.',
    };
}

// value: every watch a proof opened, ended after it; a watch that ended on a failure fails the proof.
const watches: (() => Promise<void>)[] = [];

afterEach(async () => {
    await Promise.all(
        watches.splice(0).map(async (stop) => {
            await stop();
        }),
    );
});

// value: the engine with the noticer on This Mac alone, its memory open.
async function noticed(s: Sayer): Promise<Core> {
    const core = over(
        { started: { pid: 0, since: '', socket: '' } },
        {
            fleet: () => ({
                locate: async (_context, name) => {
                    if (name !== thisMac) {
                        throw noMachine.of(name);
                    }
                    return await Promise.resolve(name);
                },
                names: async () => {
                    if (s.down) {
                        s.failed.put(true);
                        throw new Error('the machines could not be listed');
                    }
                    return await Promise.resolve([thisMac]);
                },
            }),
        },
        noticer(s),
    );
    await opened(core);
    return core;
}

// value: a watch of the engine's notices, open until the proof ends.
function watch(core: Core): Arrivals<Notice> {
    const told = new Arrivals<Notice>(32);
    const handler = core.calls.find((one) => one.meta().name === 'engine.notices');
    if (handler === undefined) {
        throw new Error('the engine declares no engine.notices');
    }
    const [context, stop] = withCancel(background());
    const watching = handler.invoke(context, '{}', (document) => {
        told.put(noticeOf(document));
    });
    watches.push(async () => {
        stop();
        await watching;
    });
    return told;
}

// value: what a call answers another client of the engine, as text.
async function asked(core: Core, name: string, input: string): Promise<string> {
    const handler = core.calls.find((one) => one.meta().name === name);
    return JSON.stringify(await handler?.invoke(background(), input, () => undefined));
}

// value: an act of the engine, begun and ended.
async function turned(core: Core): Promise<void> {
    await asked(core, 'noticer.turn', '{}');
}

// value: the engine with the noticer, and a watch of its notices whose first reading of the needs is done.
async function watched(s: Sayer): Promise<readonly [Core, Arrivals<Notice>]> {
    const core = await noticed(s);
    const told = watch(core);
    await s.read.next();
    await asked(core, 'needs.list', '{}');
    await Bun.sleep(0);
    return [core, told];
}

const minute = 60_000;
const second = 1000;

describe('notices', () => {
    test('testALongActIsToldAsItEndsAndAShortOneIsNot', async () => {
        // Given - a watch of the notices, an act that held the engine, one that broke, one refused
        const [core, told] = await watched(sayer(1));
        const held = new Mode({
            code: 'machines.held',
            repair: 'let it go',
            type: refused,
            when: 'it is held',
        });
        const broke = new Mode({
            code: 'machines.unreachable',
            repair: 'start it',
            type: failed,
            when: 'it is gone',
        });
        const cases = [
            [4 * minute, undefined],
            [45 * second, broke.of('dev')],
            [30 * second, held.of('dev')],
        ] as const;

        // When - each ends after a short act that ended first
        const bodies: Notice[] = [];
        for (const [took, error] of cases) {
            core.ended('machines.create', 29 * second, undefined);
            core.ended('machines.create', took, error);
            bodies.push(await told.next());
        }

        // Then - each long one is told in the words of its call and how it ended; the short ones are not
        expect(bodies).toStrictEqual(
            [
                'machines.create is done, after 4 min',
                'machines.create failed: machines.unreachable, after 45 s',
                'machines.create was refused: machines.held, after 30 s',
            ].map((body) => ({ body, kind: 'act-ended', title: 'A long act ended' })),
        );
    });

    test('testANeedIsToldOnceAsItAppears', async () => {
        // Given - a watch opened while the disk is full
        const s = sayer(1);
        s.says = ['the disk is full'];
        const [core, told] = await watched(s);
        const read = async (): Promise<void> => {
            await turned(core);
            await s.read.next();
        };

        // When - the clock drifts beside it; a reading fails, then the fan stops; then the disk leaves and comes back
        await read();
        s.says = ['the disk is full', 'the clock drifts'];
        await read();
        const first = await told.next();
        s.down = true;
        await turned(core);
        await s.failed.next();
        s.down = false;
        s.says = ['the disk is full', 'the clock drifts', 'the fan stops'];
        await read();
        const after = await told.next();
        s.says = ['the clock drifts'];
        await read();
        const gone = await told.next();
        s.says = ['the clock drifts', 'the disk is full'];
        await read();
        const back = await told.next();

        // Then - the new need is told alone, once; a failed reading forgets none it knew, so the fan alone is told after it; the ones that left are told once with no words of theirs; and the one that came back is told again, nothing between
        expect(first).toStrictEqual({
            body: 'This Mac: the clock drifts',
            kind: 'need',
            machine: 'This Mac',
            title: 'Spwn needs you',
        });
        expect(gone).toStrictEqual({ body: '', kind: 'needs-left', title: 'Less needs you' });
        expect([after.body, back.body]).toStrictEqual([
            'This Mac: the fan stops',
            'This Mac: the disk is full',
        ]);
    });

    test('a need cleared by another client is told as gone at once, with no confirmed act and no wait', async () => {
        // Given - a watch opened over one need, which another client lists
        const s = sayer(8);
        s.says = ['the disk is full'];
        const [core, told] = await watched(s);
        const listed = await asked(core, 'needs.list', '{}');
        const id = /"id":"(?<id>[^"]+)"/u.exec(listed)?.groups?.id ?? '';

        // When - that client clears it
        await asked(core, 'needs.clear', JSON.stringify({ id }));
        const gone = await told.next();

        // Then - the watch hears that a need left, and never which
        expect(gone).toStrictEqual({ body: '', kind: 'needs-left', title: 'Less needs you' });
    });

    test('testTwoWatchesShareOneReadingOfTheNeeds', async () => {
        // Given - two watches, opened over one reading of the needs
        const s = sayer(8);
        const core = await noticed(s);
        const first = watch(core);
        const other = watch(core);
        await s.read.next();
        await Bun.sleep(50);

        // When - the clock drifts and an act ends
        s.says = ['the clock drifts'];
        await turned(core);
        const firstTold = await first.next();
        const otherTold = await other.next();
        const bodies = [firstTold.body, otherTold.body];
        const whileWatched = s.reads;
        for (const stop of watches.splice(0)) {
            await stop();
        }
        await turned(core);
        await Bun.sleep(200);

        // Then - each is told, the needs were read once for both, and once no watch is open an act that ends reads nothing
        expect(bodies).toStrictEqual(['This Mac: the clock drifts', 'This Mac: the clock drifts']);
        expect([whileWatched, s.reads]).toStrictEqual([2, 2]);
    });

    test('testANoticeOfANeedIsScreenedAndCut', async () => {
        // Given - a watch of the notices
        const s = sayer(1);
        const [core, told] = await watched(s);
        const token = 'the hook answered 401 to Authorization: Bearer vq7correcthorsebattery';

        // When - a need says a token, then one says a long line of characters of two bytes, then one whose 240th byte splits one
        s.says = [token];
        await turned(core);
        const screened = await told.next();
        s.says = [token, 'é'.repeat(400)];
        await turned(core);
        const cut = await told.next();
        s.says = [token, 'é'.repeat(400), `a${'é'.repeat(400)}`];
        await turned(core);
        const whole = await told.next();

        // Then - the token is never told, and each long line is cut to 240 bytes or fewer, on a whole character, and its mark
        expect(screened.body).not.toContain('vq7correcthorsebattery');
        expect(screened.machine).toBe('This Mac');
        expect(cut.body).toBe(`This Mac: ${'é'.repeat(115)}…`);
        expect(whole.body).toBe(`This Mac: a${'é'.repeat(114)}…`);
    });

    test('a notice of a need carries no control character of its words: an escape, a return, a bell or a C1 control is told as a space', async () => {
        // Given - a watch of the notices
        const s = sayer(1);
        const [core, told] = await watched(s);

        // When - a need says words that hold an escape sequence, a return, a line, a bell, a delete and a C1 control
        s.says = ['the disk\u001B[2J is\r full\n\u0007now\u007F\u009B'];
        await turned(core);
        const notice = await told.next();

        // Then - each control character is told as a space, the words kept
        expect(notice.body).toBe('This Mac: the disk [2J is  full  now  ');
    });
});
