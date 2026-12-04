import type { Machine } from '../../../../extension/machine.ts';
import type { Page } from '../../../../extension/page.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Briefs, Line, Need, Overview } from '../../contract/overview.ts';
import { unsaid } from '../domain/line.ts';

// value: what the needs brick read of a machine, ranked there.
export type Needs = (context: Context, machine: string) => Promise<readonly Need[]>;

// value: whether a machine is stopped now.
export type Stopped = (context: Context, machine: string) => Promise<boolean>;

export class Overviews {
    // invariant: what a machine needs is the needs brick's, read on this Mac and ranked there; the overview reads no
    // check itself and orders nothing.
    readonly #needs: Needs;
    // invariant: every page that says a line says it on every reading, in the order the pages were given.
    readonly #briefs: readonly Page[];
    // value: whether a machine is stopped; none says none is.
    readonly #stopped: Stopped | undefined;

    constructor(needs: Needs, briefs: readonly Page[], stopped?: Stopped) {
        this.#needs = needs;
        this.#briefs = briefs;
        this.#stopped = stopped;
    }

    async #lines(context: Context, machine: Machine): Promise<readonly Line[]> {
        const lines: Line[] = [];
        for (const shown of this.#briefs) {
            if (shown.brief === undefined) {
                continue;
            }
            try {
                const says = await shown.brief(context, machine);
                lines.push({ page: shown.id, title: shown.title, says });
            } catch (error) {
                lines.push(unsaid(shown.id, shown.title, error));
            }
        }
        return lines;
    }

    async brief(context: Context, machine: Machine): Promise<Briefs> {
        return { machine: machine.name(), lines: await this.#lines(context, machine) };
    }

    // invariant: a machine stopped is said stopped, beside the needs the needs brick read of it, which are none while
    // it is (plan amendment 140 (c)); a machine that runs, or one no reader says is stopped, carries no such mark.
    async read(context: Context, machine: Machine): Promise<Overview> {
        const needs = await this.#needs(context, machine.name());
        const stopped = (await this.#stopped?.(context, machine.name())) === true;
        return {
            machine: machine.name(),
            needs,
            lines: await this.#lines(context, machine),
            ...(stopped ? { stopped } : {}),
        };
    }
}
