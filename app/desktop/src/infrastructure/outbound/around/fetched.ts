import type {
    Acted,
    Call,
    Engine,
    Image,
    Staged,
    Stages,
} from '../../../application/gateway/engine.ts';
import { CREATE, DELETE, FETCH, IMAGE } from './images.ts';

// value: the images held by what was listed last, read again each time any asking answers.
export type Last = { held: readonly Image[] | undefined };

// value: what waits `ms` milliseconds, then does `then`.
export type Later = (ms: number, then: () => void) => void;

// value: how often the open page Images reads the images again while a fetch runs: the window's staged read of the
// engine's own word, never a measure of its own.
const EVERY = 2000;

// value: the wait of the window itself.
export function waited(ms: number, then: () => void): void {
    globalThis.setTimeout(then, ms);
}

// value: who follows the stage of New machine, and the stage now.
type Staging = {
    readonly heard: Set<(stage: Staged | undefined) => void>;
    now: Staged | undefined;
};

function staged(staging: Staging, stage: Staged | undefined): void {
    staging.now = stage;
    for (const heard of staging.heard) {
        heard(stage);
    }
}

// value: what the frame holds beside the engine: the images last listed, the stage of New machine, and a fetch made so
// that the open page Images follows it.
type Framing = {
    readonly fetch: (call: Call) => Promise<Acted>;
    readonly last: Last;
    readonly staging: Staging;
};

// invariant: a machine made of an image this Mac does not hold at all, as last listed, has it fetched first, in the
// invariant: engine's words when it refuses; one held, one held at an older digest, which only the owner's own Update
// invariant: replaces (the REFUSE read's finding 5), and one never listed, are not fetched. Its stage is said as it
// invariant: passes: the fetch, then the making, which the caller ends (plan amendment 146).
async function fetchedFirst(
    call: Call,
    { fetch, last, staging }: Framing,
): Promise<Acted | undefined> {
    const image = call.call === CREATE ? call.arguments[IMAGE] : undefined;
    const held = last.held?.find((one) => one.name === image);
    if (image === undefined || held?.state !== 'absent') {
        return undefined;
    }
    const machine = call.arguments.name ?? '';
    staged(staging, { image, machine, step: 'fetch' });
    const outcome = await fetch({ arguments: { image }, call: FETCH, confirmed: { kind: 'none' } });
    if (outcome.state !== 'done') {
        return outcome;
    }
    staged(staging, { image, machine, step: 'make' });
    return undefined;
}

function told(open: ReadonlySet<() => void>): void {
    for (const again of open) {
        again();
    }
}

// invariant: while a fetch runs, each open page Images reads the images again every `EVERY`, so it draws what the
// invariant: engine says of the image fetched; once the last one ended, each reads them once more and no read waits.
function following(
    engine: Engine,
    open: ReadonlySet<() => void>,
    later: Later,
): (call: Call) => Promise<Acted> {
    let running = 0;
    const turn = (): void => {
        if (running > 0) {
            told(open);
            later(EVERY, turn);
        }
    };
    return async (call) => {
        running += 1;
        if (running === 1) {
            later(EVERY, turn);
        }
        try {
            return await engine.act(call);
        } finally {
            running -= 1;
            told(open);
        }
    };
}

/**
 * The acts of the engine framed by Images, and the stages of New machine: a Fetch is followed by the open pages
 * Images, read again while it runs and once at its end, a Delete has them read again once it ended, and New machine of
 * an image this Mac does not hold fetches it first, its stages said as they pass and none once it ended (plan
 * amendments 140 (a), 146). Every other call is the engine's.
 */
export function fetching(
    engine: Engine,
    { last, later, open }: { readonly last: Last; readonly later: Later; readonly open: ReadonlySet<() => void> },
): Pick<Engine, 'act'> & Required<Stages> {
    const staging: Staging = { heard: new Set(), now: undefined };
    const fetch = following(engine, open, later);
    return {
        act: async (call) => {
            const refused = await fetchedFirst(call, { fetch, last, staging });
            if (refused !== undefined) {
                staged(staging, undefined);
                return refused;
            }
            const outcome = await (call.call === FETCH ? fetch(call) : engine.act(call));
            if (call.call === DELETE) {
                told(open);
            }
            if (staging.now !== undefined && call.call === CREATE) {
                staged(staging, undefined);
            }
            return outcome;
        },
        stages: (heard) => {
            staging.heard.add(heard);
            heard(staging.now);
            return () => {
                staging.heard.delete(heard);
            };
        },
    };
}
