import type { Files } from '../../../../../engine/system/contract/files.ts';
import { machines } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { anImage } from '../../../contract/hypervisor.ts';
import type { Guest, Made, System } from '../../../contract/hypervisor.ts';
import { taken } from '../../../contract/modes.ts';
import { ChangedError } from '../../application/expected.ts';
import { guard, identity, location } from './identity.ts';
import type { Cloned } from './pulled.ts';
import type { Runs } from './run.ts';
import { absent, joined, quoted, refusal, withoutCancel } from './said.ts';
import { systemOf } from './system.ts';

type Destination = {
    readonly name: string;
    readonly stage: string;
    readonly before: readonly Guest[];
    readonly files: Files | undefined;
    readonly runs: Runs;
};

function matches(left: string, right: string): boolean {
    return left.trim().toLowerCase().normalize('NFC') === right;
}

async function entries(context: Context, files: Files | undefined) {
    if (!files) {
        return [];
    }
    try {
        return await files.list(context, `${machines}/vms`);
    } catch (error) {
        if (absent(error)) {
            return [];
        }
        throw error;
    }
}

// invariant: only a successful clone to this operation's one-use name can issue a receipt.
// An error after Tart landed a directory proves nothing about its owner. Leave it for inspection.
async function staged(context: Context, to: Destination, from: Cloned): Promise<string> {
    const { name, before, files, runs, stage } = to;
    if (
        !anImage(name) ||
        before.some((guest) => matches(guest.name, name) || matches(guest.name, stage))
    ) {
        throw taken.of(name);
    }
    const known = new Set(await entries(context, files));
    const prior = await Promise.all(
        before.map(async (guest) => await location(context, files, guest.name)),
    );
    const source = guard(context, files, from.source, from.expected);
    const command = runs.command(['clone', from.source, stage]);
    const ran = await runs.run(
        context,
        from.heard === undefined ? command : { ...command, heard: from.heard },
        source,
    );
    if (ran.exit !== 0) {
        if (ran.errors.includes(`VM ${quoted(stage)} already exists`)) {
            throw taken.of(name);
        }
        throw refusal(from.subject, 'clone', ran);
    }
    const after = await entries(context, files);
    const additions = after.filter((one) => !known.has(one));
    if (additions.length !== 1 || additions[0] !== stage) {
        throw new ChangedError(stage);
    }
    const receipt = await identity(context, files, stage, prior);
    if (!receipt) {
        throw new ChangedError(stage);
    }
    return receipt;
}

// invariant: the identity predates MAC setup and publication. Cleanup has authority only
// over that staged disk and never over the requested name.
async function prepare(context: Context, to: Destination, from: Cloned): Promise<Made> {
    const { name, stage, files, runs } = to;
    const receipt = await staged(context, to, from);
    const source = guard(context, files, from.source, from.expected);
    let system: System;
    const created = guard(context, files, stage, receipt);
    try {
        await runs.ask(context, stage, ['set', stage, '--random-mac'], async () => {
            await source?.();
            await created?.();
        });
        system = await systemOf(context, files, stage);
        await runs.ask(context, stage, ['rename', stage, name], async () => {
            const names = await entries(context, files);
            if (names.some((one) => matches(one, name))) {
                throw taken.of(name);
            }
            await source?.();
            await created?.();
        });
    } catch (error) {
        const undo = withoutCancel(context);
        const cleanup = await runs
            .ask(undo, stage, ['delete', stage], guard(undo, files, stage, receipt))
            .then(
                () => undefined,
                (error_: unknown) => error_,
            );
        throw joined(error, cleanup);
    }
    await guard(context, files, name, receipt)?.();
    await source?.();
    return { system, identity: receipt };
}

// invariant: a legacy fetch caller may try to remove a named remnant on failure. If the
// destination is occupied or unreadable, report the collision even on a late failure.
export async function clone(context: Context, to: Destination, from: Cloned): Promise<Made> {
    try {
        return await prepare(context, to, from);
    } catch (error) {
        const { name, files } = to;
        const names = await entries(withoutCancel(context), files).catch(() => undefined);
        if (!names || names.some((one) => matches(one, name))) {
            throw taken.because(name, error);
        }
        throw error;
    }
}
