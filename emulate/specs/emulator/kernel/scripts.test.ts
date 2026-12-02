import { settled } from '@spwn/emulate';

import { ending, grounded, owner, systems } from './__setup__/grounded.ts';
import { cat, drained, started } from './__setup__/started.ts';

const loop = 'while IFS= read -r line || [ -n "$line" ]; do printf \'%s\' "$line"; done\n';

const said = (name: string): string => `#!/bin/sh\nprintf '%s' "\${${name}-unset}"\nexit 0\n`;

// value: the laid scripts no case proves, each by what makes it so.
const unproven: Readonly<Record<string, string>> = {
    'an end past 255': '#!/bin/sh\nexit 256\n',
    'an end written with a leading zero': '#!/bin/sh\nexit 007\n',
    'a name the shell sets, PATH': said('PATH'),
    'a name the shell sets, PPID': said('PPID'),
    'a name the shell sets, PWD': said('PWD'),
    'a name the shell sets, OPTIND': said('OPTIND'),
    'a name the shell sets, IFS': said('IFS'),
    'a name the shell sets, BASH_VERSION': said('BASH_VERSION'),
    "the read loop's name after the loop": `#!/bin/sh\n${loop}printf '%s' "\${line-unset}"\nexit 0\n`,
    'a text that starts with a dash': "#!/bin/sh\nprintf '%s' '-n'\nexit 0\n",
    'a flood whose text starts with a dash': "#!/bin/sh\nwhile :; do printf '-x'; done\nexit 0\n",
    'a text that holds a NUL byte': "#!/bin/sh\nprintf '%s' 'a\u0000b'\nexit 0\n",
    'a text outside ASCII': "#!/bin/sh\nprintf '%s' 'café'\nexit 0\n",
    'a script that ends on no exit': "#!/bin/sh\nprintf '%s' 'a'\n",
};

// invariant: a laid script runs only when every form of it is one a kernel case proves on both kernels: an end of 0 to
// 255 written plainly, a name the shell does not set itself, a text of ASCII with no NUL byte that starts with no dash,
// a last line that ends it, and a file its user may read as well as run; anything else is refused at its start.
describe('scripts', () => {
    afterEach(settled);

    test.each(
        systems.flatMap((system) =>
            Object.keys(unproven).map((form) => [form, system.name, system] as const),
        ),
    )('%s is refused on %s', async (form, _name, at) => {
        // Given - the script laid, mode 0755
        const { kernel, machine } = await grounded(at);
        machine.lay(`${at.root}-s`, { script: { file: unproven[form] ?? '', mode: 0o755 } }, owner);

        // When - it is started
        const told = await ending(
            async () =>
                await kernel.spawn({ ...cat, program: `${at.root}-s/script`, session: true }),
        );

        // Then - it is refused as no model
        expect(told).toMatch(/^refused: nobody has proven what a start of .*script/u);
    });

    test.each(systems)('$name: a script its user may run and not read is refused', async (at) => {
        // Given - a script of the proven forms, laid at mode 0311
        const { kernel, machine } = await grounded(at);
        machine.lay(
            `${at.root}-s`,
            { script: { file: "#!/bin/sh\nprintf '%s' 'a'\nexit 0\n", mode: 0o311 } },
            owner,
        );

        // When - it is started
        const told = await ending(
            async () =>
                await kernel.spawn({ ...cat, program: `${at.root}-s/script`, session: true }),
        );

        // Then - it is refused
        expect(told).toMatch(/^refused: nobody has proven what a start of .*script/u);
    });

    test.each(systems)('$name: a script that ends with 255 ends so', async (at) => {
        // Given - a script whose last line is `exit 255`
        const { kernel, machine } = await grounded(at);
        machine.lay(
            `${at.root}-s`,
            { script: { file: '#!/bin/sh\nexit 255\n', mode: 0o755 } },
            owner,
        );

        // When - it is started and waited for
        const child = await started(kernel, {
            ...cat,
            program: `${at.root}-s/script`,
            session: true,
        });
        const [output, exit] = await Promise.all([drained(child.output), child.exited]);

        // Then - it said nothing and ended with 255
        expect({ exit, output }).toStrictEqual({ exit: { code: 255 }, output: '' });
    });
});
