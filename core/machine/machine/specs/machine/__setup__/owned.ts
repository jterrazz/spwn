import { notMade } from '../../../../../engine/system/contract/errors.ts';
import type { GuestRun, RootPort } from '../../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { from } from '../../../../../kernel/failure/mode.ts';
import type { Process } from '../../../../../kernel/record/process.ts';
import { sequenced } from '../../../../hypervisor/specs/hypervisor/__setup__/sequenced.ts';
import type { Technology } from '../../../../hypervisor/specs/hypervisor/__setup__/technology.adapter.ts';
import { Host } from '../../../internal/infrastructure/own/host.ts';
import { store, written } from '../../../internal/infrastructure/own/record.ts';
import { image } from './gateway.ts';

// value: when every machine of the proofs was made.
export const made = new Date('2026-11-30T09:00:00Z');

// value: the host key a guest of the proofs prints, with its comment and without, and another key than it.
export const printed =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z root@mac-1';
export const pinned =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIG+bdEtsnK57StLhS+r8K/k6g/HkvwCSWkzXgEapIQ4Z';
export const another =
    'ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIMYRnPRb0woo5J/IbiUEUkSJ8kxETUFsKOWJfNno6nc5';

// value: the port of root in a guest as a proof stands it: each admin step is its program and words behind the word
// `as-root`, over the guest's own run; a guest Spwn did not make is refused.
export function sudoer(name: string, spwns: boolean, run: GuestRun): RootPort {
    return {
        authorize: async () => {
            if (!spwns) {
                throw notMade.of(name);
            }
            return await Promise.resolve({
                end: async () => {
                    await Promise.resolve();
                },
                run: async (context: Context, command) =>
                    await run(context, ['as-root', command.program, ...(command.args ?? [])]),
            });
        },
    };
}

// value: the engine's own machines over a technology held in memory, through the hypervisor's own sequence, and a
// memory that keeps a record of each machine Spwn made.
export function owned(technology: Technology, shelf: Process): Host {
    return new Host({
        boot: 50,
        clock: () => made,
        grace: 50,
        look: 1,
        open: async () => await Promise.resolve(sequenced(technology)),
        root: sudoer,
        shelf,
    });
}

// value: the record that Spwn made a machine of that name, from the image of the suite, running that system.
export function keep(shelf: Process, name: string, system: string): void {
    shelf.plant(
        store.name,
        name,
        written({ image, made: made.toISOString().replace('.000Z', 'Z'), name, system }),
    );
}

// value: the code a failure carries, empty when the act answered.
export async function code(done: Promise<unknown>): Promise<string> {
    try {
        await done;
        return '';
    } catch (error) {
        return from(error).mode.code;
    }
}
