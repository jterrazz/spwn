import type { Plan } from '../../../../../../kernel/call/call.ts';
import { background } from '../../../../../../kernel/confirmation/context.ts';
import { inProcess } from '../../../../../../kernel/record/process.ts';
import { Technology } from '../../../../../hypervisor/specs/__setup__/technology.adapter.ts';
import { base, builder, devFile, from, older, pinned } from '../../__setup__/images.ts';
import type { held } from '../../__setup__/replaced.ts';

const context = background();

export type Mac = Awaited<ReturnType<typeof held>>;

export async function planned({ images }: Pick<Mac, 'images'>, name: string): Promise<Plan> {
    return await (name === 'macos'
        ? images.updating(context, { image: name })
        : images.building(context, { machinefile: devFile }));
}

export async function acted({ images }: Pick<Mac, 'images'>, name: string): Promise<unknown> {
    return await (name === 'macos'
        ? images.update(context, { image: name })
        : images.build(context, { machinefile: devFile }));
}

// value: all a plan may not change: the records kept, the guests there, what the hypervisor was asked to do, and the
// builds written down.
export async function whole({
    built,
    shelf,
    technology,
}: Pick<Mac, 'built' | 'shelf' | 'technology'>) {
    return [
        await shelf.all(context),
        await technology.guests(),
        [...technology.asked()],
        [...built.made],
        [...built.baked],
    ];
}

// value: a Mac that holds nothing, over the project it is handed.
export function empty(files = new Map([[devFile, from(base)]])) {
    const technology = new Technology().registry(pinned, 'macos').registry(older, 'macos');
    const shelf = inProcess();
    const [images, built] = builder(technology, shelf, files);
    return { built, images, shelf, technology };
}

// value: what a call answers in words, its refusal whole.
export async function words(said: Promise<unknown>): Promise<string> {
    return await said.then(() => '').catch(String);
}
