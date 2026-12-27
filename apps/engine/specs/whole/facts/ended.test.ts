import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import {
    alive,
    answers,
    endedWithin,
    homed,
    opened,
    placed,
    soon,
    unmade,
} from '../__setup__/homes.ts';
import { guests, ownTart } from '../__setup__/life.ts';

afterAll(async () => {
    await unmade();
});

// value: an emulated `tart` whose list never answers once the file `held` exists, its pid written in the file `hung`.
function hanging(source: string, held: string, hung: string): string {
    const line = "case 'list': {";
    if (!source.includes(line)) {
        throw new Error('the emulated tart lists nothing');
    }
    const holds = `if (existsSync(${JSON.stringify(held)})) { appendFileSync(${JSON.stringify(hung)}, process.pid + nl); while (true) { Bun.sleepSync(20); } }`;
    return source.replace(line, () => `${line} ${holds}`);
}

describe('ended', () => {
    // invariant: a read goes on when who asked it left, and never past the engine: whatever way the engine ends, the
    // program that read runs is ended before it.
    test.each(['close', 'signal'] as const)(
        'an engine ended by a %s leaves nothing of a read that hangs, whose caller left',
        async (way) => {
            // Given - an engine whose `tart` hangs in the list of the machines, and a caller that asked it and left
            const place = placed();
            const work = homed();
            const [held, hung] = [join(work, 'held'), join(work, 'hung')];
            const plain = guests(join(work, 'runs'));
            ownTart(place, hanging(plain, held, hung));
            const engine = opened(place.home, {
                PATH: '/usr/bin:/bin',
                SPWN_MACHINES_HYPERVISOR: 'tart',
            });
            const opening = await soon(async () => await answers(place.socket));
            await Bun.sleep(500);
            writeFileSync(held, '');
            const caller = await Bun.connect({
                socket: { data: () => undefined },
                unix: place.socket,
            });
            caller.write('{"call":"machines.list"}\n');
            const asked = await soon(() => existsSync(hung));
            caller.end();
            await Bun.sleep(300);
            const pids = (): readonly number[] =>
                readFileSync(hung, 'utf8').trim().split('\n').map(Number);
            const outlived = pids().some((pid) => alive(pid));

            // When - the engine ends
            if (way === 'close') {
                await engine.stdin.end();
            } else {
                engine.kill('SIGTERM');
            }
            const ended = await endedWithin(engine);

            // Then - the read went on without its caller, and nothing of it is left once the engine is gone
            expect([opening, asked, outlived, ended]).toStrictEqual([true, true, true, 0]);
            expect(pids().filter((pid) => alive(pid))).toStrictEqual([]);
        },
        30_000,
    );
});
