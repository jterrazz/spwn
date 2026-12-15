import { document } from '../../../../../plugin/manifest.ts';
import { restartOf } from '../../../../../plugin/plugin.ts';
import { defaultSteps } from '../../../internal/application/defaulting.ts';
import { isSaid } from '../../../internal/domain/agented.ts';

// value: the fake Macs: the process that reads each domain of theirs, so a default written there is read only once
// that process starts again; a domain no process here reads is read at its program's next start.
const readers: ReadonlyMap<string, string> = new Map([
    ['com.apple.controlcenter', 'ControlCenter'],
    ['com.apple.dock', 'Dock'],
    ['com.apple.finder', 'Finder'],
    ['com.apple.systemuiserver', 'SystemUIServer'],
]);

// invariant: a plugin's defaults, planned on a fresh fake Mac that holds none of their keys: a document that gives
// defaults is green only when each is written with its kind and its value, and the process that reads its domain is
// restarted after the writes; so a default whose restart is taken out or names another process is red. A document
// with no default is run by the run it is handed.
export function defaultedRun(next: (text: string) => string): (text: string) => string {
    return (text) => {
        const [read, , refused] = document.parse('manifest', text);
        if (read === undefined || refused.length > 0) {
            return refused.error();
        }
        const listed = read.defaults ?? [];
        if (listed.length === 0) {
            return next(text);
        }
        const steps = defaultSteps(
            { plugin: '@case/defaults', sum: `sha256:${'0'.repeat(64)}` },
            read,
            { absent: false, at: new Map(), claimed: new Map() },
            [],
        )
            .map((one) => one.step)
            .filter((step) => !isSaid(step));
        const restarted = new Set<string>(steps.flatMap((step) => restartOf(step) ?? []));
        for (const given of listed) {
            const named = `${given.domain} ${given.key}`;
            const written = steps.some((step) => {
                const words = step.run();
                return words.includes(given.value) && words.includes(given.type);
            });
            if (!written) {
                return `${named}: no step writes it as ${given.type} ${given.value}`;
            }
            const reader = readers.get(given.domain);
            if (reader !== undefined && !restarted.has(reader)) {
                return `${named}: ${reader} reads it, and no step restarts ${reader}`;
            }
        }
        return '';
    };
}
