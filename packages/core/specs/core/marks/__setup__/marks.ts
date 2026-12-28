import { newMachine } from '@spwn/core/engine/extensiontest';
import { systemsOf } from '@spwn/core/engine/extensiontest/systems';
import { ports } from '@spwn/extensions/ports';
import { settled } from '@spwn/test/double';
import { rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { compose } from '../../../../engine/device/composition.ts';
import { clock } from '../../../../engine/device/specs/device/__setup__/fake.ts';
import { newMac } from '../../../../engine/device/specs/device/__setup__/mac.ts';
import type { Handler } from '../../../../kernel/call/call.ts';
import { planning } from '../../../../kernel/call/planning.ts';
import { leaf } from '../../../../kernel/configuration/place.ts';
import { given } from '../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held as failure } from '../../../../kernel/failure/failure.ts';
import { older, plant } from '../../../../machine/image/specs/image/__setup__/images.ts';
import { fetchedAt, held } from '../../../../machine/image/specs/image/__setup__/replaced.ts';
import { fleet, released } from '../../__setup__/machines.ts';
import { asking, dev, readied, typed } from '../../__setup__/remade.ts';

// value: the marks the engine makes, which the tests of the desktop's process send through its gate.
export const marksFile = fileURLToPath(
    new URL('../../../../../../apps/desktop/native/src/marks.generated.rs', import.meta.url),
);

type Marked = readonly [call: string, mark: string];

const context = background();

// value: the mark in what a call answered, a plan's or a machine's, or in the question it asked.
async function markIn(asked: Promise<unknown>): Promise<string> {
    const told = await asked.catch((error: unknown) => failure(error) ?? error);
    const seen = typeof told === 'object' && told !== null && 'seen' in told ? told.seen : '';
    if (typeof seen !== 'string' || seen === '') {
        throw new Error(`no mark was told: ${String(told)}`);
    }
    return seen;
}

async function askedOf(
    calls: readonly Handler[],
    name: string,
    input: object,
    on: Context = planning(context),
): Promise<string> {
    const call = calls.find((one) => one.meta().name === name);
    if (call === undefined) {
        throw new Error(`no call ${name}`);
    }
    const asked = JSON.stringify(input);
    return await markIn(Promise.resolve(call.invoke(on, asked)));
}

// value: the acts of the parts of a machine whose question shows a plan, each asked of a machine as it needs it.
const ofMachines = [
    'accounts.sign-out',
    'automations.remove',
    'plugins.update',
    'servers.enable',
    'storage.free',
    'storage.move',
] as const;

async function plannedOnMachines(): Promise<readonly Marked[]> {
    const rows: Marked[] = [];
    for (const name of ofMachines) {
        const one = asking[name] ?? { input: {} };
        const { on } = await readied(one);
        rows.push([name, await askedOf(on.calls, name, one.input)]);
    }
    const { on } = await dev();
    for (const name of ['extensions.off', 'extensions.on', 'extensions.unset']) {
        const input = { extension: 'storage', machine: 'dev' };
        rows.push([name, await askedOf(on.calls, name, input)]);
    }
    return rows;
}

async function plannedOnPorts(): Promise<readonly Marked[]> {
    const network = { listening: [], node: 'box.tail0.ts.net', shares: {} };
    const [linux] = systemsOf({ network });
    if (linux === undefined) {
        throw new Error('the harness has no Linux');
    }
    const box = newMachine('box', ports()).on(linux);
    await box.command('ports', 'share', '--on', 'box', '3000', '--to', 'private');
    const input = { machine: 'box', port: '3000' };
    const line = await box.served({ call: 'ports.unshare', input, planned: true });
    const seen = /"seen":"(?<seen>[^"]*)"/u.exec(line)?.groups?.seen;
    return [['ports.unshare', await markIn(Promise.resolve({ seen }))]];
}

// value: the public key of a phone, the same at each writing, so its mark is too.
const phone =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH phone';

async function target(): Promise<string> {
    return await Promise.resolve('mini.example');
}

async function plannedOnDevices(): Promise<readonly Marked[]> {
    const mac = newMac();
    const { calls } = compose({ ...mac, clock, families: () => ['devices'], target });
    const pair = calls.find((one) => one.meta().name === 'devices.pair');
    await pair?.invoke(given(context), JSON.stringify({ key: phone, name: 'phone' }));
    return [
        ['devices.forget', await askedOf(calls, 'devices.forget', { device: 'phone' })],
        ['devices.link', await askedOf(calls, 'devices.link', { name: 'mini' })],
    ];
}

// value: the acts that leave with the mark of the machine they are on, as its page read it.
const standing = [
    'machinefile.apply',
    'machinefile.follow',
    'machines.delete',
    'rules.choose',
    'settings.refresh',
    'settings.set',
    'settings.unset',
] as const;

async function shownOfMachines(): Promise<readonly Marked[]> {
    const { on } = await dev();
    const seen = await askedOf(on.calls, 'machines.show', { name: 'dev' }, context);
    return standing.map((call) => [call, seen]);
}

// value: the marks of what nothing proves: a machine and an image whose records keep no identity of their guests. The
// machine's guest says none either and the image's is named, so no file of this run is in a mark.
async function doubted(): Promise<readonly Marked[]> {
    const on = await fleet([{ name: 'old', running: false }]);
    const record = { image: 'base', kind: 'machine-record', system: 'linux' };
    const row = { ...record, id: 'old', made: '2026-11-30T00:00:00Z', name: 'old' };
    const kept = new TextEncoder().encode(JSON.stringify(row));
    await on.shelf.put(context, 'machine.machines', 'old', kept);
    rmSync(join(on.home, leaf, 'vms/vms/old/.spwn-guest'));
    const { images, shelf, technology } = await held('macos');
    technology.identity = async () => await Promise.resolve('one-guest');
    plant(shelf, { fetched: fetchedAt, name: 'macos', source: older });
    const image = { image: 'macos' };
    const word = typed('', 'old');
    return [
        ['images.delete', await markIn(images.delete(context, image))],
        ['images.update', await markIn(images.update(context, image))],
        ['machines.delete', await askedOf(on.calls, 'machines.delete', { name: 'old' }, word)],
    ];
}

// value: every act the window hands back with a mark, each with one the engine itself made for it.
export async function engineMarks(): Promise<readonly Marked[]> {
    const rows = [
        ...(await plannedOnMachines()),
        ...(await plannedOnPorts()),
        ...(await plannedOnDevices()),
        ...(await shownOfMachines()),
        ...(await doubted()),
    ];
    return rows.toSorted((one, other) => one.join(' ').localeCompare(other.join(' '), 'en'));
}

export function emitMarks(rows: readonly Marked[]): string {
    return [
        '// value: for each act the window hands back with a mark, one the engine itself made for it; written by',
        '// `make generate` from the engine composed as it ships, over machines and devices that answer.',
        `pub const MARKS: [(&str, &str); ${String(rows.length)}] = [`,
        ...rows.map(([call, mark]) => `    (${JSON.stringify(call)}, ${JSON.stringify(mark)}),`),
        '];',
        '',
    ].join('\n');
}

if (import.meta.main) {
    writeFileSync(marksFile, emitMarks(await engineMarks()));
    settled();
    await released();
}
