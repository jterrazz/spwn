import type { Fleet } from '../application/fleet/gateway.ts';
import type { Read } from '../application/fleet/read.ts';
import type { Engine, EngineLine } from '../application/gateway/engine.ts';
import type { Refusal, Shell } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';

/** What says the engine's line: followed, it says the line again each time it changes. */
export type Lined = Pick<Engine, 'follow'>;

/**
 * The refusal of an engine's start as the window of the app named `app` says it, from the lines the engine wrote on its
 * stream of errors: what happened, then its repair, each as the engine said it; none from lines that say nothing.
 */
export function refusalSaid(lines: string, app: string): string | undefined {
    const said = lines
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
    const repair = said
        .find((line) => line.startsWith('repair:'))
        ?.slice('repair:'.length)
        .trim();
    const why = said.findLast((line) => !line.startsWith('repair:'));
    if (why === undefined) {
        return undefined;
    }
    const opened = `${app}'s engine refused to open: ${why}.`;
    return repair === undefined || repair === '' ? opened : `${opened} To repair it: ${repair}.`;
}

// value: why an engine nobody answers refused to open, as a line says it: none, or its sentence, `fresh` when a fresh
// value: memory repairs it.
type Known = { readonly fresh?: true; readonly unplaced?: string };

function sameKnown(one: Known, other: Known): boolean {
    return one.fresh === other.fresh && one.unplaced === other.unplaced;
}

// invariant: the refusal the shell reads, as a line says it: its sentence, and `fresh` where the process read, by the
// invariant: refusal's code and never its words, that a fresh memory repairs it, and the shell can set the memory aside.
function knownBy(
    shell: Pick<Shell, 'app' | 'fresh'>,
    refused: () => Promise<Refusal | undefined>,
): () => Promise<Known> {
    return async (): Promise<Known> => {
        const said = await refused();
        const why = said === undefined ? undefined : refusalSaid(said.said, shell.app);
        if (why === undefined) {
            return {};
        }
        return shell.fresh !== undefined && said?.fresh === true
            ? { fresh: true, unplaced: why }
            : { unplaced: why };
    };
}

// value: how long the window waits before it reads the refusal again while the line still says nobody answers.
export const READ_AGAIN = 2000;

// value: a wait: `then` once `ms` have passed, unless the stop it answers is called first.
type Later = (ms: number, then: () => void) => () => void;

const nothing = (): void => undefined;

// invariant: each line that says nobody answers, and that carries no reason the app gave already, is said again with
// invariant: the refusal of the engine's start once the shell read it, in the engine's own words, so a refused start
// invariant: never only says to reopen (plan amendment 140 (a), QA-REAL part 3's R3); a refusal of a memory of
// invariant: another shape is said `fresh`, where the shell can set the memory aside (plan amendment 178).
// invariant: The refusal read last is said at once with each line that says nobody answers after it, then read again,
// invariant: so the reason never flickers out while the engine is down; a line of an engine that answers forgets it.
// invariant: A shell that reads none, and a refusal read after another line came, change nothing. Given a wait, the
// invariant: refusal is read again with backoff while that line is the last, since a line is said once and the
// invariant: process learns the refusal only once the engine it started has ended, which may come after the first
// invariant: read (PREVIEW-FIX, the preview of 2026-12-06's finding 1); another line, or the end of the follow, stops it.
export function refusedIn<Followed extends Lined>(
    engine: Followed,
    shell: Pick<Shell, 'app' | 'fresh' | 'refused'>,
    work: Work,
    later?: Later,
): Followed {
    const { refused } = shell;
    if (refused === undefined) {
        return engine;
    }
    const known = knownBy(shell, refused);
    return {
        ...engine,
        follow: (heard) => {
            let latest = 0;
            let kept: Known = {};
            let waiting = nothing;
            const read = (line: EngineLine, asked: number, attempt = 0): void => {
                work.begin(async () => {
                    const found = await known();
                    if (asked !== latest) {
                        return;
                    }
                    if (!sameKnown(found, kept)) {
                        kept = found;
                        heard({ ...line, ...found });
                    }
                    if (later !== undefined) {
                        const delay = Math.min(60_000, READ_AGAIN * 2 ** Math.max(0, attempt - 2));
                        waiting = later(delay, () => {
                            if (asked === latest) {
                                read(line, asked, attempt + 1);
                            }
                        });
                    }
                });
            };
            const unfollow = engine.follow((line) => {
                latest += 1;
                waiting();
                waiting = nothing;
                if (line.state !== 'absent' || line.unplaced !== undefined) {
                    kept = {};
                    heard(line);
                    return;
                }
                heard({ ...line, ...kept });
                read(line, latest);
            });
            return () => {
                latest += 1;
                waiting();
                unfollow();
            };
        },
    };
}

/** The engine followed with why the app started none, `unplaced`, beside each line that says nobody answers. */
export function unplacedIn<Followed extends Lined>(
    engine: Followed,
    unplaced: string | undefined,
): Followed {
    if (unplaced === undefined) {
        return engine;
    }
    return {
        ...engine,
        follow: (heard) =>
            engine.follow((line) => {
                heard(line.state === 'absent' ? { ...line, unplaced } : line);
            }),
    };
}

/** What the composition reaches the refusal by: the shell that reads it, the work, why no engine was started, a wait. */
export type Refusing = {
    readonly later?: Later;
    readonly shell: Pick<Shell, 'app' | 'fresh' | 'refused'>;
    readonly unplaced?: string;
    readonly work: Work;
};

// invariant: the line a fleet follows is the engine's, said with why the process started none and with the refusal of
// invariant: its start, at the instant of the read it was told with; a read that holds no line passes as it is, and
// invariant: every other read of the fleet is untouched.
export function refusedOn(fleet: Fleet, refusing: Refusing): Fleet {
    const { later, shell, unplaced, work } = refusing;
    return {
        ...fleet,
        engine: (heard) => {
            let last: Extract<Read<EngineLine>, { readonly kind: 'read' }> | undefined;
            const lined: Lined = {
                follow: (said) =>
                    fleet.engine((read) => {
                        if (read.kind === 'read') {
                            last = read;
                            said(read.value);
                        } else {
                            heard(read);
                        }
                    }),
            };
            return refusedIn(unplacedIn(lined, unplaced), shell, work, later).follow((line) => {
                if (last !== undefined) {
                    heard({ ...last, value: line });
                }
            });
        },
    };
}
