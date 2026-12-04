import type { Extension } from '@spwn/core/extension';
import { fileURLToPath } from 'node:url';

// value: the list of the calls the desktop's process lets through to the engine as acts, which `next.rs` includes.
export const actsFile = fileURLToPath(
    new URL('../../../desktop/native/src/acts.generated.rs', import.meta.url),
);

// invariant: the acts the process of the desktop lets through to the engine are the ones the pages of the program
// declare, read from the list of the program, each once and in the order of their names, as the oracle wrote them
// (`__legacy__/go/specs/architecture/skeleton/skeleton_test.go:552`): a call no page offers never leaves the window,
// and no file of the desktop names an extension's call by hand.
export function emitActs(parts: readonly Extension[]): string {
    const offered = [
        ...new Set(parts.flatMap((part) => (part.pages ?? []).flatMap((page) => page.acts ?? []))),
    ].toSorted();
    return [
        '// value: the calls a button of a page of the program makes, the acts the desktop asks of the engine; written by',
        '// `make generate` from the pages the program lists.',
        `pub const ACTS: [&str; ${String(offered.length)}] = [`,
        ...offered.map((act) => `    ${JSON.stringify(act)},`),
        '];',
        '',
    ].join('\n');
}
