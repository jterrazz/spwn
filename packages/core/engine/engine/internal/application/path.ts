import { app, program } from '../../../../kernel/configuration/place.ts';
import type { Finding } from '../../contract/life.ts';
import type { Process } from './gateway/process.ts';

// value: the folder macOS runs a downloaded app from when its owner did not move it: a mount of its own, read only, made
// at each opening under another name.
const moved = '/AppTranslocation/';

// value: what is said when no program of the name is on the PATH sent: a link where the install links it, outside that
// PATH, is never asked to be made again, and none is offered to a place macOS takes away.
async function unfound(running: Process): Promise<readonly Finding[]> {
    const linked = (await running.linked?.()) ?? '';
    if (linked !== '') {
        return [
            {
                check: 'path',
                says: `${program} is linked in ${linked}, which is not on the PATH of the terminal that asked, so that terminal cannot run ${app} by its name`,
                repair: `add ${linked} to PATH in the profile of your shell, open a new terminal, then run doctor again`,
            },
        ];
    }
    const bundled = running.bundled?.() ?? '';
    if (bundled.includes(moved)) {
        return [
            {
                check: 'install',
                says: `macOS runs ${app} from a temporary place that is gone once it quits, since ${app} was not moved to Applications, so no terminal can be given its name there`,
                repair: `quit ${app}, move ${app}.app to Applications in Finder, open it from there, then run doctor again`,
            },
        ];
    }
    const source =
        bundled === ''
            ? '"$PWD/Contents/Resources/bin/spwn"'
            : `'${bundled.replaceAll("'", String.raw`'\''`)}'`;
    const select =
        bundled === '' ? `change directory to the installed ${app}.app bundle, then ` : '';
    // invariant: a link is never made over what another left there: `ln` refuses it, so its owner is asked to move it.
    const taken = (await running.taken?.()) ?? '';
    const first = taken === '' ? '' : `move ${taken} away, since it is not of this ${app}, then `;
    return [
        {
            check: 'install',
            says: `no program named ${program} is on PATH, so a terminal cannot run ${app}`,
            repair: `${first}${select}link ${program} into a folder on PATH with \`ln -s ${source} ~/.local/bin/${program}\`, then run doctor again`,
        },
    ];
}

// invariant: a PATH is judged only when the caller sent one: the command line sends the terminal's, and a caller that
// sends none, as the desktop app or a terminal that sets no PATH, is told nothing of it, never that no program of Spwn
// is on a PATH no one read.
export async function onPath(path: string, running: Process): Promise<readonly Finding[]> {
    if (path === '') {
        return [];
    }
    const { own, path: first } = (await running.first?.(program, path.split(':'))) ?? {
        own: false,
        path: '',
    };
    if (first === '') {
        return await unfound(running);
    }
    return own
        ? []
        : [
              {
                  check: 'path',
                  says: `another program comes first on PATH under the name of ${app}, so a terminal runs it instead: ${first}`,
                  repair: `remove that program, or put the folder of this ${app} before its folder on PATH`,
              },
          ];
}
