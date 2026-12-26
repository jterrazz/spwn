import { useEffect, useMemo, useReducer, useRef } from 'react';

import { failedOf } from '../../../../application/fleet/gateway.ts';
import type { Answer, Fleet, Ran } from '../../../../application/fleet/gateway.ts';
import type { Call, Operation } from '../../../../application/fleet/model.ts';
import { serviceName } from '../../../../application/fleet/said.ts';
import { text } from '../../../../application/fleet/viewed.ts';
import type { Layering } from './held.ts';

// value: where a sign-in stands: its provider is asked for a page, the page waits for the owner, the account is read,
// value: it is being cancelled, or how it ended.
type State = 'asking' | 'cancelling' | 'checking' | 'done' | 'expired' | 'failed' | 'waiting';

export type Standing = {
    readonly page?: NonNullable<Operation['shown']>;
    readonly said?: string;
    readonly state: State;
};

// value: a sign-in the sheet is opened on: the machine by its id, and the service as the owner reads it.
export type SignInAt = {
    readonly key: string;
    readonly machine: string;
    readonly service: string;
};

export type SignIns = {
    readonly again: (key: string) => Promise<void>;
    readonly cancel: (key: string) => Promise<void>;
    readonly standing: (key: string) => Standing | undefined;
};

type Held = {
    readonly answer: Answer;
    readonly call: Call;
    cancelled?: Promise<void>;
    id?: string;
    over: boolean;
    ran: Promise<Ran>;
    standing: Standing;
};

type Around = Pick<Layering, 'close' | 'remember' | 'shown'> & {
    readonly report: (said: string, failed: boolean) => void;
    readonly showing: (key: string) => boolean;
    readonly tell: () => void;
    readonly withdraw: (said: string) => void;
};

const ENDED: Ran = { cancelled: true, kind: 'refused', said: 'Sign-in cancelled', told: true };

const keyOf = (call: Call): string => JSON.stringify([text(call, 'on'), text(call, 'account')]);

const atOf = (call: Call): SignInAt => ({
    key: keyOf(call),
    machine: text(call, 'on'),
    service: serviceName(text(call, 'account'), call.windowService),
});

const saidOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

// value: what an act became, one that threw read as refused in its own words, and as not known to be over.
async function ranOf(asked: Promise<Ran>): Promise<Ran> {
    try {
        return await asked;
    } catch (error) {
        return { kind: 'refused', lasting: true, said: saidOf(error) };
    }
}

// value: an end the sheet or a notice said, for whoever asked for the sign-in.
const toldOf = (ran: Ran): Ran => (ran.kind === 'refused' ? { ...ran, told: true } : ran);

function endedOf(ran: Ran): Standing {
    const { said } = ran;
    if (ran.kind === 'done') {
        return { said, state: 'done' };
    }
    return { said, state: ran.expired === true ? 'expired' : 'failed' };
}

// invariant: a code lives in this memory alone, from the step that shows it to the end of that step, its expiry or its
// invariant: cancel, and is never put in a notice. A sheet that is closed leaves its sign-in going: asking for it again
// invariant: joins it, and what it became is then said as a notice.
class Signing {
    readonly #around: Around;
    readonly #held = new Map<string, Held>();
    readonly #noticed = new Map<string, Ran>();
    readonly #source: Fleet;

    constructor(source: Fleet, around: Around) {
        this.#around = around;
        this.#source = source;
    }

    readonly signIns: SignIns = {
        again: async (key) => {
            const one = this.#held.get(key);
            if (one?.over === true) {
                await this.run(one.call, one.answer);
            }
        },
        cancel: async (key) => {
            const one = this.#held.get(key);
            if (one === undefined || one.over || one.standing.state === 'cancelling') {
                return;
            }
            const { id, standing } = one;
            this.#stand(one, { state: 'cancelling' });
            if (id !== undefined) {
                await this.#cancelled(one, id, standing);
            }
        },
        standing: (key) => this.#held.get(key)?.standing,
    };

