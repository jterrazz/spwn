import { leaf, program } from '../../../../kernel/configuration/place.ts';
import { imagePath } from '../../../machinefile/contract/machinefile.ts';
import type { Doubted, Way } from '../../contract/documents.ts';
import { buildGuestOf, nextGuestOf } from './image.ts';

// value: the way out of what an interrupted build or update left: the act, the one to take after it when there is one,
// and why nothing can tell whose the guest it deletes is.
type Out = {
    readonly doubted?: Doubted;
    readonly next?: undefined | Way;
    readonly way: Way;
};

// value: a way out as a row serves it: its sentence, the act it says, and the doubt a face asks about first.
export type Written = Doubted & { readonly repair: string; readonly way?: Way };

// value: the name and the Machinefile an image is made again by.
export function making(act: 'again' | 'finish', image: string, machinefile = ''): Way {
    return machinefile === '' ? { act, image } : { act, image, machinefile };
}

// value: the command that deletes a guest by its own name. For one nothing can tell, it then asks a person that name.
export function deleteOf(name: string): string {
    return `${program} images delete ${name} --confirm ${name}`;
}

function command({ act, image, machinefile }: Way): string {
    if (act === 'delete') {
        return deleteOf(image);
    }
    return machinefile === undefined
        ? `${program} images update ${image}`
        : `${program} images build ${imagePath(machinefile)}`;
}

// value: what is said last of a guest: the act that follows, or that nothing else goes.
function after(next?: Way): string {
    return next ? `Then run \`${command(next)}\`.` : 'Your images and machines stay.';
}

function sentence({ doubted, next, way }: Out): string {
    const run = `\`${command(way)}\``;
    if (way.act === 'delete') {
        return doubted?.unproved === undefined
            ? `Run ${run}. It removes that guest alone. ${after(next)}`
            : `If nothing of yours is in ${way.image}, run ${run} at a terminal, and type its name when it asks. It removes that guest alone. ${after(next)}`;
    }
    return way.act === 'finish'
        ? `Run ${run}, which finishes it.`
        : `Run ${run}, which removes it and starts over.`;
}

// invariant: the sentence is written from the act itself, so the two never name different things.
export function wayOut(out: Out): Written {
    return { repair: sentence(out), way: out.way, ...out.doubted };
}

// value: what frees the name of a guest that is not Spwn's: the engine's own Tart, told where its guests are, since a
// Tart that is not told looks in another folder.
export function byHand(guest: string): string {
    const at = `~/.local/share/${leaf}`;
    return `renaming that guest with Tart, or deleting it for good with \`TART_HOME=${at}/vms ${at}/tart/tart.app/Contents/MacOS/tart delete ${guest}\``;
}

// invariant: a guest that is not Spwn's has no act: only its owner removes it, with Tart.
export function notOurs(guest: string, next?: Way): Written {
    return {
        repair: `The guest ${guest} is not one Spwn made. Only you free its name, by ${byHand(guest)}. ${after(next)}`,
    };
}

// value: whether a name is one a build or a new copy of an image is made in.
export function besideName(name: string): boolean {
    return name.startsWith(buildGuestOf('')) || name.startsWith(nextGuestOf(''));
}
