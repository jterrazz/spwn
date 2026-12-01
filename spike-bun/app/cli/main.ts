import path from 'node:path';

import { composed, excepted } from '../../core/core.js';
import { told } from '../../core/kernel/command.js';
import { remote } from '../../core/kernel/remote.js';
import type { Dial } from '../../core/kernel/remote.js';

// invariant: the command line holds the declarations and no brick: every call is asked of the engine, on a
// connection of its own, and what the engine tells is written as it is, with the status of its failure.
const dial =
    (at: string): Dial =>
    async (line: string): Promise<string> =>
        await new Promise((resolve, reject) => {
            let read = '';
            void Bun.connect({
                socket: {
                    close(): void {
                        resolve(read);
                    },
                    connectError(_socket, error): void {
                        reject(error);
                    },
                    data(_socket, part): void {
                        read += part.toString();
                    },
                    open(socket): void {
                        socket.write(`${line}\n`);
                    },
                },
                unix: at,
            }).catch(reject);
        });

const folder = process.env.SPWN_FOLDER ?? '.';
const declared = composed({ labels: [], machines: {}, room: { folder, home: folder } }, undefined);
const program = {
    calls: declared.map((one) => remote(one.meta, dial(path.join(folder, 'engine.sock')))),
    excepted,
    name: 'spwn',
};
void told(program, process.argv.slice(2)).then((answer) => {
    process.stdout.write(answer.answered);
    if (answer.refused !== '') {
        process.stderr.write(`${answer.refused}\n`);
    }
    process.exit(answer.exit);
});
