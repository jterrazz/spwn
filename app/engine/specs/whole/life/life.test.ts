import { join } from 'node:path';

import {
    answers,
    endedWithin,
    following,
    opened,
    openedOn,
    pidOf,
    placed,
    soon,
    started,
    told,
    unmade,
} from '../__setup__/homes.ts';

afterAll(async () => {
    await unmade();
});

describe('life', () => {
    // invariant: logs --follow answers the lines the engine wrote, then each line it writes after, as it comes, read
    // by the command line from the engine while it answers: the opening first, then a quit it refused while the follow
    // ran, and the follow ends when it is interrupted by Ctrl-C, with the status 130.
    test('testLogsFollowsTheLinesAsTheEngineWritesThem: the opening first, then the quit refused while it follows, and Ctrl-C ends it with 130', async () => {
        // Given - an engine open in its home
        const place = placed();
        const engine = opened(place.home);
        const opening = await soon(
            async () => (await answers(place.socket)) && pidOf(place) === engine.pid,
        );
        const pid = pidOf(place);
        const openedLine = `"from":"engine","says":"opened, pid ${String(pid)}"`;
        const refused = '"says":"engine.quit refused: confirmation.needed"';

        // When - the log is followed, a quit is asked without its word, then the follow is interrupted
        const follow = following(place.home, ['logs', '--follow']);
        const first = await soon(() => follow.said().includes(openedLine));
        const quit = told(place.home, ['quit']).exit;
        const after = await soon(() => follow.said().includes(refused));
        const [firstAnswer = ''] = follow.said().split('\n');
        const interrupted = await follow.interrupt();
        await engine.stdin.end();

        // Then - the opening came first, the refused quit after it in its own answer, and both ended well
        expect([
            opening,
            first,
            quit,
            after,
            firstAnswer.includes(refused),
            interrupted,
            await endedWithin(engine),
        ]).toStrictEqual([true, true, 2, true, false, 130, 0]);
    }, 60_000);

    // invariant: SMOKE-REAL's F2 (plan amendment 108 (d)): an engine whose stdin is a named pipe ends once the one
    // process that held its other end is gone, as the oracle's does (`__legacy__/go/app/engine/engine.go:110`).
    test('an engine held by a named pipe ends within its grace once the process that held the pipe is killed', async () => {
        // Given - a named pipe held open by a process, and the engine started reading it
        const place = placed();
        const pipe = join(place.home, 'held');
        Bun.spawnSync(['mkfifo', pipe]);
        const holder = started(place.home, ['/bin/sh', '-c', 'exec sleep 600 > "$0"', pipe]);
        const engine = openedOn(place.home, pipe);
        const opening = await soon(async () => await answers(place.socket));

        // When - the process that held the pipe is killed
        holder.kill('SIGKILL');
        await holder.exited;

        // Then - the engine answered, then ended well within the grace
        expect([opening, await endedWithin(engine)]).toStrictEqual([true, 0]);
    }, 60_000);
});
