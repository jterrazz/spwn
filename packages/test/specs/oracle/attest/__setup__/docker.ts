import { root } from './committed.ts';

export interface Printed {
    readonly exit: number;
    readonly stderr: string;
    readonly stdout: string;
}

export function started(command: readonly string[], stdin = ''): Printed {
    const run = Bun.spawnSync([...command], { cwd: root, stdin: Buffer.from(stdin) });
    return {
        exit: run.exitCode ?? -1,
        stderr: run.stderr.toString(),
        stdout: run.stdout.toString(),
    };
}

export function told(command: readonly string[], stdin = ''): string {
    const { exit, stderr, stdout } = started(command, stdin);
    if (exit !== 0) {
        throw new Error(`${command.slice(0, 3).join(' ')} ended ${String(exit)}: ${stderr}`);
    }
    return stdout.trim();
}
