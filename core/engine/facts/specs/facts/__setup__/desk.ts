import { bind } from '../../../../../kernel/call/call.ts';
import type { Fresh, Handler } from '../../../../../kernel/call/call.ts';
import { background, looks, withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { drainingOn } from '../../../../../kernel/confirmation/drained.ts';
import { failed, notFound } from '../../../../../kernel/failure/failure.ts';
import { Mode } from '../../../../../kernel/failure/mode.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { compose } from '../../../composition.ts';
import type { Changed } from '../../../composition.ts';
import type { Change } from '../../../contract/facts.ts';
import type { Last } from '../../../contract/lasting.ts';
import { Clock, settled } from './clock.ts';

export const removed = new Mode({
    code: 'desk.removed',
    repair: 'make it again',
    type: notFound,
    when: 'there is nothing of that name',
});

export const slow = new Mode({
    code: 'desk.slow',
    repair: 'wait',
    type: failed,
    when: 'the read was too slow',
});

type Given = {
    readonly folder?: (changed: () => void) => () => void;
    readonly fresh?: Fresh;
    readonly secret?: true;
    readonly seed?: number;
    readonly whose?: () => Promise<string | undefined>;
};

const inputs = { name: { fallback: '', help: 'which one', how: 'flag' } } as const;

function isChange(one: unknown): one is Change {
    return typeof one === 'object' && one !== null && 'facts' in one && 'gone' in one;
}

// value: a read that is no act, and counts the cups again: `cups.list` may stand on it.
function counting(truth: () => string): Handler {
    return bind(
        {
            answers: wire.document('Count', { cups: wire.text() }),
            errors: [],
            example: 'cups count',
            inputs: {},
            mark: 'reads',
            name: 'cups.count',
            summary: 'Count the cups.',
        },
        async () => await Promise.resolve({ cups: truth() }),
    );
}

// value: a table over one read, `cups.list`, whose answer is what the proof says is true, held back while `held`, or
// for the one name it holds.
export class Desk {
    readonly acting: (act: string) => (settled?: boolean) => void;
    readonly aged: (read: string) => void;
    readonly calls: readonly Handler[];
    readonly clock = new Clock();
    readonly end: () => Promise<void>;
    failure: Error | undefined;
    readonly last: Last;
    readonly changed: Changed[] = [];
    held: boolean | string = false;
    readonly looked: boolean[] = [];
    most = 0;
    open = 0;
    reads = 0;
    readonly seen: (act: string) => Promise<void>;
    readonly settle: (act: string, made: string) => Promise<void>;
    truth = 'one';
    readonly #waits: (() => void)[] = [];

    constructor(given: Given = {}) {
        const { whose } = given;
        const list = bind(
            {
                answers: wire.document('Cups', {
                    at: wire.text(),
                    cups: wire.text(),
                    of: wire.text(),
                }),
                errors: [removed, slow],
                example: 'cups list',
                far: true,
                fresh: given.fresh ?? { after: ['cups.*'], most: 10 },
                inputs,
                mark: 'reads',
                name: 'cups.list',
                ...(given.secret === undefined ? {} : { secret: given.secret }),
                summary: 'List the cups.',
            },
            async (context, { name }) => {
                this.reads += 1;
                this.looked.push(looks(context));
                this.open += 1;
                this.most = Math.max(this.most, this.open);
                const { truth } = this;
                if (this.held === true || this.held === name) {
                    await this.#held(context);
                }
                this.open -= 1;
                if (this.failure !== undefined) {
                    throw this.failure;
                }
                return { at: new Date(this.reads).toISOString(), cups: truth, of: name };
            },
        );
        const { acting, aged, calls, end, last, seen, settle } = compose({
            after: this.clock.after,
            calls: [list, counting(() => this.truth)],
            changed: (changed) => {
                this.changed.push(changed);
            },
            ...(given.folder === undefined
                ? {}
                : { folders: new Map([['cups.list', given.folder]]) }),
            late: (about) => slow.of(about),
            now: this.clock.now,
            random: (count) => new Uint8Array(count).fill(given.seed ?? 1),
            ...(whose === undefined ? {} : { whose: () => whose }),
        });
        this.acting = acting;
        this.aged = aged;
        this.last = last;
        this.calls = calls;
        this.end = end;
        this.seen = seen;
        this.settle = settle;
    }

    // value: answers the reads held back, oldest first, and holds the next ones all the same.
    async release(): Promise<void> {
        for (const go of this.#waits.splice(0)) {
            go();
        }
        await settled();
    }

    async #held(context: Context): Promise<void> {
        await new Promise<void>((resolve) => {
            this.#waits.push(resolve);
            context.signal.addEventListener('abort', () => {
                setImmediate(resolve);
            });
        });
    }

    #call(name: string): Handler {
        const found = this.calls.find((one) => one.meta().name === name);
        if (found === undefined) {
            throw new Error(name);
        }
        return found;
    }

    async ask(context: Context = background(), raw = '{}'): Promise<string> {
        const answer = await this.#call('cups.list').invoke(context, raw);
        return typeof answer === 'object' && answer !== null && 'cups' in answer
            ? String(answer.cups)
            : '';
    }

    async count(): Promise<void> {
        await this.#call('cups.count').invoke(background(), '{}');
    }

    act(change: () => void): void {
        const ended = this.acting('cups.wash');
        change();
        ended();
    }

    watch(
        want: Readonly<Record<string, unknown>> = {},
        given: {
            readonly drained?: () => Promise<void>;
            readonly epoch?: string;
            readonly names?: readonly string[];
        } = {},
    ): Watched {
        const [context, leave] = withCancel(drainingOn(background(), given.drained));
        const told: Change[] = [];
        const input = {
            epoch: given.epoch ?? '',
            want: (given.names ?? [undefined]).map((name) =>
                JSON.stringify({
                    call: 'cups.list',
                    ...(name === undefined ? {} : { input: { name } }),
                    ...want,
                }),
            ),
        };
        const ended = this.#call('facts.watch').invoke(context, JSON.stringify(input), (one) => {
            if (isChange(one)) {
                told.push(one);
            }
        });
        return { ended, leave, told };
    }
}

export type Watched = {
    readonly ended: Promise<unknown>;
    readonly leave: () => void;
    readonly told: Change[];
};

function entries(said: unknown): [string, unknown][] {
    return typeof said === 'object' && said !== null ? Object.entries(said) : [];
}

// value: what a message says of the cups: each answer, `!` before the code of a failure, `~` after one said stale, and
// `-` for a fact that is gone.
export function cups(change: Change | undefined): readonly string[] {
    const facts = (change?.facts ?? []).map(({ answer, failure, stale }) => {
        const said = { code: '', cups: '', ...Object.fromEntries(entries(failure ?? answer)) };
        return `${said.code === '' ? said.cups : `!${said.code}`}${stale ? '~' : ''}`;
    });
    return [...facts, ...(change?.gone ?? []).map(() => '-')];
}

// value: how what was asked failed, in words; empty where it answered.
export async function failing(asked: Promise<unknown>): Promise<string> {
    try {
        await asked;
        return '';
    } catch (error) {
        return String(error);
    }
}
