import { mkdirSync, readFileSync, rmSync, truncateSync, writeFileSync } from 'node:fs';
import { connect } from 'node:net';
import { join } from 'node:path';

import { servedOf } from '../../../../app/desktop/src/application/fleet/read.ts';
import { sealed } from '../../../../app/desktop/src/infrastructure/outbound/engine/deadline.ts';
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
    const fleet = engineFleet({ timer, transport: sealed(transport), visibility });
    const stops = [transport('engine.notices', {}, ignore), fleet.engine(ignore)];
    const documents = [0, 0, 0];
    const charts = { opened: false };
    for (let i = 0; i < 3; i += 1) {
        stops.push(
            fleet.devices((read) => {
                if (read.kind === 'read' && !read.kept) {
                    documents[i] = (documents[i] ?? 0) + 1;
                    if (!charts.opened) {
                        charts.opened = true;
                        stops.push(
                            fleet.usage('dev', 'cpu', '1h')(ignore),
                            fleet.usage('dev', 'memory', '1h')(ignore),
                        );
                    }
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
        listed: () => [...documents],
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
        ? calls.length <= 6 &&
              calls.length >= 2 &&
              calls.includes('activity.show') &&
              children >= 1 &&
              children <= 7
        : calls.length === 0 && children <= 2;
}

async function freshness(place: Place): Promise<void> {
    const calls: string[] = [];
    const fleet = engineFleet({ timer, transport: sealed(socketOf(place, calls)) });
    let name = '';
    let power = '';
    const close = fleet.devices((read) => {
        if (read.kind === 'read' && !read.kept) {
            const here = read.value.find((one) => one.local);
            const guest = servedOf(here?.machines)?.find((one) => one.id === 'dev');
            name = guest?.name ?? '';
            power = guest?.power ?? '';
        }
    });
    try {
        if (!(await soon(() => name === 'dev' && power === 'stopped'))) {
            throw new Error('missing stopped guest');
        }
        await Bun.sleep(33_000);
        const edited = await call(
            place,
            '{"call":"machines.edit","input":{"machine":"dev","name":"Renamed"}}',
        );
        if (!edited.startsWith('{"answer"')) {
            throw new Error('the other client could not rename the guest');
        }
        const start = performance.now();
        const renamed = await soon(() => name === 'Renamed');
        const client = performance.now() - start;
        if (renamed) {
            await Bun.sleep(33_000);
        }
        const mark = join(place.machines, 'vms', 'dev', 'running');
        writeFileSync(mark, '');
        const began = performance.now();
        const running = await soon(() => power === 'running');
        const tart = performance.now() - began;
        rmSync(mark);
        const ended = performance.now();
        const stopped = await soon(() => power === 'stopped');
        const stop = performance.now() - ended;
        const watches = calls.filter((one) => one === 'machines.watch').length;
        process.stdout.write(
            `${JSON.stringify({ client, renamed, tart, running, stop, stopped, watches })}\n`,
        );
        if (
            !renamed ||
            client > 1500 ||
            !running ||
            tart > 5000 ||
            !stopped ||
            stop > 5000 ||
            watches !== 1
        ) {
            throw new Error('the quiet watch missed a fleet change');
        }
    } finally {
        close();
    }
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
    if (process.argv.includes('--fresh')) {
        try {
            await freshness(place);
        } finally {
            await engine.stdin.end();
            await engine.exited;
        }
        return;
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
    if (
        (await engine.exited) !== 0 ||
        !hidden ||
        !visible ||
        first.some((n, i) => n === 0 || (resumed[i] ?? 0) <= n)
    ) {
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
