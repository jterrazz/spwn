import { calledBy } from '../../../../kernel/call/caller.ts';
import { steppingOf } from '../../../../kernel/call/stepping.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Console, Technology } from './gateway/technology.ts';

// value: what marks a technology as lent; nothing else of the program can say it.
const lent = Symbol('lent');

// invariant: every use case of the hypervisor takes a technology of this type, so one that would ask a guest while its act
// keeps the engine's turn does not compile.
export type Lent<Scope extends keyof Technology = keyof Technology> = Pick<Technology, Scope> & {
    readonly [lent]: true;
};

// value: every question of a technology, each answered here: one added to it and forgotten here does not compile.
type Every = { readonly [Question in keyof Required<Technology>]: Technology[Question] };

// value: a question that waits for a guest, the network or a copy of a disk, asked on loan.
function away<Rest extends readonly unknown[], Answer>(
    ask: () => (context: Context, ...rest: Rest) => Promise<Answer>,
): (context: Context, ...rest: Rest) => Promise<Answer> {
    return async (context, ...rest) =>
        await steppingOf(context)(async (inside) => await ask()(inside, ...rest));
}

// invariant: what ran the guest may say a path or an address of this Mac, which no machine reads.
function unsaid(context: Context, read: Console): Console {
    const asker = calledBy(context);
    return asker === undefined ? read : { ...read, said: '' };
}

// value: a technology as every act of the engine asks it.
// invariant: the act lends the engine's turn for as long as a guest, its hypervisor or the network is waited for, so an
// act on another machine never waits for this one's, a reading no more than a step. What the act read before is read
// again before it is acted on. What this Mac alone answers, from its files and its list of guests, keeps the turn.
export function onLoan(technology: Technology): Lent {
    const every: Every & { readonly [lent]: true } = {
        [lent]: true,
        address: away(() => technology.address.bind(technology)),
        get bearer() {
            return technology.bearer?.bind(technology);
        },
        boot: away(() => technology.boot.bind(technology)),
        bridge: away(() => technology.bridge.bind(technology)),
        console: async (context, name) => unsaid(context, await technology.console(context, name)),
        create: away(() => technology.create.bind(technology)),
        delete: away(() => technology.delete.bind(technology)),
        exec: away(() => technology.exec.bind(technology)),
        fetch: away(() => technology.fetch.bind(technology)),
        guests: async (...asked) => await technology.guests(...asked),
        get identity() {
            return technology.identity?.bind(technology);
        },
        interface: async (...asked) => await technology.interface(...asked),
        keep: async (...asked) => {
            await technology.keep(...asked);
        },
        kept: async (...asked) => await technology.kept(...asked),
        nativeGuests: technology.nativeGuests,
        neighbours: async (...asked) => await technology.neighbours(...asked),
        pending: technology.pending,
        probe: away(() => technology.probe.bind(technology)),
        pulls: technology.pulls,
        get quiet() {
            const { quiet } = technology;
            return quiet && away(() => quiet.bind(technology));
        },
        rename: async (...asked) => {
            await technology.rename(...asked);
        },
        resize: async (...asked) => {
            await technology.resize(...asked);
        },
        sized: async (...asked) => await technology.sized(...asked),
        get space() {
            return technology.space?.bind(technology);
        },
        get stamp() {
            return technology.stamp?.bind(technology);
        },
        stop: away(() => technology.stop.bind(technology)),
        get takes() {
            return technology.takes?.bind(technology);
        },
        wireless: async (...asked) => await technology.wireless(...asked),
        works: technology.works,
    };
    return every;
}