    waited(operation: string): (() => void) | undefined {
        const one = [...this.#held.values()].find(({ id, over }) => id === operation && !over);
        return one === undefined
            ? undefined
            : () => {
                  this.#around.remember();
                  this.#around.shown({ at: atOf(one.call), kind: 'signin' });
              };
    }

    async run(call: Call, answer: Answer): Promise<Ran> {
        const at = atOf(call);
        this.#unnoticed(at.key);
        const now = this.#held.get(at.key);
        this.#around.remember();
        if (now?.over === false) {
            this.#around.shown({ at, kind: 'signin' });
            return await now.ran;
        }
        const one: Held = {
            answer,
            call,
            over: false,
            ran: Promise.resolve(ENDED),
            standing: { state: 'asking' },
        };
        this.#held.set(at.key, one);
        this.#around.shown({ at, kind: 'signin' });
        this.#around.tell();
        one.ran = this.#ended(at.key, one);
        return await one.ran;
    }

    // invariant: a sign-in asked for takes away the notice of the one before it, but a refusal of another machine or of
    // invariant: another service, which is still to be read.
    #unnoticed(key: string): void {
        for (const [on, ran] of this.#noticed) {
            if (on === key || !failedOf(ran)) {
                this.#noticed.delete(on);
                this.#around.withdraw(ran.said);
            }
        }
    }

    #stand(one: Held, standing: Standing): void {
        one.standing = standing;
        this.#around.tell();
    }

    // invariant: a cancel that is refused is said in the sheet, and no notice says it.
    async #cancelled(one: Held, id: string, before: Standing): Promise<void> {
        const call: Call = { inputs: { id }, name: 'operations.cancel' };
        const ran = await ranOf(
            this.#source.run(call, { kind: 'yes' }, undefined, () => undefined),
        );
        if (ran.kind === 'refused' && !one.over) {
            const state = before.page === undefined ? 'asking' : 'checking';
            this.#stand(one, { said: ran.said, state });
        }
    }

    #heard(one: Held, { id, shown }: Operation): void {
        const first = one.id === undefined;
        one.id = id;
        if (one.over) {
            return;
        }
        if (one.standing.state === 'cancelling') {
            if (first) {
                one.cancelled = this.#cancelled(one, id, { state: 'asking' });
            }
        } else if (shown !== undefined) {
            this.#stand(one, { page: shown, state: 'waiting' });
        } else if (one.standing.state === 'waiting') {
            this.#stand(one, { state: 'checking' });
        }
    }

    async #ended(key: string, one: Held): Promise<Ran> {
        const { close, report, showing } = this.#around;
        const ran = await ranOf(
            this.#source.run(one.call, one.answer, undefined, (operation) => {
                this.#heard(one, operation);
            }),
        );
        one.over = true;
        await one.cancelled;
        const left =
            ran.kind === 'refused' &&
            (ran.cancelled === true ||
                (one.standing.state === 'cancelling' && ran.lasting !== true));
        if (showing(key) && !left) {
            this.#stand(one, endedOf(ran));
            return toldOf(ran);
        }
        this.#held.delete(key);
        if (showing(key)) {
            close();
        }
        const end = left ? ENDED : toldOf(ran);
        this.#noticed.set(key, end);
        report(end.said, failedOf(end));
        return end;
    }
}

// invariant: a sign-in asked from anywhere in the window opens its sheet.
export function useSignIns(
    source: Fleet,
    { close, layer, remember, shown }: Pick<Layering, 'close' | 'layer' | 'remember' | 'shown'>,
    { report, withdraw }: Pick<Around, 'report' | 'withdraw'>,
): readonly [Fleet, SignIns] {
    const [, tell] = useReducer((count: number) => count + 1, 0);
    const open = useRef<string | undefined>(undefined);
    useEffect(() => {
        open.current = layer?.kind === 'signin' ? layer.at.key : undefined;
    }, [layer]);
    const signing = useMemo(
        () =>
            new Signing(source, {
                close,
                remember,
                report,
                showing: (key) => open.current === key,
                shown: (next, owner) => {
                    const drawn = shown(next, owner);
                    if (drawn && next?.kind === 'signin') {
                        open.current = next.at.key;
                    }
                    return drawn;
                },
                tell,
                withdraw,
            }),
        [close, remember, report, shown, source, withdraw],
    );
    const fleet = useMemo<Fleet>(
        () => ({
            ...source,
            run: async (call, answer, given, progress) =>
                call.name === 'accounts.sign-in' && progress === undefined
                    ? await signing.run(call, answer)
                    : await source.run(call, answer, given, progress),
            waited: (operation) => signing.waited(operation),
        }),
        [signing, source],
    );
    return [fleet, signing.signIns];
}
