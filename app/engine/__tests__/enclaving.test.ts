import type { Local } from '@spwn/core/engine/system/contract';
import { background } from '@spwn/core/kernel/confirmation/context';
import {
    existsSync,
    lstatSync,
    mkdtempSync,
    realpathSync,
    renameSync,
    rmSync,
    statSync,
    symlinkSync,
} from 'node:fs';
import { join } from 'node:path';

import { enclaveOf } from '../enclaving.ts';
import type { Opens } from '../enclaving.ts';
import { answered as answering, endedWithin, startedIn, stateOf } from './__setup__/entry.ts';
import { asked as askedOn } from './__setup__/ground.ts';

type Files = Awaited<ReturnType<Local['files']>>;

const context = background();
const state = '/Users/you/.local/state/spwn-next';
const decoder = new TextDecoder();

async function named(act: string): Promise<{ readonly value: Uint8Array }> {
    return await Promise.resolve({ value: new TextEncoder().encode(act) });
}

const enclave: Local['enclave'] = {
    ask: async () => await Promise.resolve('declined'),
    create: async () => await named('create'),
    public: async () => await named('public'),
    sign: async () => await named('sign'),
};

// value: the two verbs of the files the device key is kept by, over one file held in the memory of the process,
// saying every read and write they were asked.
function filesOf(
    root: string,
    asked: string[],
    held: { bytes?: Uint8Array },
): Pick<Files, 'read' | 'write'> {
    return {
        read: async (_context, name, most) => {
            asked.push(`read ${root}/${name} at most ${String(most)}`);
            const there = held.bytes !== undefined;
            return await Promise.resolve({
                bytes: held.bytes ?? new Uint8Array(),
                seen: { sum: there ? 'seen' : '', there },
            });
        },
        write: async (_context, name, put) => {
            asked.push(`write ${root}/${name} mode ${put.mode.toString(8)} over "${put.seen.sum}"`);
            held.bytes = put.data;
            await Promise.resolve();
        },
    };
}

// value: a system that refuses its first opening, then opens on a door whose enclave answers each act by its name.
function refusingOnce(): { readonly asked: string[]; readonly system: Opens } {
    const asked: string[] = [];
    const held: { bytes?: Uint8Array } = {};
    return {
        asked,
        system: {
            opened: async (folder, home) => {
                asked.push(`opened ${folder} in ${home}`);
                if (asked.length === 1) {
                    return await Promise.resolve({ refused: 'the folder of state is not yours' });
                }
                const files = async (root: string): Promise<Files> =>
                    await Promise.resolve({ ...unused, ...filesOf(root, asked, held) });
                return await Promise.resolve({ local: { enclave, files } });
            },
        },
    };
}

async function refusal(): Promise<never> {
    return await Promise.reject(new Error('no proof of the device key asks this of the files'));
}

const unused: Omit<Files, 'read' | 'write'> = {
    discard: refusal,
    erase: refusal,
    exchange: refusal,
    identity: refusal,
    list: refusal,
    make: refusal,
    move: refusal,
    private: refusal,
    remove: refusal,
    tighten: refusal,
    under: refusal,
    unlink: refusal,
    unpack: refusal,
};

async function failed(act: () => Promise<unknown>): Promise<unknown> {
    try {
        return await act();
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

function said(told: { readonly status: number } | { readonly value: Uint8Array }): string {
    return 'value' in told ? decoder.decode(told.value) : String(told.status);
}

const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// invariant: a home of the proof's own under `/tmp` resolved, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = realpathSync(mkdtempSync('/tmp/c'));
    homes.push(home);
    return home;
}

function modeOf(path: string): number | undefined {
    const stat = statSync(path, { throwIfNoEntry: false });
    return stat === undefined ? undefined : stat.mode % 0o1000;
}

// value: the fingerprint this Mac shows of itself, asked of the shipped engine started in the home, which then ends.
async function shownIn(home: string): Promise<unknown> {
    const opened = startedIn(home, home);
    await answering(home);
    const shown = await askedOn(
        join(stateOf(home), 'engine.sock'),
        '{"call":"devices.show","input":{}}',
    );
    await opened.stdin.end();
    await endedWithin(opened);
    const read: unknown = JSON.parse(shown);
    const answer: unknown =
        typeof read === 'object' && read !== null ? Reflect.get(read, 'answer') : undefined;
    return typeof answer === 'object' && answer !== null
        ? Reflect.get(answer, 'fingerprint')
        : shown;
}

describe('enclaving', () => {
    test("on a Mac the shipped engine's devices hold one key of its enclave, kept at 0600 and found again; a link at its file is no key", async () => {
        // Given - the engine started in a home twice, then its file of the device key moved aside and a link left at its name
        const home = homed();
        const key = join(stateOf(home), 'device.key');
        const first = await shownIn(home);
        const mode = modeOf(key);
        const second = await shownIn(home);
        if (existsSync(key)) {
            renameSync(key, join(home, 'moved.key'));
            symlinkSync(join(home, 'moved.key'), key);
        }
        const linked = await shownIn(home);
        const left = lstatSync(key, { throwIfNoEntry: false })?.isSymbolicLink() ?? false;

        // Then - a Mac shows its enclave's key at 0600, the same next start, none through a link left as it was; elsewhere none
        expect([
            typeof first === 'string' && first.startsWith('SHA256:'),
            mode,
            second === first,
            linked,
            left,
        ]).toStrictEqual(
            process.platform === 'darwin'
                ? [true, 0o600, true, '', true]
                : [false, undefined, true, '', false],
        );
    }, 30_000);

    test('the wrapping is kept in one file of the folder of state at 0600, through a system opened once', async () => {
        // Given - the device key's doors of an engine over a system that refuses its first opening
        const { asked, system } = refusingOnce();
        const { enclave: acts, kept } = enclaveOf(system, state, '/Users/you');
        const wrapping = Uint8Array.of(1, 2, 3);

        // When - the file is read, twice, written, written again and read, and each act of the enclave asked
        const answered = [
            await failed(async () => await kept.read(context)),
            await failed(async () => await kept.read(context)),
            await failed(async () => {
                await kept.write(context, wrapping);
            }),
            await failed(async () => {
                await kept.write(context, wrapping);
            }),
            await failed(async () => await kept.read(context)),
            await acts.ask('let phone in'),
            said(await acts.create()),
            said(await acts.public(wrapping)),
            said(await acts.sign(wrapping, wrapping)),
        ];

        // Then - the first read fails with the refusal, a file not there is none, and every write names what it read
        expect([answered, asked]).toStrictEqual([
            [
                'the folder of state is not yours',
                undefined,
                undefined,
                undefined,
                wrapping,
                'declined',
                'create',
                'public',
                'sign',
            ],
            [
                `opened ${state} in /Users/you`,
                `opened ${state} in /Users/you`,
                `read ${state}/device.key at most 8192`,
                `read ${state}/device.key at most 8192`,
                `write ${state}/device.key mode 600 over ""`,
                `read ${state}/device.key at most 8192`,
                `write ${state}/device.key mode 600 over "seen"`,
                `read ${state}/device.key at most 8192`,
            ],
        ]);
    });
});
