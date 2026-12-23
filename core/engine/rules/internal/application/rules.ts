import { thisMac } from '../../../../extension/machine.ts';
import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { thisMacCreation } from '../../../../kernel/record/forgotten.ts';
import { open } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import {
    badChoice,
    badHour,
    catalogue,
    choice,
    fleetOnly,
    hour,
    hours,
    named,
    noGuest,
    schedule,
    switches,
} from '../../contract/rules.ts';
import type { Id, Rule, Upkeep } from '../../contract/rules.ts';
import { latest } from '../domain/policy.ts';
import type { Run } from '../domain/policy.ts';

export type Journal = {
    readonly lines: (context: Context) => Promise<readonly Run[]>;
    readonly keep: (
        context: Context,
        name: string,
        ended: unknown,
        detail: { readonly actor: 'upkeep'; readonly rule?: Id; readonly took?: number },
    ) => Promise<void>;
};

const bytes = (row: unknown): Uint8Array => new TextEncoder().encode(marshal(row));

type Creation = (context: Context, machine: string) => Promise<string>;

function perGuest(id: Id): boolean {
    return id === 'difference' || id === 'security' || id === 'accounts';
}

export class Rules {
    readonly #creation: Creation | undefined;
    readonly #choices;
    readonly #hours;
    readonly journal: Journal;
    constructor(shelf: Shelf, journal: Journal, creation?: Creation) {
        this.#creation = creation;
        this.#choices = open(switches, choice, shelf);
        this.#hours = open(hours, schedule, shelf);
        this.journal = journal;
    }
    async #scope(context: Context, machine: string): Promise<string> {
        if (machine === '') {
            return '';
        }
        const creation = await this.#creation?.(context, machine).catch(() => undefined);
        if (creation === undefined || creation === '' || creation === thisMacCreation) {
            throw noGuest.of(machine);
        }
        return creation;
    }
    async #effective(context: Context, id: Id, creation: string) {
        if (creation !== '') {
            if (!perGuest(id)) {
                return { on: false };
            }
            const [override] = await this.#choices.get(context, `${creation}/${id}`);
            if (override !== undefined) {
                return { on: override.on, inherited: false };
            }
        }
        const [row] = await this.#choices.get(context, id);
        return { on: row?.on ?? false, ...(creation === '' ? {} : { inherited: true }) };
    }
    async on(context: Context, id: Id, creation = ''): Promise<boolean> {
        const effective = await this.#effective(context, id, creation);
        return effective.on;
    }
    async forMachine(context: Context, id: Id, machine: string): Promise<boolean> {
        const creation =
            machine === '' || machine === thisMac ? '' : await this.#scope(context, machine);
        return await this.on(context, id, creation);
    }
    async show(context: Context): Promise<Upkeep> {
        const [row] = await this.#hours.get(context, 'fleet');
        return { at: row?.at ?? '03:00' };
    }
    async set(context: Context, at: string): Promise<Upkeep> {
        if (!hour.test(at)) {
            throw badHour.of(at);
        }
        await this.#hours.put(context, 'fleet', bytes({ kind: schedule.kind, at }));
        return { at };
    }
    async switch(context: Context, id: string, on: boolean): Promise<Rule> {
        const rule = named(id);
        const last = latest(rule.id, await this.journal.lines(context));
        await this.#choices.put(context, id, bytes({ kind: choice.kind, on }));
        return { ...rule, on, ...last };
    }
    async choose(context: Context, id: string, machine: string, mode: string): Promise<Rule> {
        const rule = named(id);
        if (!perGuest(rule.id)) {
            throw fleetOnly.of(id);
        }
        if (!['on', 'off', 'inherit'].includes(mode)) {
            throw badChoice.of(mode);
        }
        if (machine === '') {
            throw noGuest.of(machine);
        }
        const creation = await this.#scope(context, machine);
        const key = `${creation}/${rule.id}`;
        await (mode === 'inherit'
            ? this.#choices.delete(context, key)
            : this.#choices.put(context, key, bytes({ kind: choice.kind, on: mode === 'on' })));
        return { ...rule, ...(await this.#effective(context, rule.id, creation)) };
    }
    async list(context: Context, machine = ''): Promise<{ rules: Rule[]; upkeep: string }> {
        const creation = await this.#scope(context, machine);
        const lines = creation === '' ? await this.journal.lines(context) : [];
        const rules = await Promise.all(
            catalogue.map(async (one) => ({
                ...one,
                ...(await this.#effective(context, one.id, creation)),
                ...latest(one.id, lines),
            })),
        );
        const { at } = await this.show(context);
        return { rules, upkeep: at };
    }
}
