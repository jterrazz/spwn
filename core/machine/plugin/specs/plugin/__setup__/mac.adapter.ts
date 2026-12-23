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

// value: what pkgutil does on a Mac that holds one of these: it fails, stops half way, or cannot run.
const broken: Readonly<Record<string, Ran>> = {
    'pkgutil-fails': { errors: 'pkgutil: no receipts\n', exit: 1, output: '' },
    'pkgutil-half': { exit: 0, output: 'volume: /\npath: x\npkgid: com.example.viewer\n' },
};

function packageAnswers(held: ReadonlySet<string>, argv: readonly string[]): Ran | undefined {
    const [program, , script = ''] = argv;
    const places = argv.slice(5);
    if (program !== '/bin/sh' || !script.includes('/usr/sbin/pkgutil --file-info')) {
        return undefined;
    }
    if (held.has('pkgutil-throws')) {
        throw new Error('the guest agent is gone');
    }
    const place = places.find((one) => held.has(`path:${one}`));
    if (place === undefined) {
        return { exit: 0, output: 'absent\n' };
    }
    const state = Object.keys(broken).find((one) => held.has(one));
    if (state !== undefined) {
        return broken[state];
    }
    const mark = `package:${place}=`;
    const from = [...held].find((one) => one.startsWith(mark))?.slice(mark.length);
    return { exit: 0, output: fileInfo(place, from) };
}

// value: the kernel's wait as the proofs keep it, with no clock: a limit is over once a program that never answers is
// asked, or once the read it limits ends. `most` is the most limits that ran together.
export class Limits {
    most = 0;
    readonly #running = new Set<() => void>();

    readonly wait = async (_ms: number, cancelled?: AbortSignal): Promise<void> => {
        const over = Promise.withResolvers<undefined>();
        const end = (): void => {
            over.resolve(undefined);
        };
        this.#running.add(end);
        this.most = Math.max(this.most, this.#running.size);
        cancelled?.addEventListener('abort', end);
        await over.promise;
        this.#running.delete(end);
    };

    // value: a run nothing answers, which ends with the context that asked it.
    async hangs(signal: AbortSignal): Promise<Ran> {
        const ended = Promise.withResolvers<Ran>();
        signal.addEventListener('abort', () => {
            ended.reject(new Error('ended'));
        });
        for (const end of this.#running) {
            end();
        }
        return await ended.promise;
    }
}

// value: which Mac it is: the one Spwn runs on, one it runs as a guest, or another.
export type Which = 'another' | 'guest' | 'here';

// value: a Mac of the world at a version of macOS, which says its facts as the engine read them, opens a page of System
// Settings (unless it holds `no-screen`), names the package a file came from (`package:<path>=<id>@<version>`), and
// never answers the program held as `hangs:<program>`.
export function asMac<Each extends World>(
    dev: Each,
    version: string,
    { limits = new Limits(), which = 'here' }: { limits?: Limits; which?: undefined | Which } = {},
): Each {
    const answer = dev.run;
    const run: typeof dev.run = async (context, ...words) => {
        const argv = /(?:^|\/)env$/u.test(words[0] ?? '') ? words.slice(2) : words;
        const hangs = [...dev.held].some(
            (one) =>
                one.startsWith('hangs:') && argv.join(' ').includes(one.slice('hangs:'.length)),
        );
        if (hangs) {
            return await limits.hangs(context.signal);
        }
        if (argv[0] === '/usr/bin/open') {
            dev.ran.push(argv.join(' '));
            return { exit: dev.held.has('no-screen') ? 1 : 0, output: '' };
        }
        const said = packageAnswers(dev.held, argv);
        return said ?? (await answer(context, ...words));
    };
    const role = which === 'guest' ? 'guest' : 'host';
    const facts = { arch: 'arm64', distro: 'macos', like: [], role, system: 'macos', version };
    return Object.defineProperties(dev, {
        facts: { value: () => facts },
        guest: { value: () => which === 'guest' },
        name: { value: () => (which === 'here' ? 'This Mac' : 'dev') },
        run: { value: run },
    });
}
