import { said, unproven } from '../../program.ts';
import type { Disk, Hardware, Model, Respond } from '../../program.ts';

function mounted(device: string, on: string, disk: (hardware: Hardware) => Disk): Respond {
    return (state) => {
        const read = disk(state.hardware);
        if (read.size < 1) {
            return [unproven, state];
        }
        const size = Math.trunc(read.size / 1024);
        const used = Math.trunc(read.used / 1024);
        const share = Math.trunc((used * 100 + size - 1) / size);
        const line = `${device.padEnd(14)} ${String(size).padStart(11)} ${String(used).padStart(9)} ${String(size - used).padStart(9)} ${String(share).padStart(7)}% ${on}`;
        return [
            said({
                stdout: `Filesystem     1024-blocks      Used Available Capacity Mounted on\n${line}\n`,
            }),
            state,
        ];
    };
}

// value: `df -Pk` of a folder a disk is mounted on, in the portable form: its head, then one line of the disk in
// kibibytes, its size, what is used, what is left and the share used rounded up, as the state reports it: `/`, the
// disk the root folder is on, and `/System/Volumes/Data`, the volume a Mac keeps its data on. A state that reports no
// such disk is unproven. It reads nothing of a machine.

export function model(): Model {
    return {
        claims: [
            { answer: mounted('/dev/root', '/', (hardware) => hardware.root), shape: '-Pk /' },
            {
                answer: mounted(
                    '/dev/disk3s5',
                    '/System/Volumes/Data',
                    (hardware) => hardware.data,
                ),
                shape: '-Pk /System/Volumes/Data',
            },
        ],
        program: 'df',
    };
}
