import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Duplex } from 'node:stream';

import { bind } from '../../../../../kernel/call/call.ts';
import type { Handler } from '../../../../../kernel/call/call.ts';
import { given } from '../../../../../kernel/confirmation/confirmation.ts';
import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { Anchor } from '../../../../device/__tests__/device/anchor.adapter.ts';
import { assertRow, assertShown } from '../../../../device/__tests__/device/answers.ts';
import { clock } from '../../../../device/__tests__/device/fake.ts';
import { Key } from '../../../../device/__tests__/device/key.ts';
import { ask, code } from '../../../../device/__tests__/device/mac.ts';
import type { Asked } from '../../../../device/__tests__/device/mac.ts';
import { Presence } from '../../../../device/__tests__/device/presence.ts';
import type { Row } from '../../../../device/contract/device.ts';
import { admittedFor } from '../../../../device/contract/presented.ts';
import { connection } from '../../../../link/__tests__/link/linktest.ts';
import { anything, noInput } from '../../../../link/__tests__/link/specimen.ts';
import type { Dialed, Link } from '../../../../link/composition.ts';
import { createSystem, realKernel } from '../../../../system/composition.ts';
import type { Runner } from '../../../../system/contract/local.ts';
import { channels, compose } from '../../../composition.ts';
import type { Core } from '../../../composition.ts';

const started = { pid: 0, since: '', socket: '' };

// value: the real kernel as the shipped engine composes it, but for the process's end: a proof's process is not ended,
// it throws what its end was asked with.
const system = createSystem(
    realKernel((exit) => {
        throw new Error('the process was asked to end', { cause: exit });
    }),
);

const made: string[] = [];
const closings: (() => Promise<void>)[] = [];
const cuts: (() => void)[] = [];

// value: one engine of a proof, composed as the shipped engine composes it, with the doors of a Mac: its device key,
// the sheet that asks its owner, which accepts, and the keychain item of the head of its book; its memory opened in a
// home of its own, and its link joined on the program it answers.
type Engine = {
    readonly core: Core;
    readonly line: string;
    readonly link: Link;
    readonly name: string;
};

// value: how a proof's engine departs from a Mac's: calls its program answers beside the engine's own, as a program
// that composes more than the engine does; no doors of the devices, as a program that reaches no Secure Enclave; and
// doors handed in an object wider than the doors, carrying a clock of their own.
type Option = {
    readonly adds?: readonly Handler[];
    readonly keyless?: boolean;
    readonly programs?: Runner;
    readonly widened?: { readonly now: () => Date };
};

// value: a home of the proof's own, in the temporary folder resolved, removed once the proof ends.
function homeOf(): string {
    const folder = mkdtempSync(join(tmpdir(), 'engine-linked-'));
    const home = realpathSync(folder);
    made.push(home);
    return home;
}

async function engineOf(name: string, option: Option = {}): Promise<Engine> {
    const key = new Key();
    const doors = {
        anchor: new Anchor(),
        key,
        presence: new Presence(),
        ...(option.widened === undefined ? {} : { clock: option.widened }),
    };
    const core = compose({
        clock,
        started,
        ...(option.programs === undefined ? {} : { mac: true, programs: option.programs }),
        ...(option.keyless === true ? {} : { devices: doors }),
    });
    const home = homeOf();
    const state = join(home, 'state');
    const told = await system.opened(state, home);
    if ('refused' in told) {
        throw new Error(told.refused);
    }
    const folder = await told.local.held(state);
    if (typeof folder === 'string') {
        throw new TypeError(folder);
    }
    closings.push(await core.remember(folder, told.local.uid), folder.close);
    const program = [...core.calls, ...(option.adds ?? [])];
    return {
        core,
        line: await key.public(background()),
        link: core.link({ commit: '', version: '0.42.0' }, channels(program), program),
        name,
    };
}

// value: a call of an engine asked at its own Mac, the owner having given his word.
async function askedAt(engine: Engine, name: string, input: unknown): Promise<Asked> {
    return await ask(engine.core.calls, given(background()), name, input);
}

// value: the owner pairs the other engine's Mac at this one under its name, for every channel; the row the book holds.
async function paired(engine: Engine, other: Engine): Promise<Row> {
    const { error, out } = await askedAt(engine, 'devices.pair', {
        channels: '',
        key: other.line,
        name: other.name,
    });
    if (error !== undefined) {
        throw error;
    }
    assertRow(out);
    return out;
}

// value: an engine's door answers one connection, whatever it ends with.
async function answered(door: Engine, context: Context, far: Duplex): Promise<void> {
    try {
        await door.link.answer(context, far);
    } catch {
        await Promise.resolve();
    }
}

