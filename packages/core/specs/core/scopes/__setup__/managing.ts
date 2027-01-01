import { strict } from '../../../../extension/strict.ts';
import { planning } from '../../../../kernel/call/planning.ts';
import { given } from '../../../../kernel/confirmation/confirmation.ts';
import { background } from '../../../../kernel/confirmation/context.ts';
import { fleet } from '../../../../machine/machine/contract/documents.ts';
import { ask } from '../../__setup__/ask.ts';
import type { Laid } from '../../__setup__/laid.ts';
import type { Fleet, Options } from '../../__setup__/machines.ts';
import { asking, dev } from './asking.ts';
import { applied, manages, scoped } from './scoped.ts';

const encoder = new TextEncoder();

// value: the record Spwn keeps of the image base, which it fetched.
const record = JSON.stringify({
    fetched: '2026-11-30T00:00:00Z',
    kind: 'image-record',
    machinefile: '@spwn/base',
    name: 'base',
    sealed: true,
    source: `ghcr.io/cirruslabs/ubuntu@sha256:${'2'.repeat(64)}`,
    system: 'linux',
});
export const planted = [{ document: encoder.encode(record), key: 'base', store: 'machine.images' }];

// value: dev and the image base; then lab, which dev made.
const maker: Laid = { name: 'dev', running: false, whole: true };
const image: Laid = { name: 'base', recorded: false, running: false, whole: true };
export const child: Laid = { by: dev.creation, name: 'lab', running: false, whole: true };

// value: a Library whose one file says each key a machine that makes one leaves to the owner.
export const shelf: NonNullable<Options['besides']> = () => ({
    library: async (_context, name) => {
        const text =
            "kind: machinefile\nsummary: 'Dev.'\nimage: base\nsize:\n    cpus: 2\n    memory: 4G\npoem: hello\nprotected: true\nspwn:\n    scopes: [machines:manage]\n";
        return await Promise.resolve([encoder.encode(text), name === '@own/dev'] as const);
    },
});

// value: a fleet where dev may manage, the machines given beside it, over guests that are made, resized and booted.
export async function managing(laid: readonly Laid[] = [], options: Options = {}): Promise<Fleet> {
    const on = await scoped(manages, [maker, image, ...laid], {
        planted,
        ...options,
        guests: { registry: 'base', resizes: true, ...options.guests },
    });
    await applied(on);
    return on;
}

// value: the mark a plan of the delete answers, or what refused it.
export async function marked(on: Fleet, name: string, by = dev): Promise<string> {
    const plan = await asking(on, by).calls('machines.delete', { name }, planning(background()));
    return /"seen":"(?<mark>[^"]+)"/u.exec(plan)?.groups?.mark ?? plan;
}

// value: how a machine deletes one: it reads its mark in the plan, then says it with its yes. What it was answered.
export async function deletes(on: Fleet, name: string, by = dev, mark?: string): Promise<string> {
    const { calls } = asking(on, by);
    const seen = mark ?? (await marked(on, name, by));
    return await calls('machines.delete', { name, seen }, given(background()));
}

// value: the machines of the fleet, as its owner lists them.
export async function names(on: Fleet): Promise<readonly string[]> {
    const { machines } = strict(await ask(on, 'machines', 'list'), fleet);
    return machines.filter((one) => one.kind === undefined).map((one) => one.id);
}
