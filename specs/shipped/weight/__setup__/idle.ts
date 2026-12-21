import { mkdirSync, readFileSync, truncateSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';

import { engineFleet } from '../../../../app/desktop/src/infrastructure/outbound/engine/fleet/fleet.ts';
import type {
    Timer,
    Transport,
} from '../../../../app/desktop/src/infrastructure/outbound/engine/watched.ts';
import {
    homed,
    opened,
    placed,
    soon,
    unmade,
} from '../../../../app/engine/specs/whole/__setup__/homes.ts';
import type { Place } from '../../../../app/engine/specs/whole/__setup__/homes.ts';
import {
    call,
    guests,
    holding,
    ownTart,
} from '../../../../app/engine/specs/whole/__setup__/life.ts';

const timer: Timer = {
    after: (ms, then) => {
        const wait = setTimeout(then, ms);
        return () => {
            clearTimeout(wait);
        };
    },
};

function socketOf(place: Place, calls: string[]): Transport {
    return (callName, input, heard) => {
        calls.push(callName);
        const socket = connect(place.socket);
        let pending = '';
        let closed = false;
        socket.setEncoding('utf8');
        socket.on('data', (text: string) => {
            const lines = (pending + text).split('\n');
            pending = lines.pop() ?? '';
            for (const line of lines) {
                if (!closed) {
                    heard({ kind: 'line', line });
                }
            }
        });
        socket.on('close', () => {
            if (!closed) {
                heard({ kind: 'ended' });
            }
        });
        socket.write(`${JSON.stringify({ call: callName, input })}\n`);
        return () => {
            closed = true;
            socket.destroy();
        };
    };
}

const ignore = (): void => undefined;

function windowOf(place: Place, calls: string[]) {
    const transport = socketOf(place, calls);
    const listeners = new Set<(shown: boolean) => void>();
    let visible = true;
    const visibility = {
        current: () => visible,
        listen: (listener: (value: boolean) => void) => {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
    };
    const fleet = engineFleet({ timer, transport, visibility });
    const stops = [transport('engine.notices', {}, ignore), fleet.engine(ignore)];
    const documents = { listed: 0 };
    for (let i = 0; i < 3; i += 1) {
        stops.push(
            fleet.devices((read) => {
                if (read.kind === 'read') {
                    documents.listed += 1;
                }
            }),
            fleet.operations(ignore),
        );
    }
    return {
        close: () => {
            for (const stop of stops) {
                stop();
            }
        },
        listed: () => documents.listed,
        show: (value: boolean) => {
            visible = value;
            for (const listener of listeners) {
                listener(value);
            }
        },
    };
}

function counters(pid: number, runs: string) {
    const folder = `/proc/${String(pid)}`;
    const [user = 0, system = 0, childrenUser = 0, childrenSystem = 0] = readFileSync(
        join(folder, 'stat'),
        'utf8',
    )
        .split(' ')
        .slice(13, 17)
        .map(Number);
    const io = readFileSync(join(folder, 'io'), 'utf8');
    const bytes = Number(/^rchar: (?<read>\d+)/mu.exec(io)?.groups?.read);
    const children = readFileSync(runs, 'utf8').trim().split('\n').length;
    return { bytes, children, ticks: user + system, childTicks: childrenUser + childrenSystem };
}

// invariant: the measured minute excludes opening the window. Linux reports CPU time here in hundredths of a second.
async function minute(
    pid: number,
    runs: string,
    calls: string[],
    visible: boolean,
): Promise<boolean> {
    const before = counters(pid, runs);
    const start = performance.now();
    calls.length = 0;
    await Bun.sleep(60_000);
    const seconds = (performance.now() - start) / 1000;
    const after = counters(pid, runs);
    const children = after.children - before.children;
    const core = (after.ticks - before.ticks) / seconds;
    const childCore = (after.childTicks - before.childTicks) / seconds;
    const bytes = after.bytes - before.bytes;
    process.stdout.write(
        `${JSON.stringify({ visible, seconds, core, childCore, bytes, children, calls })}\n`,
    );
    return visible
        ? calls.length <= 6 && calls.length >= 2 && children >= 1 && children <= 7
        : calls.length === 0 && children <= 2;
}

async function idle(): Promise<void> {
    const place = placed();
    const runs = join(homed(), 'runs');
    ownTart(place, guests(runs));
    const base = join(place.machines, 'vms', 'base');
    mkdirSync(base, { recursive: true, mode: 0o700 });
    writeFileSync(join(base, 'config.json'), '{"os":"linux"}', { mode: 0o600 });
    const engine = opened(place.home, { PATH: '/usr/bin:/bin', SPWN_MACHINES_HYPERVISOR: 'tart' });
    if (!(await soon(async () => await holding(place, engine)))) {
        throw new Error('the engine did not answer');
    }
    const made = await call(
        place,
        '{"call":"machines.create","input":{"name":"dev","image":"base"}}',
    );
    if (!made.startsWith('{"answer"')) {
        throw new Error('the engine did not create its stopped guest');
    }
    const file = join(place.data, 'tart/tart.app/Contents/MacOS/tart');
    truncateSync(file, 73 * 1024 * 1024);
    writeFileSync(
        join(place.data, 'tart/tart.sum'),
        new Bun.CryptoHasher('sha256').update(readFileSync(file)).digest('hex'),
    );
    const calls: string[] = [];
    const window = windowOf(place, calls);
    await Bun.sleep(5000);
    const first = window.listed();
    window.show(false);
    await Bun.sleep(4000);
    const hidden = await minute(engine.pid, runs, calls, false);
    window.show(true);
    await Bun.sleep(4000);
    const resumed = window.listed();
    const visible = await minute(engine.pid, runs, calls, true);
    window.close();
    await engine.stdin.end();
    if ((await engine.exited) !== 0 || !hidden || !visible || first < 3 || resumed < first + 3) {
        throw new Error('the idle budget or a fleet read failed');
    }
}

if (process.platform !== 'linux') {
    throw new Error('the idle proof needs Linux procfs');
}
try {
    await idle();
} finally {
    await unmade();
}
