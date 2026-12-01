import { said, unproven } from '../../program.ts';
import type { Model, Respond, State } from '../../program.ts';

function linux(
    state: State,
    print: (state: State) => string,
): readonly [ReturnType<typeof said>, State] {
    return [state.hardware.kernel === 'Linux' ? said({ stdout: print(state) }) : unproven, state];
}

const load: Respond = (state) =>
    linux(
        state,
        ({ hardware }) => `${hardware.load.map((each) => each.toFixed(2)).join(' ')} 1/100 1000\n`,
    );

const memory: Respond = (state) => {
    const { available, total } = state.hardware.memory;
    if (total < 1) {
        return [unproven, state];
    }
    const line = (key: string, bytes: number): string =>
        `${`${key}:`.padEnd(16)}${String(Math.trunc(bytes / 1024)).padStart(8)} kB\n`;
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

// value: `cat` of the four files of a Linux kernel a meter reads, as far as a case has said what they hold: the load,
// its three averages then the tasks that run of all of them and the last process started, which the state does not
// hold and which are written one of a hundred and 1000; the memory, its first three lines, all of it, what is free and
// what the system could hand a program, in kibibytes; the disks, a loop device that wrote nothing, then one disk and
// its one partition, each having written in sectors of 512 bytes what the state reports written; and the network, its
// two lines of head, the loopback, then one interface whose bytes received are what the state reports. Every other
// count is a constant the state does not hold. A kernel that is not Linux has no such file, which no case has said, so
// it is unproven. It reads nothing of a machine.
export function model(): Model {
    return {
        claims: [
            { answer: load, shape: '/proc/loadavg' },
            { answer: memory, shape: '/proc/meminfo' },
            { answer: disks, shape: '/proc/diskstats' },
            { answer: network, shape: '/proc/net/dev' },
        ],
        program: 'cat',
    };
}
