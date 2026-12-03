import { calls, home } from '@spwn/core/engine/engine';
import { completionOf } from '@spwn/core/engine/engine/contract/completion';
import { openOf } from '@spwn/core/engine/engine/contract/open';
import { editOf } from '@spwn/core/engine/engine/contract/preferences';
import { useOf } from '@spwn/core/engine/engine/contract/use';
import { bind } from '@spwn/core/kernel/call/call';
import type { Handler } from '@spwn/core/kernel/call/call';
import { Program } from '@spwn/core/kernel/command/command';
import { program as named, socket, state, version } from '@spwn/core/kernel/configuration/place';
import { background, withCancel } from '@spwn/core/kernel/confirmation/context';
import { join } from 'node:path';

import { Run } from './application/command/run.ts';
import { closed } from './application/gateway/engine.ts';
import { Json } from './infrastructure/outbound/data/json.ts';
import { dialBound, Socket } from './infrastructure/outbound/engine/engine.ts';
import { commands, typed } from './infrastructure/outbound/terminal/commands.ts';
import { Completion } from './infrastructure/outbound/terminal/completion.ts';
import { listed } from './infrastructure/outbound/terminal/listed.ts';
import { messages } from './infrastructure/outbound/terminal/messages.ts';
import { Drawn, pipe } from './infrastructure/outbound/terminal/terminal.ts';

// invariant: the one timer of the command line, the bound of the dial that asks whether the engine is open: the
// runtime's clock is reached here, at the program's own level, and let go when its signal is aborted.
async function bound(cancelled: AbortSignal): Promise<void> {
    const { promise, resolve } = Promise.withResolvers<undefined>();
    const timer = setTimeout(() => {
        resolve(undefined);
    }, dialBound);
    const cancel = (): void => {
        clearTimeout(timer);
        resolve(undefined);
    };
    cancelled.addEventListener('abort', cancel, { once: true });
    try {
        await promise;
    } finally {
        cancelled.removeEventListener('abort', cancel);
    }
}

// value: the streams of the process, as the outputs write them.
const out = {
    write: (text: string): void => {
        process.stdout.write(text);
    },
};
const err = {
    write: (text: string): void => {
        process.stderr.write(text);
    },
};

// value: what answers a call declared here but asked of no one: Spwn is not open.
const refusing = async (): Promise<never> => await Promise.reject(closed);

// value: the declarations of the calls the command line binds alone (plan amendment 82): none answers through here,
// since the router answers each before any engine is asked; they are declared so the words, the flags and Tab read
// them as every other call.
const bindings: readonly Handler[] = [
    bind(completionOf, refusing),
    bind(openOf, refusing),
    bind(useOf, refusing),
    bind(editOf, refusing),
];

// invariant: the composition root of the shipped command line. Every call the engine declares is asked of the engine
// through its socket, placed by the home alone, and none is answered here; the command line's own lists are the files
// of the face. Who reads a stream, the folder of a terminal's choice, the person at a terminal and the desktop app are
// T5-CLI-2's adapters: until then both streams are read as a pipe, `use` keeps no choice, and `open` says that it could
// not start the app. The reach of `machines ssh|exec|unlock` waits for the seat, so its words are asked of the engine.
// The doctor judges the PATH of the engine, since no variable but the home reaches the program.
const lists = listed();
const said = messages(lists.messages, named);
const declared = calls({ pid: 0, since: '', socket: '' });
const [excepted, closedCommands] = commands(lists.commands, {});
const engineProgram = new Program({ calls: declared, excepted, name: named });
const program = new Program({ calls: [...declared, ...bindings], excepted, name: named });
const place = state((name) => (name === 'HOME' ? home() : undefined));
const data = new Json(out);
const run = new Run({
    closed: closedCommands,
    data,
    drawn: new Drawn({ answers: pipe, data, err, out, refusals: pipe, said }),
    desktop: {
        open: async () => {
            await Promise.reject(new Error('this build of the command line starts no app yet'));
        },
    },
    engine: new Socket({
        bound,
        path: place === '' ? '' : join(place, socket),
        program: engineProgram,
    }),
    name: named,
    needsTerminal: said['needs-terminal'],
    notOpen: said['not-open'],
    notOpened: said['not-opened'],
    on: (words) => program.on(words),
    opening: said.opening,
    shells: new Completion({
        commands: typed(lists.commands, program, []),
        program: named,
        scripts: lists.scripts,
    }),
});

// invariant: asked `--version` alone, the program prints the version it was built as and nothing else, before any
// engine is asked: it is the hello a machine's engine asks the program it keeps in the machine (Go `main.go:36`).
const words = Bun.argv.slice(2);
if (words.length === 1 && words[0] === '--version') {
    out.write(`${version}\n`);
} else {
    const [context, cancel] = withCancel(background());
    process.once('SIGINT', cancel);
    process.exitCode = await run.do(context, words);
    process.removeListener('SIGINT', cancel);
}
