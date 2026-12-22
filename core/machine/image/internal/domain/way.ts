import type { Doubt, Way } from '../../contract/documents.ts';

// value: the way out of what an interrupted build or update left: the act, the one to take after it when there is one,
// and why nothing can tell whose the guest it deletes is.
type Out = { readonly doubt?: Doubt | undefined; readonly then?: Way | undefined; readonly way: Way };

// value: a way out as a row serves it: its sentence, the act it says, and the doubt a face asks about first.
export type Written = { readonly repair: string; readonly unproved?: Doubt; readonly way?: Way };

// value: the name and the Machinefile an image is made again by.
export function making(act: 'again' | 'finish', image: string, machinefile = ''): Way {
    return machinefile === '' ? { act, image } : { act, image, machinefile };
}

// value: the command that deletes a guest nothing can tell, once the person named it for that.
export function doubtfulOut(name: string): string {
    return `spwn images delete ${name} --confirm ${name} --unproved ${name}`;
}

function command({ act, image, machinefile }: Way, doubt?: Doubt): string {
    if (act === 'delete') {
        return doubt === undefined
            ? `spwn images delete ${image} --confirm ${image}`
            : doubtfulOut(image);
    }
    return machinefile === undefined
        ? `spwn images update ${image}`
        : `spwn images build ${machinefile}`;
}

// value: what is said last of a guest: the act that follows, or that nothing else goes.
function after(then?: Way): string {
    return then ? `Then run \`${command(then)}\`.` : 'Your images and machines stay.';
}

function sentence({ doubt, then, way }: Out): string {
    const run = `\`${command(way, doubt)}\``;
    if (way.act === 'delete') {
        const asks = doubt === undefined ? 'Run' : `If nothing of yours is in ${way.image}, run`;
        return `${asks} ${run}. It removes that guest alone. ${after(then)}`;
    }
    return way.act === 'finish'
        ? `Run ${run}, which finishes it.`
        : `Run ${run}, which removes it and starts over.`;
}

// invariant: the sentence is written from the act itself, so the two never name different things.
export function wayOut(out: Out): Written {
    const { doubt, way } = out;
    return { repair: sentence(out), way, ...(doubt === undefined ? {} : { unproved: doubt }) };
}

// invariant: a guest that is not Spwn's has no act: only its owner removes it, with its own tool.
export function notOurs(guest: string, then?: Way): Written {
    return {
        repair: `The guest ${guest} is not one Spwn made. Rename it, or delete it yourself, with Tart. ${after(then)}`,
    };
}
