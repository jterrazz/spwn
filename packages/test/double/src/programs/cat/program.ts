import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';
import type { Answer, Condition, Respond } from '../../program.ts';

function linux(
    state: Condition,
    print: (state: Condition) => string,
): readonly [Answer, Condition] {
    return [state.hardware.kernel === 'Linux' ? said({ stdout: print(state) }) : refused, state];
}

function line(key: string, bytes: number): string {
    return `${`${key}:`.padEnd(16)}${String(Math.trunc(bytes / 1024)).padStart(8)} kB\n`;
}

const load: Respond = (state) =>
    linux(
        state,
        ({ hardware }) => `${hardware.load.map((each) => each.toFixed(2)).join(' ')} 1/100 1000\n`,
    );

const memory: Respond = (state) => {
    const { available, total } = state.hardware.memory;
    if (total < 1) {
        return [refused, state];
    }
    return linux(
        state,
        () =>
            line('MemTotal', total) + line('MemFree', available) + line('MemAvailable', available),
    );
};

const disks: Respond = (state) =>
    linux(state, ({ hardware }) => {
        const sectors = Math.trunc(hardware.written / 512);
        return (
            '   7       0 loop0 52 0 2170 21 0 0 0 0 0 40 21 0 0 0 0 0 0\n' +
            `   8       0 vda 9000 3000 800000 4000 7000 5000 ${sectors} 9000 0 12000 13000 0 0 0 0 0 0\n` +
            `   8       1 vda1 8800 3000 790000 3900 7000 5000 ${sectors} 8900 0 11900 12800 0 0 0 0 0 0\n`
        );
    });

const network: Respond = (state) =>
    linux(
        state,
        ({ hardware }) =>
            'Inter-|   Receive                                                |  Transmit\n' +
            ' face |bytes    packets errs drop fifo frame compressed multicast|bytes    packets errs drop fifo colls carrier compressed\n' +
            '    lo:   51200     400    0    0    0     0          0         0    51200     400    0    0    0     0       0          0\n' +
            `  eth0:${hardware.received}  500000    0    0    0     0          0         0 20971520  200000    0    0    0     0       0          0\n`,
    );

export const program = defineModel({
    scenarios: [
        { respond: load, shape: '/proc/loadavg' },
        { respond: memory, shape: '/proc/meminfo' },
        { respond: disks, shape: '/proc/diskstats' },
        { respond: network, shape: '/proc/net/dev' },
    ],
    description:
        '`cat` of the four files of a Linux kernel a meter reads: the load, the head of the memory, one disk and its partition with what the state wrote, and the loopback and one interface with what it received; every other count a constant. A kernel that is not Linux has no such file, which no case has said, so it is refused.',
    program: 'cat',
});