// value: this engine reaches another by the name its book gave that one, over one connection of this host's loopback
// the other's door answers, both ends cut once the proof ends.
async function reached(engine: Engine, door: Engine, name: string): Promise<Dialed> {
    const [context, cancel] = withCancel(background());
    cuts.push(cancel);
    const [near, far] = await connection();
    void answered(door, context, far);
    return await engine.link.through(context, name, near);
}

const asker = wire.document('Asker', { device: wire.text() });

// value: a far call of a program that composes more than the engine, of a family of its own: the device that asked,
// by the name this Mac's book gave it.
const whoami = bind(
    {
        answers: asker,
        errors: [],
        example: 'whoami read',
        far: true,
        inputs: noInput,
        mark: 'reads',
        name: 'whoami.read',
        summary: 'Say who asked.',
    },
    async (context) => await Promise.resolve({ device: admittedFor(context)?.name ?? '' }),
);

// value: what a call asked of a far Mac over the link ended with: its answer, or the sentence of its refusal.
async function farAsk(
    engine: Engine,
    dialed: Dialed,
    name: string,
    input: unknown,
): Promise<string> {
    if (dialed.peer === undefined) {
        throw new Error('no peer was dialed');
    }
    try {
        return JSON.stringify(
            await engine.link.ask(background(), dialed.peer, { answers: anything, name }, input),
        );
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

// value: what an engine's memory keeps of what each device tried, its dump of that store.
async function triedAt(engine: Engine): Promise<unknown> {
    const { error, out } = await askedAt(engine, 'memory.dump', { store: 'findings.tried' });
    if (error !== undefined) {
        throw error;
    }
    return out;
}

// value: the dump of what devices tried, one row for each key.
function rowsOf(...kept: readonly (readonly [key: string, frames: string])[]): unknown {
    return {
        rows: kept.map(([key, frames]) => ({
            document: `{"frames":"${frames}","kind":"tried"}`,
            key,
            store: 'findings.tried',
        })),
    };
}

afterEach(async () => {
    for (const cut of cuts.splice(0)) {
        cut();
    }
    for (const close of closings.splice(0).toReversed()) {
        await close();
    }
    for (const home of made.splice(0)) {
        rmSync(home, { force: true, recursive: true });
    }
});

// invariant: the engine composed as a Mac holds it, two of them linked over one connection each with its own home and
// book: no channel opens the calls of the book; every call behind the door is refused to a device this Mac did not pair
// for its family, whatever the link lets through; and a device that asks what this Mac answers to itself alone is kept
// as having tried it, while one that asks honestly is not.
describe('linked', () => {
    test('only this device reads local hardware and keeps the fields it can read', async () => {
        // Given - a Mac whose second reading lacks a chip name and usable counters
        const boot = clock.now().getTime() / 1000 - 7200;
        const replies = [
            `hw.model: Mac16,7\nmachdep.cpu.brand_string: Apple M4 Pro\nhw.ncpu: 14\nhw.memsize: 25769803776\nkern.boottime: { sec = ${String(boot)}, usec = 0 } Tue\n`,
            'hw.model: Mac16,7\nhw.ncpu: 0\nhw.memsize: x\nkern.boottime: invalid\n',
        ];
        const runs: string[] = [];
        const studio = await engineOf('studio', {
            programs: {
                run: async (_context, command) => {
                    runs.push([command.program, ...(command.args ?? [])].join(' '));
                    const output = replies.shift();
                    if (output === undefined) {
                        throw new Error('unavailable');
                    }
                    return await Promise.resolve({ output, exit: 0, errors: '' });
                },
            },
        });
        const peer = await engineOf('mini');
        await paired(studio, peer);
        const remote = await askedAt(studio, 'devices.show', { device: 'mini' });
        const readings = [];
        for (let i = 0; i < 3; i += 1) {
            const { out } = await askedAt(studio, 'devices.show', {});
            assertShown(out);
            readings.push([out.chip, out.cores, out.memoryBytes, out.uptimeSeconds]);
        }

        // Then - peers never inherit these facts and missing readings do not fail the call
        assertShown(remote.out);
        expect(remote.out.chip).toBeUndefined();
        expect(readings).toStrictEqual([
            ['Apple M4 Pro', 14, 25_769_803_776, 7200],
            ['Mac16,7', undefined, undefined, undefined],
            [undefined, undefined, undefined, undefined],
        ]);
        expect(runs).toStrictEqual(
            Array.from(
                { length: 3 },
                () =>
                    '/usr/sbin/sysctl machdep.cpu.brand_string hw.model hw.ncpu hw.memsize kern.boottime',
            ),
        );
    });

    test('testNoChannelOpensTheCallsOfTheBook: the book, and what no program answers, are no channel a device is paired for', async () => {
        // Given - an engine that reaches no Secure Enclave, and a phone's key
        const studio = await engineOf('studio', { keyless: true });
        const phone = await engineOf('phone', { keyless: true });
        const pair = async (channel: string): Promise<string> => {
            const { error } = await askedAt(studio, 'devices.pair', {
                channels: channel,
                key: phone.line,
                name: 'phone',
            });
            return code(error);
        };

        // When - the phone is paired for the book, for a family no call of the engine is of, then for its needs
        const book = await pair('devices');
        const none = await pair('extensions');
        const needs = await pair('needs');
        const { error, out } = await askedAt(studio, 'devices.show', { device: '' });
        assertShown(out);

        // Then - the book and the unknown family are bad channels, the needs lack this Mac's key, and no channel is the book
        expect([book, none, needs]).toStrictEqual([
            'device.bad-channels',
            'device.bad-channels',
            'device.no-key',
        ]);
        expect(error).toBeUndefined();
        expect(out.channels).toContain('needs');
        expect(out.channels).not.toContain('devices');
        expect(channels(studio.core.calls).map((one) => one.channel)).not.toContain('devices');
    });

    test('testEveryCallOfTheEngineIsRefusedToADeviceThisMacDidNotPair: a device not in the book reaches nothing, and one paired for the needs alone is refused a call of another family', async () => {
        // Given - studio pairs mini for every channel of the engine, the needs, and not laptop; all answer `whoami` too
        const studio = await engineOf('studio', { adds: [whoami] });
        const mini = await engineOf('mini', { adds: [whoami] });
        const laptop = await engineOf('laptop', { adds: [whoami] });
        await paired(studio, mini);
        await paired(mini, studio);
        await paired(laptop, studio);

        // When - laptop and mini each reach studio, and mini asks who it is
        const stranger = await reached(laptop, studio, 'studio');
        const dialed = await reached(mini, studio, 'studio');
        const asked = await farAsk(mini, dialed, 'whoami.read', {});

        // Then - laptop holds no peer, and studio's book refuses mini the family it was not paired for
        expect(stranger.peer).toBeUndefined();
        expect(stranger.refused?.message).toContain('unable to authenticate');
        expect(dialed.refused).toBeUndefined();
        expect(asked).toBe('link.answered: studio: device.channel-off: mini: whoami');
    });

    test('testAMacThatTriedACallAnsweredHereAloneIsANeedOfTheMacItReached: a call this Mac answers to itself alone, asked over the link, is kept as tried by the device that asked it', async () => {
        // Given - studio and mini paired both ways, mini linked to studio
        const studio = await engineOf('studio');
        const mini = await engineOf('mini');
        const row = await paired(studio, mini);
        await paired(mini, studio);
        const dialed = await reached(mini, studio, 'studio');

        // When - mini lists studio's needs honestly, then asks studio to clear one, which studio answers to itself alone
        const honest = await farAsk(mini, dialed, 'needs.list', {});
        const before = await triedAt(studio);
        const cleared = await farAsk(mini, dialed, 'needs.clear', { id: '00000000' });
        const after = await triedAt(studio);

        // Then - the listing is answered and nothing kept; the clear is refused, and kept once under mini's key
        expect(honest).toContain('needs');
        expect(before).toStrictEqual(rowsOf());
        expect(cleared).toContain('link.local: needs clear');
        expect(after).toStrictEqual(rowsOf([row.fingerprint, '1']));
    });

    test('the needs of the composed engine list what each far Mac its link dialed needs, through the link it joined', async () => {
        // Given - studio and mini paired both ways, mini linked to studio, then studio's door cut
        const studio = await engineOf('studio');
        const mini = await engineOf('mini');
        await paired(studio, mini);
        await paired(mini, studio);
        await reached(mini, studio, 'studio');
        for (const cut of cuts.splice(0)) {
            cut();
        }

        // When - mini lists its needs at its own Mac
        const { error, out } = await askedAt(mini, 'needs.list', {});

        // Then - mini asked studio, the one Mac its link dialed, and says studio's needs could not be read
        expect(error).toBeUndefined();
        expect(JSON.stringify(out)).toContain('studio');
    });

    test('the doors of the devices hand the device key, the sheet and the head alone, never a clock of their own', async () => {
        // Given - an engine handed its doors in a wider object that carries a clock of 1999
        const studio = await engineOf('studio', {
            widened: { now: () => new Date(Date.UTC(1999, 0, 1)) },
        });
        const mini = await engineOf('mini');

        // When - the owner pairs mini at studio
        const row = await paired(studio, mini);

        // Then - the pairing is dated by the engine's clock
        expect(row.paired).toBe('2026-11-30T06:00:00Z');
    });
});
