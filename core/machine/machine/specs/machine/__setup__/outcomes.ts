import type { Handler } from '../../../../../kernel/call/call.ts';
import { Program } from '../../../../../kernel/command/command.ts';
import { background } from '../../../../../kernel/confirmation/context.ts';
import type { Exit } from '../../../../../kernel/failure/failure.ts';

// value: one declared outcome of a call, as the command derived from its declaration tells it: the call and the
// outcome proved, the calls it is asked of, its words, and the exit and the two streams it must tell exactly.
export type Outcome = {
    readonly answered: string;
    readonly args: readonly string[];
    readonly call: string;
    readonly calls: readonly Handler[];
    readonly exit: Exit;
    readonly outcome: string;
    readonly refused: string;
};

const exits: ReadonlyMap<string, Exit> = new Map<string, Exit>([
    ['0', 0],
    ['1', 1],
    ['2', 2],
]);

function exitOf(written: string): Exit {
    const exit = exits.get(written);
    if (exit === undefined) {
        throw new TypeError(`no exit of a command: ${written}`);
    }
    return exit;
}

// value: the outcomes written one a line, `call | outcome | calls | words | exit | answered | refused`: the calls by
// their name among those handed, the words apart by spaces, and what is answered given its last end of line.
export function outcomesOf(
    calls: Readonly<Record<string, readonly Handler[]>>,
    lines: readonly string[],
): readonly Outcome[] {
    return lines.map((line) => {
        const [
            call = '',
            outcome = '',
            named = '',
            args = '',
            exit = '',
            answered = '',
            refused = '',
        ] = line.split(' | ');
        const asked = calls[named];
        if (asked === undefined) {
            throw new TypeError(`no calls named ${named}`);
        }
        return {
            answered: answered === '' ? '' : `${answered}\n`,
            args: args.split(' '),
            call,
            calls: asked,
            exit: exitOf(exit),
            outcome,
            refused,
        };
    });
}

// value: what one outcome told, beside what it must tell, in the order the outcomes are asked: each changes the host
// the next is asked of.
export async function told(
    outcomes: readonly Outcome[],
): Promise<readonly [got: readonly unknown[], want: readonly unknown[]]> {
    const got: unknown[] = [];
    for (const one of outcomes) {
        const program = new Program({ calls: one.calls, name: 'spwn' });
        const [exit, answered, refused] = await program.told(background(), one.args);
        got.push([one.call, one.outcome, exit, answered, refused]);
    }
    return [
        got,
        outcomes.map((one) => [one.call, one.outcome, one.exit, one.answered, one.refused]),
    ];
}

// value: what the outcomes leave unproved of the calls: a call with no success, a call that destroys with no proof it
// asks first, and a mode a call declares that no outcome proves; empty when every one is proved.
export function unproved(
    outcomes: readonly Outcome[],
    calls: readonly Handler[],
): readonly string[] {
    const proven = new Set(outcomes.map((one) => `${one.call} ${one.outcome}`));
    return calls.flatMap((handler) => {
        const meta = handler.meta();
        return [
            ...(proven.has(`${meta.name} done`)
                ? []
                : [`${meta.name} has no specification of its success`]),
            ...(!meta.confirms || proven.has(`${meta.name} confirmation.needed`)
                ? []
                : [`${meta.name} destroys, and no specification proves it asks first`]),
            ...meta.errors
                .filter((mode) => !proven.has(`${meta.name} ${mode.code}`))
                .map((mode) => `${meta.name} declares ${mode.code} and no specification proves it`),
        ];
    });
}
