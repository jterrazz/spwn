import type { Ran } from '../../../../../extension/machine.ts';
import type { World } from './world.adapter.ts';

// value: what macOS prints of a file (`pkgutil --file-info`, read on macOS 27.2.1, 2026-12-22): the file, then the
// package that put it there, or nothing more when none did.
function fileInfo(path: string, from: string | undefined): string {
    const [id = '', version = ''] = (from ?? '').split('@');
    const by =
        from === undefined ? '' : `\npkgid: ${id}\npkg-version: ${version}\ninstall-time: 1\n`;
    return `volume: /\npath: ${path}\n${by}`;
}

function packageAnswers(held: ReadonlySet<string>, argv: readonly string[]): Ran | undefined {
    const [program, , script = ''] = argv;
    const place = argv[5] ?? '';
    if (program !== '/bin/sh' || !script.includes('/usr/sbin/pkgutil --file-info')) {
        return undefined;
    }
    if (!held.has(`path:${place}`)) {
        return { exit: 1, output: '' };
    }
    const mark = `package:${place}=`;
    const from = [...held].find((one) => one.startsWith(mark))?.slice(mark.length);
    return { exit: 0, output: fileInfo(place, from) };
}

// value: a Mac of the world at a version of macOS, which says its facts as the engine read them, opens a page of System
// Settings (unless it holds `no-screen`) and names the package a file came from (`package:<path>=<id>@<version>`).
export function asMac<Each extends World>(dev: Each, version: string): Each {
    const answer = dev.run;
    const run: typeof dev.run = async (context, ...words) => {
        const argv = /(?:^|\/)env$/u.test(words[0] ?? '') ? words.slice(2) : words;
        if (argv[0] === '/usr/bin/open') {
            dev.ran.push(argv.join(' '));
            return { exit: dev.held.has('no-screen') ? 1 : 0, output: '' };
        }
        const said = packageAnswers(dev.held, argv);
        return said ?? (await answer(context, ...words));
    };
    Object.defineProperty(dev, 'run', { value: run });
    Object.defineProperty(dev, 'facts', {
        value: () => ({
            arch: 'arm64',
            distro: 'macos',
            like: [],
            role: 'guest',
            system: 'macos',
            version,
        }),
    });
    return dev;
}
