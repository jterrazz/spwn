import type { Manifest } from '../../../../plugin/manifest.ts';
import { unfit } from '../../contract/modes.ts';
import { textOf } from './filed.ts';
import { quoted } from './written.ts';

// invariant: only the reader supplies run for a file. The command comes from the same
// bytes as the source digest, including whitespace and the final line ending.
export function withInstallers(
    name: string,
    manifest: Manifest,
    files: ReadonlyMap<string, Uint8Array>,
): Manifest {
    const { app } = manifest;
    const install = app?.install;
    if (app === undefined || install?.script === undefined) {
        return manifest;
    }
    if (install.script.every(({ from }) => from === undefined)) {
        return manifest;
    }
    const script = install.script.map((entry) => {
        const { from } = entry;
        if (from === undefined) {
            return entry;
        }
        const bytes = files.get(from);
        if (bytes === undefined) {
            throw unfit.of(`${name}: cannot read installer ${quoted(from)} from the plugin`);
        }
        const run = textOf(bytes);
        if (run === undefined || run.trim() === '') {
            throw unfit.of(
                `${name}: installer ${quoted(from)} must be nonblank UTF-8 text up to 64 KiB without NUL`,
            );
        }
        return { ...entry, run };
    });
    return { ...manifest, app: { ...app, install: { ...install, script } } };
}
