import { documentsOf, validates } from '../../../../extension/filed.ts';
import { Key } from '../../../../extension/key.ts';
import type { Prepared } from '../../../../extension/key.ts';
import { refusal } from '../../../../extension/strict.ts';
import { isWithheld } from '../../../../kernel/confirmation/confirmation.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { held } from '../../../../kernel/failure/failure.ts';
import { imageKey, imageOf, possible, sized, sizeKey, sizeOf } from '../domain/defaults.ts';
import { disk, gigabytes, macOS } from '../domain/machine.ts';

// value: the system an image runs, by its name, empty when none is known.
type SystemOf = (context: Context, image: string) => Promise<string>;

async function none(): Promise<readonly never[]> {
    return await Promise.resolve([]);
}

// value: why no machine could be made with what the size asks, whatever its image, or with its disk under the image of
// the file; none when one could, or when the system of the image is not known.
async function undersized(
    context: Context,
    wanted: string,
    system: SystemOf,
): Promise<Error | undefined> {
    const { cpus, disk: asked, memory } = sizeOf(wanted);
    const never = refusal(() => {
        possible(sized(cpus, memory, asked));
    });
    if (never !== undefined) {
        return never;
    }
    const image = imageOf(documentsOf(context).get(imageKey));
    if (asked === '' || image === '' || (await system(context, image)) !== macOS) {
        return undefined;
    }
    return refusal(() => disk('disk', macOS, 0, gigabytes(asked)));
}

// invariant: a size is read once, at the create, where a flag may replace it, so a size no machine made from the file
// could have refuses the file as it is validated, and is only said, to a person, by a preview and by a plan: a machine
// made with a flag still follows its file.
async function sizing(context: Context, wanted: string, system: SystemOf): Promise<Prepared> {
    const why = await undersized(context, wanted, system);
    if (why !== undefined && validates(context)) {
        throw why;
    }
    const says =
        why === undefined || isWithheld(context) ? [] : [held(why)?.subject ?? why.message];
    return {
        notices: says.map((one) => `a create refuses this size: ${one}`),
        removes: [],
        steps: [],
    };
}

// invariant: a Machinefile's `image:` and `size:` are the brick's keys: each plans nothing on a machine
// that exists, since they are read once, as defaults, by a create `--from` the file; a document that is no image's
// name or no size is refused when the file is read, by the words a create would refuse it with.
export function keys(system: SystemOf = async () => await Promise.resolve('')): readonly Key[] {
    return [
        new Key({ accepts: (raw) => refusal(() => imageOf(raw)), name: imageKey, plan: none }),
        new Key({
            accepts: (raw) => refusal(() => sizeOf(raw)),
            name: sizeKey,
            prepare: async (context, _machine, wanted) => await sizing(context, wanted, system),
        }),
    ];
}
