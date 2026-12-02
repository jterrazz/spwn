import { writeFileSync } from 'node:fs';

import { background } from '../../../../../../kernel/confirmation/context.ts';
import { held } from '../../../../../../kernel/failure/failure.ts';
import { realKernel, terminal } from '../../../../composition.ts';
import type { Command } from '../../../../contract/local.ts';

// invariant: a program that runs the command it is handed, as JSON, at its own terminal, whatever its three streams
// are, and writes to the file it is named what it answered: the exit, or the code of the failure.
const [, , answered = '', asked = '{}'] = process.argv;
const command = JSON.parse(asked) as Command;
const kernel = realKernel((code) => process.exit(code));

try {
    const exit = await terminal(kernel).attend(background(), command);
    writeFileSync(answered, JSON.stringify({ exit }));
} catch (error) {
    writeFileSync(answered, JSON.stringify({ code: held(error)?.mode.code ?? String(error) }));
}
kernel.self.exit(0);
