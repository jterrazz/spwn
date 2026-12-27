import type { InstalledIf, Manifest } from '../../../../plugin/manifest.ts';
import { climbs, controlled, quoted } from './written.ts';

const home = '~/';

// invariant: a path a probe reads before the owner's consent, an `installed-if: { path }` of an app or of one of its
// scripts, is absolute or from `~/`, climbs nowhere and holds no control letter: a relative one would be read against
// whatever folder the probe runs in, so its guard would never hold, or hold by chance.
function probed(path: string): boolean {
    const rest = path.startsWith(home)
        ? path.slice(home.length)
        : path.startsWith('/')
          ? path.slice(1)
          : undefined;
    return rest !== undefined && !controlled(path) && !rest.split('/').some(climbs);
}

// invariant: a command an app is seen by is one plain word: no `/`, no space, no control letter.
function commandWord(command: string): boolean {
    return command !== '' && !/[\s/]/u.test(command) && !controlled(command);
}

const anywhere = 'absolute or from `~/`, climbs nowhere and holds no control letter';

function signSaid(sign: InstalledIf | undefined, whose: string): readonly string[] {
    const { command, path } = sign ?? {};
    return [
        ...(path ?? [])
            .filter((one) => !probed(one))
            .map(
                (one) =>
                    `${whose} is seen at ${quoted(one)}, which is no path a probe reads alike everywhere: a path it is seen at is ${anywhere}`,
            ),
        ...(command === undefined || commandWord(command)
            ? []
            : [
                  `${whose} is seen by the command ${quoted(command)}, which is no plain word: a command is named with no \`/\`, no space and no control letter`,
              ]),
    ];
}

// invariant: an app is seen by a `command` or a `path` alone: no reader of this build runs a `script` sign of an app,
// so one would leave the app unseen, an installer package installed again by every plan and an app seen by nothing
// else said absent; a script of the app is seen by its own `installed-if: { script }` all the same.
function appSignSaid(sign: InstalledIf | undefined): readonly string[] {
    return sign?.script === undefined
        ? []
        : [
              'its app is seen by a `script`, which nothing reads for an app yet: an app is seen by one `command` on the PATH or one `path` on the machine',
          ];
}

// value: one sentence for each path a probe of the manifest reads that is not read alike everywhere, for a command
// it is seen by that is no plain word, and for an app seen by a script.
export function probes(manifest: Manifest): readonly string[] {
    const app = manifest.app ?? {};
    return [
        ...(app.install?.script ?? []).flatMap((script) =>
            signSaid(script['installed-if'], 'its script'),
        ),
        ...signSaid(app['installed-if'], 'its app'),
        ...appSignSaid(app['installed-if']),
    ];
}
