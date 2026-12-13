import type { Manifest } from '../../../../plugin/manifest.ts';
import { climbs, controlled, quoted } from './written.ts';

const home = '~/';

// invariant: a path a probe reads before the owner's consent, a script's `creates` or a folder of `present.paths`, is
// absolute or from `~/`, climbs nowhere and holds no control letter: a relative one would be read against whatever
// folder the probe runs in, so its guard would never hold, or hold by chance.
function probed(path: string): boolean {
    const rest = path.startsWith(home)
        ? path.slice(home.length)
        : path.startsWith('/')
          ? path.slice(1)
          : undefined;
    return rest !== undefined && !controlled(path) && !rest.split('/').some(climbs);
}

// invariant: the command an app is seen by (`present.command`) is one plain word: no `/`, no space, no control letter.
function commandWord(command: string): boolean {
    return command !== '' && !/[\s/]/u.test(command) && !controlled(command);
}

const anywhere = 'absolute or from `~/`, climbs nowhere and holds no control letter';

// value: one sentence for each path a probe of the manifest reads that is not read alike everywhere, and for a
// command it is seen by that is no plain word.
export function probes(manifest: Manifest): readonly string[] {
    const { from, present } = manifest.app ?? {};
    const said = (from?.script ?? [])
        .flatMap((script) => (script.creates === undefined ? [] : [script.creates]))
        .filter((creates) => !probed(creates))
        .map(
            (creates) =>
                `its script creates ${quoted(creates)}, which is no path a probe reads alike everywhere: a path it creates is ${anywhere}`,
        );
    for (const path of (present?.paths ?? []).filter((one) => !probed(one))) {
        said.push(
            `its app is seen in ${quoted(path)}, which is no path a probe reads alike everywhere: a folder it is seen in is ${anywhere}`,
        );
    }
    const command = present?.command;
    if (command !== undefined && !commandWord(command)) {
        said.push(
            `its app is seen by the command ${quoted(command)}, which is no plain word: a command is named with no \`/\`, no space and no control letter`,
        );
    }
    return said;
}
