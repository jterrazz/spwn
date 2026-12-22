import { marshal } from '../../../../kernel/call/json.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import { open } from '../../../../kernel/record/record.ts';
import type { Shelf } from '../../../../kernel/record/record.ts';
import {
    badHour,
    catalogue,
    choice,
    hour,
    hours,
    named,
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

export class Rules {
    readonly #choices;
    readonly #hours;
    readonly journal: Journal;
    constructor(shelf: Shelf, journal: Journal) {
        this.#choices = open(switches, choice, shelf);
        this.#hours = open(hours, schedule, shelf);
        this.journal = journal;
    }
    async on(context: Context, id: Id): Promise<boolean> {
        const [row] = await this.#choices.get(context, id);
        return row?.on ?? false;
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
    async list(context: Context): Promise<{ rules: Rule[]; upkeep: string }> {
        const lines = await this.journal.lines(context);
        const rules = await Promise.all(
            catalogue.map(async (one) => ({
                ...one,
                on: await this.on(context, one.id),
                ...latest(one.id, lines),
            })),
        );
        const { at } = await this.show(context);
        return { rules, upkeep: at };
    }
}
