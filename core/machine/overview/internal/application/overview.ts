import type { Machine } from '../../../../extension/machine.ts';
import type { Page } from '../../../../extension/page.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Briefs, Line, Need, Overview } from '../../contract/overview.ts';
import { unsaid } from '../domain/line.ts';

// value: what the needs brick read of a machine, ranked there.
export type Needs = (context: Context, machine: string) => Promise<readonly Need[]>;

export class Overviews {
    // invariant: what a machine needs is the needs brick's, read on this Mac and ranked there; the overview reads no
    // check itself and orders nothing.
    readonly #needs: Needs | undefined;
    // invariant: every page that says a line says it on every reading, in the order the pages were given.
    readonly #briefs: readonly Page[];

    constructor(needs: Needs | undefined, briefs: readonly Page[]) {
        this.#needs = needs;
        this.#briefs = briefs;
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

    async read(context: Context, machine: Machine): Promise<Overview> {
        const needs = this.#needs === undefined ? [] : await this.#needs(context, machine.name());
        return { machine: machine.name(), needs, lines: await this.#lines(context, machine) };
    }
}
