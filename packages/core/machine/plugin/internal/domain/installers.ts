import type { Manifest } from '../../../../plugin/manifest.ts';
import { unfit } from '../../contract/modes.ts';
import { textOf } from './filed.ts';
import { quoted } from './written.ts';

// value: the files the scripts of a plugin name, each once: what installs and what takes it back.
export function scriptFiles(manifest: Manifest): readonly string[] {
    const named = (manifest.app?.install?.script ?? []).flatMap((entry) => [
        entry.from,
        entry['removed-by'],
    ]);
    return [...new Set(named.filter((one) => one !== undefined))];
}

// invariant: a script that takes back an install runs with its rights long after a person read it. Only a plugin that ships
// inside Spwn gives one, whose files are signed with the app; the source name `spwn` belongs to no other source.
export function unshipped(name: string, manifest: Manifest): readonly string[] {
    const takes = (manifest.app?.install?.script ?? []).some(
        (one) => one['removed-by'] !== undefined,
    );
    return takes && !name.startsWith('@spwn/')
        ? [
              '`removed-by` is kept for the plugins that ship inside Spwn, whose files are signed with the app: remove the line, and say in the summary what the script leaves',
          ]
        : [];
}

function read(name: string, from: string, files: ReadonlyMap<string, Uint8Array>): string {
    const bytes = files.get(from);
    if (bytes === undefined) {
        throw unfit.of(`${name}: cannot read installer ${quoted(from)} from the plugin`);
    }
    const text = textOf(bytes);
    if (text === undefined || text.trim() === '') {
        throw unfit.of(
            `${name}: installer ${quoted(from)} must be nonblank UTF-8 text up to 64 KiB without NUL`,
        );
    }
    return text;
}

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
    if (scriptFiles(manifest).length === 0) {
        return manifest;
    }
    const script = install.script.map((entry) => {
        const { from, 'removed-by': back } = entry;
        return {
            ...entry,
            ...(from === undefined ? {} : { run: read(name, from, files) }),
            ...(back === undefined ? {} : { removal: read(name, back, files) }),
        };
    });
    return { ...manifest, app: { ...app, install: { ...install, script } } };
}
