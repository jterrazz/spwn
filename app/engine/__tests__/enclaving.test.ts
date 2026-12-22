import type { Local } from '@spwn/core/engine/system/contract';
import { background } from '@spwn/core/kernel/confirmation/context';
import { heldFolder } from '@spwn/test/run';
import {
    chmodSync,
    existsSync,
    lstatSync,
    mkdirSync,
    readFileSync,
    renameSync,
    rmSync,
    statSync,
    symlinkSync,
} from 'node:fs';
import { join } from 'node:path';

import { enclaveOf } from '../enclaving.ts';
import type { Opens } from '../enclaving.ts';
import { answered as answering, endedWithin, startedIn, stateOf } from './__setup__/entry.ts';
import { asked as askedOn, local } from './__setup__/ground.ts';

const context = background();
const decoder = new TextDecoder();
const homes: string[] = [];

afterAll(() => {
    for (const home of homes) {
        rmSync(home, { force: true, recursive: true });
    }
});

// invariant: a home of the proof's own under the short folder of the run, so the engine's socket path stays under 104 bytes.
function homed(): string {
    const home = heldFolder('c');
    homes.push(home);
    return home;
}

function modeOf(path: string): number | undefined {
    const stat = statSync(path, { throwIfNoEntry: false });
    return stat === undefined ? undefined : stat.mode % 0o1000;
}

async function named(act: string): Promise<{ readonly value: Uint8Array }> {
    return await Promise.resolve({ value: new TextEncoder().encode(act) });
}

const enclave: Local['enclave'] = {
    ask: async () => await Promise.resolve('declined'),
    create: async () => await named('create'),
    public: async () => await named('public'),
    sign: async () => await named('sign'),
};

// value: a system that refuses its first opening, then opens on the real files of the folder of state and an enclave
// that answers each act by its name, saying every opening it was asked.
function refusingOnce(
    home: string,
    state: string,
): { readonly asked: string[]; readonly system: Opens } {
    const asked: string[] = [];
    return {
        asked,
        system: {
            opened: async (folder, at) => {
                asked.push(`opened ${folder} in ${at}`);
                if (asked.length === 1) {
                    return await Promise.resolve({ refused: 'the folder of state is not yours' });
                }
                const real = await local(home, state);
                return { local: { enclave, files: real.files, held: real.held, uid: real.uid } };
            },
        },
    };
}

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
    test('the wrapping is kept in one file of the folder of state at 0600, through a system opened once; a link there is refused', async () => {
        // Given - the device key's doors of an engine over a system that refuses its first opening, in a home of its own
        const home = homed();
        const state = stateOf(home);
        mkdirSync(state, { mode: 0o700, recursive: true });
        const { asked, system } = refusingOnce(home, state);
        const { enclave: acts, kept } = enclaveOf(system, state, home);
        const key = join(state, 'device.key');
        const wrapping = Uint8Array.of(1, 2, 3);

        // When - the file read twice, written twice and read, each act asked, then a link left at its name and read
        const answered = [
            await failed(async () => await kept.read(context)),
            await failed(async () => await kept.read(context)),
            await failed(async () => {
                await kept.write(context, wrapping);
            }),
            await failed(async () => {
                await kept.write(context, Uint8Array.of(4, 5));
            }),
            await failed(async () => await kept.read(context)),
            await acts.ask('let phone in'),
            said(await acts.create()),
            said(await acts.public(wrapping)),
            said(await acts.sign(wrapping, wrapping)),
        ];
        const mode = modeOf(key);
        const refusals: unknown[] = [];
        for (const open of [0o644, 0o666]) {
            chmodSync(key, open);
            refusals.push(await failed(async () => await kept.read(context)));
        }
        chmodSync(key, 0o600);
        renameSync(key, join(home, 'moved.key'));
        symlinkSync(join(home, 'moved.key'), key);
        const linked = await failed(async () => await kept.read(context));
        const moved = [...readFileSync(join(home, 'moved.key'))];

        // Then - the refusal first, a file not there is none, its owner's alone, one widened or a link refused
        expect([answered, asked, mode, refusals, typeof linked, moved]).toStrictEqual([
            [
                'the folder of state is not yours',
                undefined,
                undefined,
                undefined,
                Uint8Array.of(4, 5),
                'declined',
                'create',
                'public',
                'sign',
            ],
            [`opened ${state} in ${home}`, `opened ${state} in ${home}`],
            0o600,
            [
                "device.no-key: this Mac: device.key is not its owner's alone at 0600",
                "device.no-key: this Mac: device.key is not its owner's alone at 0600",
            ],
            'string',
            [4, 5],
        ]);
    });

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
});
