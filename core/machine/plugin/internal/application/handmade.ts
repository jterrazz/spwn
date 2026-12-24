import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { agents, readersOf } from '../domain/agents.ts';
import { blockIn } from '../domain/filed.ts';
import type { Mark } from '../domain/filed.ts';
import { homeOf } from './agentry.ts';
import type { Home, Seen } from './agentry.ts';
import { bodySum, marksOf } from './filing.ts';
import { sha } from './marking.ts';
import { foundIn } from './owning.ts';

// value: what a person did by hand to a thing Spwn placed, with what repairs it, and the plugin it came from.
export type Handmade = { readonly plugin: string; readonly says: string };

function changed(plugin: string, at: string): string {
    return `${plugin}: ${at} was changed by hand since Spwn placed it, so it is yours and a removal leaves it. To have the plugin's own back, move yours away and install the plugin again`;
}

function fileSaid({ holds, plugin, rel }: Mark, seen: Seen | undefined): string | undefined {
    if (seen === undefined || seen.kind === 'none') {
        return `${plugin}: its file is gone, ~/${rel}. Installing the plugin again places it`;
    }
    return seen.kind === 'file' && sha(seen.text) === holds
        ? undefined
        : changed(plugin, `~/${rel}`);
}

function blockSaid({ holds, plugin, rel }: Mark, seen: Seen | undefined): string | undefined {
    const held = blockIn(seen?.kind === 'file' ? seen.text : '', plugin);
    if (held.state === 'none') {
        return `${plugin}: its block is gone from ~/${rel}. Removing the plugin, then installing it again, writes it back`;
    }
    return held.state === 'whole' && bodySum(held.body) === holds
        ? undefined
        : `${plugin}: its block in ~/${rel} was changed by hand since Spwn wrote it, so it is yours. To have the plugin's own back, take the block out with its two markers, remove the plugin, then install it again`;
}

// invariant: a mark says what Spwn placed, never that it is still there: each file, block and skill a mark names is held
// against what the mark says of it, and one gone or changed by hand is said, with what repairs it. No byte of the
// person's files is in a sentence.
export async function handmadeIn(
    context: Context,
    machine: Pick<Machine, 'name' | 'run'>,
    home: Home,
): Promise<readonly Handmade[]> {
    const marks = marksOf(home).filter(({ kind }) => kind !== 'default' && kind !== 'merge');
    const { at } = await homeOf(
        context,
        machine,
        marks.map((one) => one.rel),
    );
    const placed = marks.flatMap((mark) => {
        const says = (mark.kind === 'file' ? fileSaid : blockSaid)(mark, at.get(mark.rel));
        return says === undefined ? [] : [{ plugin: mark.plugin, says }];
    });
    const skills = foundIn(readersOf(agents), home).flatMap((one) => {
        const place = one.kind === 'skill' ? `${one.folder}/${one.name}` : '';
        const { plugin } = one.owner;
        return home.skills.get(place) === 'changed'
            ? [{ plugin, says: changed(plugin, `~/${place}`) }]
            : [];
    });
    return [...placed, ...skills];
}
