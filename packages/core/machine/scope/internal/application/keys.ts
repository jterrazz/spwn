import { createHash } from 'node:crypto';

import { atEnd, compares, originsOf, standing } from '../../../../extension/filed.ts';
import { defineKey } from '../../../../extension/key.ts';
import type { Key, Prepared } from '../../../../extension/key.ts';
import { thisMac } from '../../../../extension/machine.ts';
import type { Machine } from '../../../../extension/machine.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { changed } from '../../../../kernel/confirmation/known.ts';
import { wire } from '../../../../kernel/schema/schema.ts';
import { writes } from '../../../../kernel/step/step.ts';
import { wantedDocument } from '../../contract/scope.ts';
import { couldDo, levelOf, looks, mayDo, wordOf } from '../domain/level.ts';
import type { Level } from '../domain/level.ts';
import { owns } from './standing.ts';
import type { Next, Now, Standing } from './standing.ts';

const noEffect = 'Spwn keeps it, without effect in this version';
const ownerOnly = 'only the owner, on this computer, changes';
const nothing: Prepared = { removes: [], steps: [] };

// value: what a key is asked for: the machine by its name, and the file that says it, none when none does.
type Asked = { readonly file: string | undefined; readonly name: string };

type Change = {
    readonly does: string;
    readonly next: (now: Now) => Omit<Next, 'file'> | undefined;
    readonly run: readonly string[];
};

function said(notice: string): Prepared {
    return { ...nothing, notices: [notice] };
}

// value: how a sentence names a machine; one a preview foresees has no name yet.
function whoOf(now: Now, name: string): string {
    return now.made === undefined ? 'the new machine' : name;
}

function changing(now: Now, name: string, to: Level, was: Level): Omit<Change, 'next'> {
    const who = whoOf(now, name);
    const could = now.damaged ? 'what it was given is unreadable' : `it could ${couldDo(was)}`;
    return {
        does: `${who} may ${mayDo(to)}; ${could}`,
        run: ['scopes', wordOf(to)],
    };
}

// value: the machine a step is for: its creation, and the sum of the identity of its disk, since two machines of one name
// can be made within the second a creation says. None for one a preview foresees.
function tiedTo(made: Now['made']): string {
    if (made === undefined) {
        return '';
    }
    const sum = createHash('sha256').update(made.disk).digest('hex').slice(0, 16);
    return `${made.creation}/${sum}`;
}

// invariant: what stands is read again as the step runs, and it runs only for the very creation its plan was read of.
function carried(held: Standing, { file, name }: Asked, planned: Now, change: Change): Prepared {
    const by = file === undefined ? 'since its file no longer says it' : `by ${file}`;
    const does = `${change.does}, ${by}; ${noEffect}`;
    return {
        carry: async (context) => {
            const now = await held.now(context, name, planned.disk !== '');
            const same = tiedTo(now.made) === tiedTo(planned.made);
            const next = change.next(now);
            const written =
                same && next !== undefined && (await held.write(context, now, { ...next, file }));
            return written ? [[{ does, output: '' }], undefined] : [[], changed.of(name)];
        },
        removes: [],
        steps: [writes(does, ['record', ...change.run, tiedTo(planned.made)])],
    };
}

// invariant: a scope is lowered before anything else, whatever becomes of the other keys, and never by more than is
// asked: what stands as the step runs is never raised by it.
function lowered(held: Standing, asked: Asked, now: Now, wanted: Level): Prepared {
    if (now.kept === looks && !now.damaged) {
        return nothing;
    }
    const to = Math.min(wanted, now.level);
    return carried(held, asked, now, {
        ...changing(now, asked.name, to, now.kept),
        next: ({ guarded, level }) => ({ guarded, level: Math.min(to, level) }),
    });
}

// invariant: a scope is given last, and only beside a disk that is told to be the one Spwn made.
function raised(held: Standing, asked: Asked, now: Now, wanted: Level): Prepared {
    const { name } = asked;
    if (now.disk === '' && now.made !== undefined) {
        const notice = `no scope is given to ${name}: Spwn cannot tell that its disk is the one it made`;
        return { ...lowered(held, asked, now, wanted), notices: [notice] };
    }
    const next = ({ disk, guarded }: Now): Omit<Next, 'file'> | undefined =>
        disk === '' ? undefined : { guarded, level: wanted };
    return atEnd(carried(held, asked, now, { ...changing(now, name, wanted, now.level), next }));
}

async function scoped(
    held: Standing,
    context: Context,
    asked: Asked,
    wanted: Level,
): Promise<Prepared> {
    const now = await held.now(context, asked.name, wanted !== looks);
    const settled = wanted === now.level && (wanted !== looks || now.kept === looks);
    if (settled && !now.damaged) {
        return nothing;
    }
    if (!owns(context) && !compares(context)) {
        return said(`${ownerOnly} what ${asked.name} may do to machines: left as it is`);
    }
    return wanted > now.level
        ? raised(held, asked, now, wanted)
        : lowered(held, asked, now, wanted);
}

async function guarding(
    held: Standing,
    context: Context,
    asked: Asked,
    wanted: boolean,
): Promise<Prepared> {
    const { name } = asked;
    const now = await held.now(context, name, false);
    if (wanted === now.guarded) {
        return nothing;
    }
    if (!owns(context) && !compares(context)) {
        return said(`${ownerOnly} whether ${name} is protected: left as it is`);
    }
    const who = whoOf(now, name);
    const plan = carried(held, asked, now, {
        does: wanted
            ? `${who} is protected so that only the owner may delete it`
            : `${who} is no longer protected`,
        next: ({ level }) => ({ guarded: wanted, level }),
        run: ['protected', String(wanted)],
    });
    return wanted ? plan : atEnd(plan);
}

function askedOf(context: Context, machine: Machine, key: string): Asked {
    return { file: originsOf(context).get(key), name: machine.name() };
}

// value: the two keys, the scope first, each read whether the file holds it or not, since a line left out withdraws.
export function keysOf(held: Standing): readonly Key[] {
    const spwn = defineKey({
        items: () => [],
        name: 'spwn',
        prepare: async (context, machine, wanted) => {
            const level = levelOf(wanted?.scopes);
            if (machine.name() === thisMac) {
                return level === looks ? nothing : said('This Mac is given no scope by a file');
            }
            return await scoped(held, context, askedOf(context, machine, 'spwn'), level);
        },
        wanted: wantedDocument,
    });
    const guard = defineKey({
        items: () => [],
        name: 'protected',
        prepare: async (context, machine, wanted = false) => {
            if (machine.name() === thisMac) {
                return wanted ? said('This Mac is not protected by a file') : nothing;
            }
            return await guarding(held, context, askedOf(context, machine, 'protected'), wanted);
        },
        wanted: wire.bool(),
    });
    return [standing(spwn), standing(guard)];
}
