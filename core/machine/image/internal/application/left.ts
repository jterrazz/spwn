import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Image } from '../../contract/documents.ts';
import { interrupted } from '../../contract/images.ts';
import type { Store } from './gateway/store.ts';
import { saying } from './said.ts';

// value: the guests interrupted builds left, each said as an image of its own name, which `images delete` takes alone.
export async function left(context: Context, store: Store): Promise<readonly Image[]> {
    const builds = await saying('what interrupted builds left', store.left(context));
    return builds.map(({ base, guest }) => ({
        name: guest,
        source: base,
        state: interrupted,
        system: '',
    }));
}
