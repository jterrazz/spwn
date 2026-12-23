import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Book } from '../../../../kernel/record/record.ts';
import type { Choices } from '../../contract/state.ts';
import { switchDocument } from '../../contract/switches.ts';
import type { Switch } from '../../contract/switches.ts';

// value: how far a choice of the owner reaches: one machine, or every machine of this engine.
export type Level = 'all' | 'switch';

// value: whether an extension is on, and what decided it: the line of the followed file, its owner's choice at one of
// the two levels, or the default.
export type Decided = { readonly from: 'default' | 'file' | Level; readonly on: boolean };

// invariant: one order: the choice of the machine, then of every machine.
export const levels: readonly Level[] = ['switch', 'all'];

export function word(on: boolean): 'off' | 'on' {
    return on ? 'on' : 'off';
}

// value: a choice taken as if it was made at a level, or as if none was made there.
export type Supposed = { readonly level: Level; readonly on: boolean | undefined };

type Given = {
    readonly book: () => Book<Switch>;
    readonly creation?: (context: Context, machine: string) => Promise<string>;
    readonly opted: readonly string[];
};

const rowOf = (on: boolean): Uint8Array =>
    new TextEncoder().encode(JSON.stringify({ kind: switchDocument.kind, on }));

// value: the choices of the owner as the memory keeps them, one row per level and extension.
export class Chosen {
    readonly #given: Given;

    constructor(given: Given) {
        this.#given = given;
    }

    // invariant: a choice of one machine is kept under its creation (plan amendment 206), or its word with none
    // handed. A wider one is kept under a word that opens with `*`, which no machine's name or creation may hold, so a
    // machine named `all` is never read as a level, nor a level as a machine.
    async #key(context: Context, level: Level, machine: string, name: string): Promise<string> {
        const about =
            level === 'switch'
                ? ((await this.#given.creation?.(context, machine)) ?? machine)
                : `*${level}`;
        return `${about}/${name}`;
    }

    async at(
        context: Context,
        level: Level,
        machine: string,
        name: string,
    ): Promise<boolean | undefined> {
        const key = await this.#key(context, level, machine, name);
        const [row, found] = await this.#given.book().get(context, key);
        return found ? row?.on : undefined;
    }

    // value: what the owner's choices say of an extension on a machine, the nearest first, or the default; `as` is
    // read in place of what is kept at its level.
    async decided(
        context: Context,
        machine: string,
        name: string,
        as?: Supposed,
    ): Promise<Decided> {
        for (const level of levels) {
            const on = level === as?.level ? as.on : await this.at(context, level, machine, name);
            if (on !== undefined) {
                return { from: level, on };
            }
        }
        return { from: 'default', on: !this.#given.opted.includes(name) };
    }

    // value: what they say of it with no choice made for that one machine.
    async beneath(context: Context, machine: string, name: string): Promise<Decided> {
        return await this.decided(context, machine, name, { level: 'switch', on: undefined });
    }

    // value: every choice that bears on a machine, each by its level, over the default.
    async every(context: Context, machine: string, name: string): Promise<Choices> {
        const said: Partial<Record<Level, string>> = {};
        for (const level of levels) {
            const on = await this.at(context, level, machine, name);
            if (on !== undefined) {
                said[level] = word(on);
            }
        }
        return { ...said, default: word(!this.#given.opted.includes(name)) };
    }

    // value: whether a person's yes keeps the machine running for an extension: a row of its own beside its switch, under
    // the creation of the machine, so it goes with it, and no switch, file or wider choice ever writes one.
    async approved(context: Context, machine: string, name: string): Promise<boolean> {
        const key = await this.#key(context, 'switch', machine, name);
        const [row, found] = await this.#given.book().get(context, `${key}/kept`);
        return found && row?.on === true;
    }

    async approve(
        context: Context,
        at: { readonly machine: string; readonly name: string },
        yes: boolean,
    ): Promise<void> {
        const key = `${await this.#key(context, 'switch', at.machine, at.name)}/kept`;
        await (yes
            ? this.#given.book().put(context, key, rowOf(true))
            : this.#given.book().delete(context, key));
    }

    // invariant: a choice is one row written, or deleted when none is handed; one that is not on ends the yes with it.
    async keep(
        context: Context,
        level: Level,
        at: { readonly machine: string; readonly name: string },
        on?: boolean,
    ): Promise<void> {
        const key = await this.#key(context, level, at.machine, at.name);
        if (level === 'switch' && on !== true) {
            await this.approve(context, at, false);
        }
        if (on === undefined) {
            await this.#given.book().delete(context, key);
            return;
        }
        await this.#given.book().put(context, key, rowOf(on));
    }
}
