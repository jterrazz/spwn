import { cli } from '../shipped.specification.ts';

const variable = (stdout: string, name: string): string =>
    stdout
        .split('\n')
        .find((line) => line.startsWith(`${name}=`))
        ?.slice(name.length + 1) ?? '';

const own = (name: string): string =>
    Bun.spawnSync(['/usr/bin/printenv', name]).stdout.toString().trimEnd();

describe('path', () => {
    test("the built program runs in the cell's environment, the machine's bin of doubles first on its PATH", async () => {
        // Given - the built `env`, run by a chain of a cell and an Ubuntu machine that hands its bin
        const result = await cli.exec('');
        const [first, ...rest] = variable(result.output.stdout, 'PATH').split(':');

        // Then - it ran, its PATH opens on the bin's folder of doubles, then the cell's own PATH, and HOME is the cell's
        expect({
            bin: /\/spwn-bin-[^/]+\/bin$/u.test(first ?? ''),
            exitCode: result.output.exitCode,
            home: variable(result.output.stdout, 'HOME'),
            rest: rest.join(':'),
        }).toStrictEqual({ bin: true, exitCode: 0, home: own('HOME'), rest: own('PATH') });
    });
});
