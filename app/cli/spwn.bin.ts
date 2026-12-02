import { home } from '@spwn/core/engine/engine';
import { statusOf } from '@spwn/core/engine/engine/contract';
import { bind } from '@spwn/core/kernel/call/call';
import { marshal } from '@spwn/core/kernel/call/json';
import { Program } from '@spwn/core/kernel/command/command';
import { program as named, socket, state } from '@spwn/core/kernel/configuration/place';
import { background } from '@spwn/core/kernel/confirmation/context';
import { exit } from '@spwn/core/kernel/failure/failure';
import { from } from '@spwn/core/kernel/failure/mode';
import { join } from 'node:path';

import { closed } from './application/gateway/engine.ts';
import { Socket } from './infrastructure/outbound/engine/engine.ts';

// invariant: the composition root of the shipped command line: the declarations it asks the engine by, and the
// engine's socket placed by the home alone. Every call is answered by the engine; none is answered here.
const declared = bind(statusOf, async () => await Promise.reject(closed));
const place = state((name) => (name === 'HOME' ? home() : undefined));
const engine = new Socket({
    path: place === '' ? '' : join(place, socket),
    program: new Program({ calls: [declared], excepted: { status: statusOf.name }, name: named }),
});

try {
    await engine.ask(background(), Bun.argv.slice(2), (answer) => {
        process.stdout.write(answer.words === '' ? `${marshal(answer.document)}\n` : answer.words);
    });
} catch (error) {
    if (error === closed) {
        process.stderr.write(`Spwn is not open. Open it: ${named} open\n`);
        process.exitCode = 3;
    } else {
        const failure = from(error);
        process.stderr.write(
            `${failure.mode.when}: ${failure.subject}\n  repair: ${failure.mode.repair}\n`,
        );
        process.exitCode = exit(failure.mode.type);
    }
}
