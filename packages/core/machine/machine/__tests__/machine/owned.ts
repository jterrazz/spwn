import { notMade, rootRefused } from '../../../../engine/system/contract/errors.ts';
import type { Admin, GuestRun, RootPort } from '../../../../engine/system/contract/root.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { from } from '../../../../kernel/failure/mode.ts';
import type { Process } from '../../../../kernel/record/process.ts';
import { fake } from '../../../hypervisor/__tests__/environment/fake.ts';
import type { Technology } from '../../../hypervisor/__tests__/environment/technology.adapter.ts';
import { Host } from '../../internal/infrastructure/own/host.ts';
import { store, written } from '../../internal/infrastructure/own/record.ts';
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

// value: an admin step as a guest of the proofs reads it.
function asRoot({ args = [], program }: Admin['command']): readonly string[] {
    return ['as-root', program, ...args];
}

// value: the port of root in a guest as a proof stands it: each admin step is its program and words behind the word
// `as-root`, over the guest's own run; a guest Spwn did not make is refused, and so is a step it was not handed.
export function sudoer(name: string, spwns: boolean, run: GuestRun): RootPort {
    return {
        authorize: async (_context, steps) => {
            if (!spwns) {
                throw notMade.of(name);
            }
            return await Promise.resolve({
                end: async () => {
                    await Promise.resolve();
                },
                run: async (context: Context, command) => {
                    const asked = asRoot(command);
                    if (
                        !steps.some((step) => asRoot(step.command).join('\n') === asked.join('\n'))
                    ) {
                        throw rootRefused.of(command.program);
                    }
                    return await run(context, asked);
                },
            });
        },
    };
}

// value: the engine's own machines over a technology held in memory, through the hypervisor's own sequence, and a
// memory that keeps a record of each machine Spwn made. A guest is asked whether it lives as often as a proof says, or
// as it ships.
export function owned(
    technology: Technology,
    shelf: Process,
    pressure?: () => Promise<string>,
    asking?: Parameters<typeof fake>[1],
): Host {
    return new Host({
        ...(pressure === undefined ? {} : { pressure }),
        boot: 50,
        clock: () => made,
        grace: 50,
        look: 1,
        open: async () => await Promise.resolve(fake(technology, asking)),
        root: sudoer,
        shelf,
    });
}

// value: the record that Spwn made a machine of that id, from the image of the suite, running that system, its name
// the one given, else its id.
export function keep(shelf: Process, id: string, system: string, name = id): void {
    shelf.plant(
        store.name,
        id,
        written({ id, image, made: made.toISOString().replace('.000Z', 'Z'), name, system }),
    );
}

// value: the same record, with the identity its guest was made with.
export function keepOwn(shelf: Process, id: string, guest: string, name = id): void {
    const at = made.toISOString().replace('.000Z', 'Z');
    shelf.plant(store.name, id, written({ guest, id, image, made: at, name, system: 'linux' }));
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
