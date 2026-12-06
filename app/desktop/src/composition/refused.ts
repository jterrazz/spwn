import type { Engine } from '../application/gateway/engine.ts';
import type { Refusal, Shell } from '../application/gateway/shell.ts';
import type { Work } from '../application/gateway/work.ts';

/**
 * The refusal of an engine's start as the window says it, from the lines the engine wrote on its stream of errors:
 * what happened, then its repair, each as the engine said it; none from lines that say nothing.
 */
export function refusalSaid(lines: string): string | undefined {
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
    const opened = `Spwn Next's engine refused to open: ${why}.`;
    return repair === undefined || repair === '' ? opened : `${opened} To repair it: ${repair}.`;
}

// value: why an engine nobody answers refused to open, as a line says it: none, or its sentence, `fresh` when a fresh
// memory repairs it.
type Known = { readonly fresh?: true; readonly unplaced?: string };

function sameKnown(one: Known, other: Known): boolean {
    return one.fresh === other.fresh && one.unplaced === other.unplaced;
}

// invariant: the refusal the shell reads, as a line says it: its sentence, and `fresh` where the process read, by the
// invariant: refusal's code and never its words, that a fresh memory repairs it, and the shell can set the memory aside.
function knownBy(
    shell: Pick<Shell, 'fresh'>,
    refused: () => Promise<Refusal | undefined>,
): () => Promise<Known> {
    return async (): Promise<Known> => {
        const said = await refused();
        const why = said === undefined ? undefined : refusalSaid(said.said);
        if (why === undefined) {
            return {};
        }
        return shell.fresh !== undefined && said?.fresh === true
            ? { fresh: true, unplaced: why }
            : { unplaced: why };
    };
}

// invariant: each line that says nobody answers, and that carries no reason the app gave already, is said again with
// invariant: the refusal of the engine's start once the shell read it, in the engine's own words, so a refused start
// invariant: never only says to reopen (plan amendment 140 (a), QA-REAL part 3's R3); a refusal of a memory of
// invariant: another shape is said `fresh`, where the shell can set the memory aside (plan amendment 178).
// invariant: The refusal read last is said at once with each line that says nobody answers after it, then read again,
// invariant: so the reason never flickers out while the engine is down; a line of an engine that answers forgets it.
// invariant: A shell that reads none, and a refusal read after another line came, change nothing.
export function refusedIn<Followed extends Engine>(
    engine: Followed,
    shell: Pick<Shell, 'fresh' | 'refused'>,
    work: Work,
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
            return engine.follow((line) => {
                latest += 1;
                if (line.state !== 'absent' || line.unplaced !== undefined) {
                    kept = {};
                    heard(line);
                    return;
                }
                heard({ ...line, ...kept });
                const asked = latest;
                work.begin(async () => {
                    const found = await known();
                    if (asked === latest && !sameKnown(found, kept)) {
                        kept = found;
                        heard({ ...line, ...found });
                    }
                });
            });
        },
    };
}
