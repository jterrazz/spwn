import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { alive, answers, homed, inTree, opened, placed, soon, unmade } from '../__setup__/homes.ts';
import type { Place } from '../__setup__/homes.ts';
import { call, fetching, ownTart, staying, working } from '../__setup__/life.ts';

const env = { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' };

afterAll(async () => {
    await unmade();
});

// value: one process as the system lists it: its pid, its parent's, and its command line.
type Listed = { readonly line: string; readonly parent: number; readonly pid: number };

function read(line: string): Listed {
    const found = /^\s*(?<pid>\d+)\s+(?<parent>\d+)\s+(?<command>.*)$/u.exec(line);
    const { command = '', parent, pid } = found?.groups ?? {};
    return { line: command, parent: Number(parent), pid: Number(pid) };
}

function listed(): readonly Listed[] {
    const { stdout } = inTree(['/bin/ps', '-axo', 'pid=,ppid=,command=']);
    const lines = stdout.split('\n');
    return lines.map((line) => read(line));
}

// value: a process as it stands: `gone`, or whose child it is, the engine's of that pid or no longer.
function stands(pid: number, engine: number): 'another' | 'engine' | 'gone' {
    const one = listed().find((each) => each.pid === pid);
    if (one === undefined) {
        return 'gone';
    }
    return one.parent === engine ? 'engine' : 'another';
}

// value: a home whose engine builds an image: the pid of the `tart exec` the engine waits for, its child, and the pid
// of the command that one began in the guest, which is no child of the engine.
async function building() {
    const place = placed();
    const file = join(homed(), 'work');
    const runs = join(homed(), 'tart-runs');
    const tart = working(staying(fetching(runs)), file);
    ownTart(place, tart);
    mkdirSync(join(place.machines, 'vms'), { mode: 0o700, recursive: true });
    const engine = opened(place.home, env);
    await soon(async () => await answers(place.socket));
    const asked = call(place, '{"call":"images.update","input":{"image":"ubuntu-24.04"}}');
    await soon(() => existsSync(file) && readFileSync(file, 'utf8').endsWith('\n'));
    const waits = listed().find((one) => one.parent === engine.pid && one.line.includes(' exec '));
    return {
        asked,
        engine,
        place,
        waits: waits?.pid ?? 0,
        work: Number(readFileSync(file, 'utf8')),
    };
}

async function nextAnswers(place: Place): Promise<boolean> {
    opened(place.home, env);
    return await soon(async () => await answers(place.socket));
}

// invariant: when the service goes from one engine to the next while a command runs in a guest, what is left of it is
// read among the processes of the computer, never taken from the end of the engine that asked it.
describe('handed', () => {
    test('an engine that is ended ends the command it waits for and the guest it built in, before the next answers', async () => {
        // Given - a command that runs in the guest of a build
        const { asked, engine, place, waits, work } = await building();
        const before = [waits, work].map((pid) => stands(pid, engine.pid));

        // When - its engine is ended, then the next one opens
        await engine.stdin.end();
        const ended = await engine.exited;
        const said = await asked;
        const after = [waits, work].map((pid) => stands(pid, engine.pid));
        const taken = await nextAnswers(place);

        // Then - both were gone with the first engine, whose asker was told nothing was made, and the next one answers
        expect([before, after]).toStrictEqual([
            ['engine', 'another'],
            ['gone', 'gone'],
        ]);
        expect([ended, said, taken]).toStrictEqual([0, '', true]);
    }, 60_000);

    test('an engine that is killed leaves both running, no longer its own, until the next one stops the guest', async () => {
        // Given - a command that runs in the guest of a build
        const { asked, engine, place, waits, work } = await building();

        // When - its engine is killed, then the next one opens
        engine.kill('SIGKILL');
        await engine.exited;
        const said = await asked;
        const after = [waits, work].map((pid) => stands(pid, engine.pid));
        const taken = await nextAnswers(place);
        const swept = await soon(() => !alive(waits) && !alive(work));

        // Then - both outlived the engine, and were gone once the next one had stopped the guest it left
        expect([said, after]).toStrictEqual(['', ['another', 'another']]);
        expect([taken, swept]).toStrictEqual([true, true]);
    }, 60_000);
});
