import type { Context } from '../../../../../kernel/confirmation/context.ts';
import type { Said, Shell } from '../../../internal/application/gateway/guest.ts';

// value: a guest's shell as the system's own `sh` answers it, a folder its user's home and another its working folder,
// so the scripts a copy sends run as they are written, each path a parameter; every command it was handed is kept.
export class Sh implements Shell {
    readonly asked: (readonly string[])[] = [];
    readonly home: string;
    readonly #working: string;

    constructor(home: string, working: string) {
        this.home = home;
        this.#working = working;
    }

    async close(): Promise<void> {
        await Promise.resolve();
    }

    async run(_context: Context, words: readonly string[], input?: Uint8Array): Promise<Said> {
        this.asked.push([...words]);
        const ran = Bun.spawn([...words], {
            cwd: this.#working,
            env: { HOME: this.home, PATH: '/usr/bin:/bin' },
            stderr: 'pipe',
            stdin: input ?? new Uint8Array(),
            stdout: 'pipe',
        });
        const [output, errors, exit] = await Promise.all([
            new Response(ran.stdout).bytes(),
            new Response(ran.stderr).text(),
            ran.exited,
        ]);
        return { errors, exit, output };
    }
}
