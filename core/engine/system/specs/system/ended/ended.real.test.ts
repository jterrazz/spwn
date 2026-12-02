import { real } from '@spwn/test/cell';
import { join } from 'node:path';

import { background, withCancel } from '../../../../../kernel/confirmation/context.ts';
import { realKernel } from '../../../composition.ts';
import { interrupted, tooLoud } from '../../../contract/errors.ts';
import { kernelDoor } from '../../../internal/infrastructure/local/__tests__/__setup__/door.ts';
import { ending } from '../../../internal/infrastructure/local/__tests__/__setup__/ending.ts';
import { code, context, install, pipes, Places, realSystem } from '../../__setup__/installed.ts';

// value: a child a program starts, and the pipes the test reads it by: `life` is held open by the child alone, so its
// reader ends when everything the child started is gone; `ready` orders the program after the child, and `armed`
// tells the test the child holds `life`.
function lineageIn(
    places: Places,
    place: string,
): {
    readonly armed: () => Promise<number>;
    readonly gone: () => Promise<number>;
    readonly program: (child: string, parent: string) => string;
} {
    const life = join(place, 'life');
    const ready = join(place, 'ready');
    const armed = join(place, 'armed');
    pipes(life, ready, armed);
    const reader = places.reader(life);
    const arming = places.reader(armed);
    return {
        armed: async () => await arming.exited,
        gone: async () => await reader.exited,
        program: (child, parent) =>
            `#!/bin/sh\n( exec 3> '${life}'; echo > '${ready}'; ${child} ) &\nread _ < '${ready}'\necho > '${armed}'\n${parent}`,
    };
}

const ends = 'testACommandEndsWithEverythingItStarted';

real.describe('ended', { on: ['linux', 'macos'] }, (box) => {
    const places = new Places(box.folder);

    afterEach(() => {
        places.end();
    });

    test('testACommandHasNoTerminalToAskThrough', async () => {
        // Given - a program that tries the terminal, then says its number and waits for a word
        const place = places.place();
        const [told, release] = [join(place, 'told'), join(place, 'go')];
        pipes(told, release);
        install(
            join(place, 'asks'),
            `#!/bin/sh\nif (exec 3</dev/tty) 2>/dev/null; then printf 'a terminal'; fi\nprintf '%s' "$$" > '${told}'\nread _ < '${release}'\n`,
        );
        const { door, state } = await kernelDoor(realKernel(ending), box.folder);
        places.adopt(state);

        // When - it runs, and its session is read while it waits
        const running = realSystem().programs.run(context, { program: join(place, 'asks') });
        const said = Bun.spawn(['cat', told], { stdout: 'pipe' });
        const pid = Number(await new Response(said.stdout).text());
        const session = await door.getsid(pid);
        await Bun.spawn(['/bin/sh', '-c', 'echo > "$1"', 'sh', release]).exited;
        const ran = await running;

        // Then - it found no terminal, and it leads a session of its own
        expect([ran, session]).toStrictEqual([{ errors: '', exit: 0, output: '' }, { value: pid }]);
    });

    test(`${ends}: a command that ends on its own takes what it left running with it`, async () => {
        // Given - a program that leaves a child running, the child holding a pipe the test reads to its end
        const place = places.place();
        const lineage = lineageIn(places, place);
        install(join(place, 'lingers'), lineage.program('while :; do :; done', 'printf started\n'));

        // When - it is run
        const ran = await realSystem().programs.run(context, { program: join(place, 'lingers') });
        const gone = await lineage.gone();

        // Then - it answered, and the child it left is gone
        expect([ran.output, gone]).toStrictEqual(['started', 0]);
    });

    test(`${ends}: an unattended command ends with what it started at the end of its context`, async () => {
        // Given - a program and its child that never end, and a context cancelled once both run
        const place = places.place();
        const lineage = lineageIn(places, place);
        install(
            join(place, 'waits'),
            lineage.program('while :; do :; done', 'while :; do :; done\n'),
        );
        const [ended, cancel] = withCancel(background());

        // When - it is run, and its context cancelled once it is armed
        const running = code(
            async () => await realSystem().programs.run(ended, { program: join(place, 'waits') }),
        );
        await lineage.armed();
        cancel();
        const told = await running;
        const gone = await lineage.gone();

        // Then - it was interrupted, and its child is gone
        expect([told, gone]).toStrictEqual([interrupted.code, 0]);
    });

    test(`${ends}: a read past its bound ends with what it started though a child holds the pipes`, async () => {
        // Given - a program that exits at once, leaving a child that floods its pipes
        const place = places.place();
        const lineage = lineageIn(places, place);
        install(
            join(place, 'holds'),
            lineage.program("while :; do printf 'held held held '; done", 'exit 0\n'),
        );

        // When - it is run under a bound
        const told = await code(
            async () =>
                await realSystem().programs.run(context, {
                    most: 4096,
                    program: join(place, 'holds'),
                }),
        );
        const gone = await lineage.gone();

        // Then - it said too much, and its child is gone
        expect([told, gone]).toStrictEqual([tooLoud.code, 0]);
    });
});
