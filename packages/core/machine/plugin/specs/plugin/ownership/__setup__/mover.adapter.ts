import { wordsOf } from '../../../../../../engine/specs/extensiontest/__setup__/spoken.ts';
import { installing, removal, zed } from '../../__setup__/bench.ts';
import { inWorld } from '../../__setup__/store.ts';

const tool = '@fleet/tool';
const names = { brew: 'jq', cask: 'zed' } as const;

export type Side = keyof typeof names;

type World = ReturnType<typeof inWorld>;

function held(side: Side): string {
    return `${side === 'brew' ? 'formula' : 'cask'}:${names[side]}`;
}

function nothing(_line: string): void {
    // value: nothing happens on the machine as a line is asked.
}

// value: every call the Mac and its shelf are asked, the one of a number failing once, and Homebrew's answers to a
// removal, which the world does not give.
function watched(dev: World) {
    const { run } = dev;
    const on = { after: false, calls: [] as string[], failing: 0, when: nothing };
    const call = (line: string): boolean => {
        on.calls.push(line);
        on.when(line);
        const at = on.calls.length;
        return at === on.failing || (on.after && on.failing > 0 && at > on.failing);
    };
    Object.defineProperty(dev, 'run', {
        value: async (...args: Parameters<typeof run>) => {
            const line = wordsOf(args).join(' ');
            if (call(line)) {
                return { exit: 1, output: '' };
            }
            if (line.includes('brew uninstall ')) {
                dev.held.delete(held(line.includes('--formula') ? 'brew' : 'cask'));
                return { exit: 0, output: '' };
            }
            return line.startsWith('brew uses --installed ')
                ? { exit: 0, output: '' }
                : await run(...args);
        },
    });
    dev.shelf.putting = () => {
        if (call('put')) {
            throw new Error('disk full');
        }
    };
    return on;
}

// value: a Mac whose tool was installed by one side of Homebrew, and whose plugin now offers both.
export async function mover(from: Side) {
    const to: Side = from === 'brew' ? 'cask' : 'brew';
    const beside = new Map([[tool, zed.replace('cask: zed', `${from}: ${names[from]}`)]]);
    const dev = inWorld('bare macos', { beside, store: false });
    dev.held.add('brew');
    const [exit] = await dev.command(...installing(tool));
    if (exit !== 0) {
        throw new Error('the first install failed');
    }
    beside.set(tool, zed.replace('cask: zed', 'cask: zed\n        brew: jq'));
    const on = watched(dev);
    return {
        calls: on.calls,
        dev,
        // value: the call of that number, from the next one on, fails once, or it and every one after; 0 for none.
        failAt: (at: number, after = false) => {
            on.calls.length = 0;
            on.failing = at;
            on.after = after;
        },
        // value: the call being made fails, asked from what happens as it is made.
        failHere: () => {
            on.failing = on.calls.length;
            on.after = false;
        },
        // value: what happens on the machine as a line is asked.
        during: (happens: (line: string) => void) => {
            on.when = happens;
        },
        has: (side: Side) => dev.held.has(held(side)),
        put: (side: Side) => {
            dev.held.delete(held(side));
            dev.held.add(held(side));
        },
        move: async (side: Side = to) =>
            await dev.command('plugins', 'move', '--on', 'dev', tool, '--to', side),
        take: (side: Side) => dev.held.delete(held(side)),
        remove: async () => await dev.command(...removal(tool)),
        to,
        tool,
    };
}
