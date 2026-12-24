import { background, newMachine } from '@spwn/core/engine/extensiontest';
import type { Machine } from '@spwn/core/engine/extensiontest';
import type { Context, Machine as Handle } from '@spwn/core/extension';

import { audience } from '../../../contract/ports.ts';
import { ports } from '../../../extension.ts';
import { Ports } from '../../../internal/application/ports.ts';
import { clock } from '../../../internal/infrastructure/clock/clock.ts';

// value: the bound the proofs of a program that never answers cut it off at, in milliseconds, on the host's clock.
const bound = 50;

const served = ['tailscale', 'serve', 'status', '--json'] as const;
const serve = ['tailscale', 'serve', '--bg', '--https', '3000', 'http://127.0.0.1:3000'] as const;

// value: what the tailnet serves once port 3000 is shared with the private network over https.
const serving = JSON.stringify({
    TCP: { '3000': { HTTPS: true } },
    Web: { 'box.tail0.ts.net:3000': { Handlers: { '/': { Proxy: 'http://127.0.0.1:3000' } } } },
});

async function hanging(context: Context): Promise<never> {
    return await new Promise((_resolve, reject) => {
        context.signal.addEventListener(
            'abort',
            () => {
                reject(new Error('told to stop'));
            },
            { once: true },
        );
    });
}

// value: a Mac signed in to a tailnet that serves nothing, on a machine of the harness that answers what it is told,
// whose one command `hung` never ends until it is told to stop.
function hungOn(hung: string): { readonly handle: Handle; readonly machine: Machine } {
    const machine = newMachine('box', ports(), 'macos')
        .answer('', 1, 'lsof', '-nP', '-iTCP', '-sTCP:LISTEN', '-Fnc')
        .answer('', 0, 'tailscale', 'status')
        .answer('{}', 0, ...served)
        .answer('https://box.tail0.ts.net:3000/\n', 0, ...serve);
    const handle: Handle = {
        address: machine.address,
        configuration: machine.configuration,
        engine: machine.engine,
        entries: machine.entries,
        facts: machine.facts,
        guest: machine.guest,
        history: machine.history,
        home: machine.home,
        installed: machine.installed,
        installedEach: machine.installedEach,
        name: machine.name,
        mark: machine.mark,
        now: machine.now,
        read: machine.read,
        readEach: machine.readEach,
        remember: machine.remember,
        remove: machine.remove,
        root: machine.root,
        run: async (context, ...command) => {
            if (command.join(' ') === hung) {
                return await hanging(context);
            }
            return await machine.run(context, ...command);
        },
        runGiven: machine.runGiven,
        turn: machine.turn,
        fileNaming: machine.fileNaming,
        turnedHere: machine.turnedHere,
        upheld: machine.upheld,
        turnedOn: machine.turnedOn,
    };
    return { handle, machine };
}

async function failure(promise: Promise<unknown>): Promise<string> {
    try {
        await promise;
        return 'answered';
    } catch (error) {
        return error instanceof Error ? error.message : String(error);
    }
}

describe('bound', () => {
    test.each([
        [
            'lsof -nP -iTCP -sTCP:LISTEN -Fnc',
            'ports.unreadable: box: `lsof -nP -iTCP -sTCP:LISTEN -Fnc` did not answer within 50ms',
        ],
        [
            'tailscale status',
            'ports.unreadable: box: `tailscale status` did not answer within 50ms',
        ],
        [
            'tailscale serve status --json',
            'ports.unreadable: box: `tailscale serve status --json` did not answer within 50ms',
        ],
        [
            'tailscale serve --bg --https 3000 http://127.0.0.1:3000',
            'ports.unreadable: box: `tailscale serve --bg --https 3000 http://127.0.0.1:3000` did not answer within 50ms',
        ],
        [
            'tailscale serve --https 3000 off',
            'ports.still-shared: box: 3000, still reached by private',
        ],
    ])('testAProgramThatNeverAnswersIsCutOffAtTheBound: %s', async (hung, want) => {
        // Given - a Mac signed in, whose one program never answers, with a share when that program takes one back
        const p = new Ports(clock(bound));
        const box = hungOn(hung);
        const context = background();
        if (hung.endsWith(' off')) {
            await p.share(context, box.handle, { port: '3000', to: audience.private });
            box.machine.answer(serving, 0, ...served);
        }

        // When - the call that runs it is asked
        const refused = await failure(
            hung.startsWith('lsof')
                ? p.list(context, box.handle, { all: '' })
                : hung.endsWith(' off')
                  ? p.unshare(context, box.handle, { port: '3000' })
                  : p.share(context, box.handle, { port: '3000', to: '' }),
        );

        // Then - it is cut off at the bound, and says which program did not answer
        expect(refused).toBe(want);
    });
});
