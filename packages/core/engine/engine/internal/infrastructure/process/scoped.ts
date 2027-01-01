import type { Handler, Meta } from '../../../../../kernel/call/call.ts';
import { isPlanning } from '../../../../../kernel/call/call.ts';
import { calledBy, callingAs } from '../../../../../kernel/call/caller.ts';
import type { Caller } from '../../../../../kernel/call/caller.ts';
import { isPlan } from '../../../../../kernel/call/foreseen.ts';
import type { Scoped } from '../../../../../kernel/call/opened.ts';
import { operating, operatingOn } from '../../../../../kernel/command/operation.ts';
import { withCancel } from '../../../../../kernel/confirmation/context.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { isOperation, seenOperation } from '../../../contract/operations.ts';
import type { Gated } from '../../../contract/scoped.ts';
import { Gate } from '../../application/gate.ts';
import type { Scopes, Secrets } from '../../application/gate.ts';
import { toldTo } from '../../application/untold.ts';

type Each = Parameters<Handler['invoke']>[2];

// invariant: a call asked inside another one is judged as its caller's own, so no call lifts the scope of the machine
// that asked. It is judged again here where a call waited for its turn: a scope withdrawn meanwhile refuses it before
// it begins.
function judging(handler: Handler, gate: Gate): Handler {
    return {
        invoke: async (context, raw, each) => {
            const caller = calledBy(context);
            if (caller !== undefined) {
                await gate.judge(context, { caller, meta: handler.meta(), raw });
            }
            return await handler.invoke(context, raw, each);
        },
        meta: () => handler.meta(),
    };
}

// invariant: a plan is written by steps that name paths and programs of the Mac, so a machine reads that there is one,
// the mark that runs it, and what the call does.
function planned(plan: unknown, meta: Meta): unknown {
    const { digest, seen } = isPlan(plan) ? plan : {};
    return {
        ...(digest === undefined ? {} : { digest }),
        ...(seen === undefined ? {} : { seen }),
        steps: [meta.summary],
        writes: [],
    };
}

// value: the same asker, told of the operations it waits for only what a machine reads.
function hearing(context: Context): Context {
    const line = operating(context);
    return line === undefined
        ? context
        : operatingOn(context, (one) => {
              if (isOperation(one)) {
                  line(seenOperation(one));
              }
          });
}

type Asked = {
    readonly caller: Caller;
    readonly each: Each;
    readonly gate: Gate;
    readonly handler: Handler;
    readonly held: Map<string, string>;
    readonly raw: string;
};

// invariant: what lasts is judged again before each document it hands, and at once when a scope is withdrawn, a
// secret is given or a machine is gone, so a watch that says nothing, a session and a copy end too. Its documents
// keep their order, and none leaves after the refusal.
async function streamed(context: Context, asked: Asked): Promise<unknown> {
    const { caller, each, gate, handler, held, raw } = asked;
    const [own, stop] = withCancel(context);
    const cut = Promise.withResolvers<{ readonly refused: unknown }>();
    let open = true;
    let last = Promise.resolve();
    const judged = async (before: Promise<void>, then: (scope: Scoped) => void): Promise<void> => {
        await before;
        try {
            const scope =
                open && (await gate.judge(context, { caller, held, meta: handler.meta(), raw }));
            if (scope !== false) {
                then(scope);
            }
        } catch (error) {
            open = false;
            cut.resolve({ refused: error });
            stop();
        }
    };
    const unwatch = gate.changed(() => {
        last = judged(last, () => undefined);
    });
    const ran = async (): Promise<{ readonly answer: unknown }> => {
        const answer = await handler.invoke(own, raw, (document) => {
            last = judged(last, (scope) => each?.(scope.tells(document)));
        });
        await last;
        return { answer };
    };
    try {
        const ended = await Promise.race([ran(), cut.promise]);
        if ('refused' in ended || !open) {
            const { refused } = await cut.promise;
            throw refused;
        }
        return ended.answer;
    } finally {
        open = false;
        unwatch();
        stop();
    }
}

function halting(context: Context, meta: Meta): boolean {
    return meta.halts === true && !isPlanning(context);
}

// invariant: a machine reads of an answer, of the lines told while it waits and of a failure only what the declaration
// writes for it. The gate judges before anything waits or is registered. What follows is asked as the machine the gate
// read, by its name at that moment, and a call it refuses is told before the machine is answered.
function gated(gate: Gate): Gated {
    return (handler, tell, refused) => ({
        invoke: async (context, raw, each) => {
            const caller = calledBy(context);
            if (caller === undefined) {
                return await handler.invoke(context, raw, each);
            }
            const meta = handler.meta();
            const held = new Map<string, string>();
            const telling = (one: Meta, says: string): void => {
                tell(one, says, caller);
            };
            let asker: Caller | undefined;
            let scope: Scoped;
            try {
                scope = await gate.judge(context, {
                    caller,
                    held,
                    met: (one) => {
                        asker = one;
                    },
                    meta,
                    raw,
                });
            } catch (error) {
                if (refused !== undefined) {
                    asker ??= await gate.named(context, caller);
                    await refused(callingAs(context, asker), meta, raw, error);
                }
                throw toldTo(error, { meta, raw, tell: telling });
            }
            const heard = hearing(callingAs(context, asker ?? caller));
            try {
                const asked = { caller, each, gate, handler, held, raw };
                const follows = meta.watch || meta.follows;
                const answer =
                    follows || halting(context, meta)
                        ? await streamed(heard, asked)
                        : await handler.invoke(heard, raw);
                if (follows) {
                    return {};
                }
                return isPlanning(context) ? planned(answer, meta) : scope.tells(answer);
            } catch (error) {
                throw toldTo(error, { meta, raw, tell: telling });
            }
        },
        meta: () => handler.meta(),
    });
}

// value: the calls of the program as they run, each judged for the machine that asks, and what a face puts around each
// call it answers, outermost.
export function gating(
    calls: readonly Handler[],
    scopes: Scopes | undefined,
    secrets: Secrets,
): { readonly calls: readonly Handler[]; readonly gated: Gated } {
    const gate = new Gate(scopes, secrets);
    return { calls: calls.map((handler) => judging(handler, gate)), gated: gated(gate) };
}
