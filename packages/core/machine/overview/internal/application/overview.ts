import type { Machine } from '../../../../extension/machine.ts';
import type { Page } from '../../../../extension/page.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Briefs, Line, Need, Overview } from '../../contract/overview.ts';
import type { Verdict } from '../../contract/rows.ts';
import { unsaid } from '../domain/line.ts';

// value: what the needs brick read of a machine, ranked there.
export type Needs = (context: Context, machine: string) => Promise<readonly Need[]>;

// value: whether a machine is stopped now.
export type Stopped = (context: Context, machine: string) => Promise<boolean>;

// value: the processors and the memory in megabytes what runs a machine holds now, each left out when it holds none.
export type Sized = { readonly cpus?: number; readonly memory?: number };

// value: the size what runs a machine holds now, read at each asking.
export type Reading = (context: Context, machine: string) => Promise<Sized>;

// value: the title a face shows a machine by, none for a machine shown by its name.
export type Titled = (context: Context, machine: string) => Promise<string | undefined>;

// value: what a read of a machine is handed beside its needs and its lines: the size what runs it holds now, none
// saying none holds any, and the title it is shown by, none saying each is shown by its name.
export type Reads = {
    readonly evidence?: (context: Context, machine: string) => Promise<undefined | Verdict>;
    readonly sized?: Reading;
    readonly titled?: Titled;
};

// value: a page that says a line of a machine, and whether its extension is on there, none saying it always is.
export type Brief = Page & {
    readonly on?: (context: Context, machine: string) => Promise<boolean>;
};

export class Overviews {
    // invariant: what a machine needs is the needs brick's, read on this Mac and ranked there; the overview reads no
    // check itself and orders nothing.
    readonly #evidence: Reads['evidence'];
    readonly #needs: Needs;
    // invariant: every page that says a line says it on every reading, in the order the pages were given; one whose
    // extension is off is not asked, and one whose switch cannot be read is said not read.
    readonly #briefs: readonly Brief[];
    // value: whether a machine is stopped; none says none is.
    readonly #stopped: Stopped | undefined;
    // value: the size what runs a machine holds now; none says none holds any.
    readonly #sized: Reading | undefined;
    // value: the title a face shows a machine by; none says every machine is shown by its name.
    readonly #titled: Titled | undefined;

    constructor(needs: Needs, briefs: readonly Brief[], stopped?: Stopped, reads: Reads = {}) {
        this.#evidence = reads.evidence;
        this.#needs = needs;
        this.#briefs = briefs;
        this.#stopped = stopped;
        this.#sized = reads.sized;
        this.#titled = reads.titled;
    }

    async #still(context: Context, machine: Machine): Promise<boolean> {
        return (await this.#stopped?.(context, machine.name())) === true;
    }

    // invariant: no page is asked its line of a machine that is stopped: what one kept of it was read while it ran.
    async #lines(context: Context, machine: Machine, still: boolean): Promise<readonly Line[]> {
        if (still) {
            return [];
        }
        const lines: Line[] = [];
        for (const shown of this.#briefs) {
            if (shown.brief === undefined) {
                continue;
            }
            try {
                if (shown.on !== undefined && !(await shown.on(context, machine.name()))) {
                    continue;
                }
                const says = await shown.brief(context, machine);
                lines.push({ page: shown.id, title: shown.title, says });
            } catch (error) {
                lines.push(unsaid(shown.id, shown.title, error));
            }
        }
        return lines;
    }

    async #result(context: Context, machine: Machine): Promise<{ readonly verdict?: Verdict }> {
        if (this.#evidence === undefined) {
            return {};
        }
        try {
            const verdict = await this.#evidence(context, machine.name());
            return verdict === undefined ? {} : { verdict };
        } catch {
            return { verdict: { says: 'Checks unavailable', differ: 0, unread: 0 } };
        }
    }

    async brief(context: Context, machine: Machine): Promise<Briefs> {
        const stopped = await this.#still(context, machine);
        return {
            ...(await this.#result(context, machine)),
            machine: machine.name(),
            lines: await this.#lines(context, machine, stopped),
            ...(stopped ? { stopped } : {}),
        };
    }

    // invariant: a machine stopped is said stopped, beside the needs the needs brick read of it, which are none while
    // it is; a machine that runs, or one no reader says is stopped, carries no such mark. The processors and the memory
    // are what runs the machine holds at this reading, never a record of them; a size none says, or one that could not
    // be read, is left out. A machine given a title carries it, the name the first run gave This Mac; a title that
    // could not be read is left out.
    async read(context: Context, machine: Machine): Promise<Overview> {
        const needs = await this.#needs(context, machine.name());
        const stopped = await this.#still(context, machine);
        const sized: Sized =
            this.#sized === undefined
                ? {}
                : await this.#sized(context, machine.name()).catch((): Sized => ({}));
        const title = await this.#titled?.(context, machine.name()).catch(() => undefined);
        return {
            machine: machine.name(),
            needs,
            ...(await this.#result(context, machine)),
            lines: await this.#lines(context, machine, stopped),
            ...(stopped ? { stopped } : {}),
            ...(sized.cpus === undefined ? {} : { cpus: sized.cpus }),
            ...(sized.memory === undefined ? {} : { memory: sized.memory }),
            ...(title === undefined ? {} : { title }),
        };
    }
}
