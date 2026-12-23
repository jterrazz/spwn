import { defineModel } from '../../define.ts';
import { refused, said } from '../../program.ts';
import type { Condition, Disk, Respond } from '../../program.ts';
import { volumes } from '../../states.ts';

type Volume = keyof ReturnType<typeof volumes.initial>;

function shown(state: Condition, volume: Volume, on: string, disk: Disk): string {
    const { device, free } = state.read(volumes)[volume];
    const size = Math.trunc(disk.size / 1024);
    const used = Math.trunc(disk.used / 1024);
    const left = free > 0 ? Math.trunc(free / 1024) : size - used;
    const share = `${Math.trunc((used * 100 + used + left - 1) / (used + left))}%`;
    if (state.hardware.kernel === 'Darwin') {
        const wide = Math.max(device.length, 'Filesystem'.length);
        return (
            `${'Filesystem'.padEnd(wide)} ${'1024-blocks'.padStart(11)} ${'Used'.padStart(8)} ${'Available'.padStart(9)} Capacity  Mounted on\n` +
            `${device.padEnd(wide)} ${String(size).padStart(11)} ${String(used).padStart(8)} ${String(left).padStart(9)} ${share.padStart(6)}    ${on}\n`
        );
    }
    // value: each column of the GNU line is as wide as its heading or its number, the wider, and no less than five.
    const wide = Math.max(String(used).length, 5);
    return (
        `${'Filesystem'.padEnd(Math.max(device.length, 14))} 1024-blocks ${'Used'.padStart(wide)} Available Capacity Mounted on\n` +
        `${device.padEnd(14)} ${String(size).padStart(11)} ${String(used).padStart(wide)} ${String(left).padStart(9)} ${share.padStart(8)} ${on}\n`
    );
}

function mounted(volume: Volume, on: string): Respond {
    return (state) => {
        const disk = state.hardware[volume];
        return disk.size < 1
            ? [refused, state]
            : [said({ stdout: shown(state, volume, on, disk) }), state];
    };
}

export const program = defineModel({
    scenarios: [
        { respond: mounted('root', '/'), shape: '-Pk /' },
        { respond: mounted('data', '/System/Volumes/Data'), shape: '-Pk /System/Volumes/Data' },
    ],
    description:
        "`df -Pk` of a folder a disk is mounted on, in the portable form: its head, then one line of the disk in kibibytes, its size, what is used, what is left and the share used, as the state reports it: `/`, the disk the root folder is on, and `/System/Volumes/Data`, the volume a Mac keeps its data on. On Ubuntu the line is the GNU one and each column is as wide as its heading or its number; on a Mac the columns are its own, each as wide as its heading, and what is left is the volume container's. On both, the device and what is left are the ones the state names, what is left the size less what is used when it names none, and the share is the used part of what is used and left, rounded up. A state that reports no such disk is refused. It reads nothing of a machine.",
    program: 'df',
});
