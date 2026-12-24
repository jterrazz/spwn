import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { ByHand } from '../../contract/documents.ts';
import { agents, readersOf } from '../domain/agents.ts';
import { blockIn } from '../domain/filed.ts';
import type { Mark } from '../domain/filed.ts';
import { homeOf } from './agentry.ts';
import type { Home, Seen } from './agentry.ts';
import { bodySum, marksOf } from './filing.ts';
import { sha } from './marking.ts';
import { foundIn } from './owning.ts';

// value: what a person did by hand to a thing Spwn placed: the plugin it came from, whether the thing is gone or changed,
// why it is said, and what brings the plugin's own back.
export type Handmade = ByHand & { readonly plugin: string };

// value: one of them as a list or a page says it, whole.
export const saidOf = ({ fix, plugin, why }: Handmade): string => `${plugin}: ${why}. ${fix}`;

const joined = (words: readonly string[]): string => [...new Set(words)].join('. ');

// value: all a person did by hand to what one plugin placed, as the row of that plugin says it once; a thing gone is said
// before one changed.
export function madeOf(all: readonly Handmade[], plugin: string): { readonly handmade?: ByHand } {
    const mine = all.filter((one) => one.plugin === plugin);
    if (mine.length === 0) {
        return {};
    }
    return {
        handmade: {
            fix: joined(mine.map((one) => one.fix)),
            state: mine.some((one) => one.state === 'gone') ? 'gone' : 'changed',
            why: joined(mine.map((one) => one.why)),
        },
    };
}

function changed(plugin: string, at: string): Handmade {
    return {
        fix: 'Move it away, then install again',
        plugin,
        state: 'changed',
        why: `${at} changed by hand, so a removal leaves it`,
    };
}

function fileSaid({ holds, plugin, rel }: Mark, seen: Seen | undefined): Handmade | undefined {
    if (seen === undefined || seen.kind === 'none') {
        return {
            fix: 'Install the plugin again',
            plugin,
            state: 'gone',
            why: `its file is gone, ~/${rel}`,
        };
    }
    return seen.kind === 'file' && sha(seen.text) === holds
        ? undefined
        : changed(plugin, `~/${rel}`);
}

function blockSaid({ holds, plugin, rel }: Mark, seen: Seen | undefined): Handmade | undefined {
    const held = blockIn(seen?.kind === 'file' ? seen.text : '', plugin);
    if (held.state === 'none') {
        return {
            fix: 'Remove the plugin, then install it again',
            plugin,
            state: 'gone',
            why: `its block is gone from ~/${rel}`,
        };
    }
    return held.state === 'whole' && bodySum(held.body) === holds
        ? undefined
        : {
              fix: 'Take the block and its two markers out, remove the plugin, then install it again',
              plugin,
              state: 'changed',
              why: `its block in ~/${rel} was changed by hand, so it is yours`,
          };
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
        const made = (mark.kind === 'file' ? fileSaid : blockSaid)(mark, at.get(mark.rel));
        return made === undefined ? [] : [made];
    });
    const skills = foundIn(readersOf(agents), home).flatMap((one) => {
        const place = one.kind === 'skill' ? `${one.folder}/${one.name}` : '';
        const { plugin } = one.owner;
        return home.skills.get(place) === 'changed' ? [changed(plugin, `~/${place}`)] : [];
    });
    return [...placed, ...skills];
}
