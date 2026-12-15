import type { Ran } from '../../../../../extension/machine.ts';

// value: the apps the App Store of the world sells, by id: their name and the version it holds each at, unless the
// state says another as `mas-store:<id>@<version>`.
const sold = new Map([
    ['424389933', ['Final Cut Pro', '11.1']],
    ['634148309', ['Logic Pro', '11.2']],
]);

// value: the version the App Store holds an app at now.
function newest(held: ReadonlySet<string>, id: string): string {
    const said = [...held].find((one) => one.startsWith(`mas-store:${id}@`));
    return said?.slice(`mas-store:${id}@`.length) ?? sold.get(id)?.[1] ?? '';
}

// value: the apps the machine holds from the App Store, as `mas-app:<id>@<version>`, by id.
function apps(held: ReadonlySet<string>): ReadonlyMap<string, string> {
    return new Map(
        [...held].flatMap((one) => {
            const read = /^mas-app:(?<id>\d+)@(?<version>.+)$/u.exec(one)?.groups;
            return read?.id === undefined ? [] : [[read.id, read.version ?? ''] as const];
        }),
    );
}

// value: what `mas info` prints of an app, as mas documents it: its name, version and price, then where it is sold.
function info(held: ReadonlySet<string>, id: string): Ran {
    const app = sold.get(id);
    return app === undefined
        ? { exit: 1, output: 'Error: No apps found\n' }
        : {
              exit: 0,
              output: `${app[0]} ${newest(held, id)} [299.99 USD]\nBy: Apple\nFrom: https://apps.apple.com/app/id${id}?mt=12\n`,
          };
}

// value: what mas answers once on the machine, put there as a program or as Homebrew's formula: its version, whether
// an account is signed in (`mas-account`), an app's info, what it holds, and an install or an upgrade, which puts the
// app at the version the App Store holds now; with no mas, the shell finds no program.
export function masAnswers(held: Set<string>, argv: readonly string[]): Ran | undefined {
    const [program, verb = '', id = ''] = argv;
    if (program !== 'mas') {
        return undefined;
    }
    if (!held.has('mas') && !held.has('formula:mas')) {
        return { exit: 127, output: 'mas: command not found\n' };
    }
    const holding = apps(held);
    switch (verb) {
        case 'version': {
            return { exit: 0, output: '2.2.0\n' };
        }
        case 'account': {
            return held.has('mas-account')
                ? { exit: 0, output: 'owner@example.com\n' }
                : { exit: 1, output: 'Error: Not signed in\n' };
        }
        case 'info': {
            return info(held, id);
        }
        case 'list': {
            const lines = [...holding].map(
                ([one, version]) => `${one}  ${sold.get(one)?.[0] ?? one}  (${version})`,
            );
            return { exit: 0, output: lines.join('\n') };
        }
        case 'install':
        case 'upgrade': {
            for (const one of held) {
                if (one.startsWith(`mas-app:${id}@`)) {
                    held.delete(one);
                }
            }
            held.add(`mas-app:${id}@${newest(held, id)}`);
            return { exit: 0, output: '' };
        }
        default: {
            return undefined;
        }
    }
}
