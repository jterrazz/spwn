import type { Spawn } from './spawning.ts';

export function gib(value: string): number {
    const factor = value.endsWith('M') ? 1 / 1024 : value.endsWith('T') ? 1024 : 1;
    return Number(value.slice(0, -1)) * factor;
}

export function blocked(
    spawn: Spawn,
    names: readonly string[],
    clash: string | undefined,
    over: boolean,
): string | undefined {
    if (clash !== undefined) {
        return `${clash} is taken. Choose a different name.`;
    }
    if (spawn.name.endsWith('-')) {
        return 'Remove the dash at the end of the name.';
    }
    if (
        names.some(
            (name) =>
                !name.trim() ||
                Array.from(name.normalize('NFC')).length > 64 ||
                /[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]/u.test(name),
        )
    ) {
        return 'Use 1 to 64 visible characters for each name.';
    }
    if (new Set(names).size !== names.length) {
        return 'Choose a shorter number for the first machine.';
    }
    return sizes(spawn, over);
}

function sizes(spawn: Spawn, over: boolean): string | undefined {
    const { image, cpus, memory, disk } = spawn.options ?? {};
    if (image !== undefined && !/^[a-zA-Z0-9][a-zA-Z0-9._-]*$/u.test(image)) {
        return 'Enter an image name without its source or path.';
    }
    if (cpus !== undefined && !/^[1-9]\d{0,5}$/u.test(cpus)) {
        return 'Use a positive whole number of CPUs.';
    }
    if ([disk, memory].some((size) => size !== undefined && !/^[1-9]\d{0,5}[MGT]$/u.test(size))) {
        return 'Write a size like 8G or 512M.';
    }
    if (disk !== undefined && !Number.isInteger(gib(disk))) {
        return 'Choose a whole number of GiB for the disk.';
    }
    return over
        ? 'There is not enough free memory. Choose a smaller size or fewer machines.'
        : undefined;
}
