import { counts } from '@spwn/core/engine/system';
import { renameSync, writeFileSync } from 'node:fs';

// invariant: loaded before the engine's own entry by the proof alone (`rest.ts`), in the engine's process: at SIGUSR2
// it leaves what the real kernel counted, `<what> <many> <reason>` a line, in the file the proof named, whole at its name, and does nothing else. No
// program that ships reads that variable or answers that signal.
const file = process.env.SPWN_PROOF_COUNTS ?? '';

process.on('SIGUSR2', () => {
    const lines = Object.entries(counts.read()).flatMap(([what, reasons]) =>
        Object.entries(reasons).map(([reason, many]) => `${what} ${String(many)} ${reason}\n`),
    );
    writeFileSync(`${file}.part`, lines.join(''));
    renameSync(`${file}.part`, file);
});
