import type { System } from '@spwn/core/engine/extensiontest';
import { systemOf } from '@spwn/core/engine/extensiontest/systems';
import { defineSystem, macos, ubuntu } from '@spwn/test/double';
import type { SystemDefinition } from '@spwn/test/double';

export const npm = '.npm/_cacache';
export const xcode = 'Library/Developer/Xcode/DerivedData';

// value: the two systems a machine of the proofs runs on, as the package defines them.
export const definitions: readonly SystemDefinition[] = [ubuntu, macos];

export function homeOf(definition: SystemDefinition): string {
    return definition.ground.home ?? '';
}

// value: a system whose home keeps an npm cache of 3 MB and Xcode's derived data, which its user cannot read.
export function cached(definition: SystemDefinition): SystemDefinition {
    const home = homeOf(definition);
    return defineSystem({
        ...definition,
        ground: {
            ...definition.ground,
            files: {
                [`${home}/${npm}/index-v5/aa`]: 'n'.repeat(3 * 1024 * 1024 - 8 * 1024),
                [`${home}/${xcode}/App/Build/x`]: 'x',
            },
            modes: { ...definition.ground.modes, [`${home}/${xcode}`]: 0 },
        },
    });
}

// value: a system whose commands start at the root of its disk, not in its home.
export function elsewhere(definition: SystemDefinition): SystemDefinition {
    return defineSystem({ ...definition, ground: { ...definition.ground, workdir: '/' } });
}

// value: a system with no `printenv`, so its home is never named.
export function mute(definition: SystemDefinition): SystemDefinition {
    return defineSystem({
        ...definition,
        programs: definition.programs.filter((program) => program !== 'printenv'),
    });
}

// value: a system whose disk of 10 GiB holds 9,500 MiB, so 740 MB of it is free.
export function full(definition: SystemDefinition): SystemDefinition {
    const { hardware } = definition.ground;
    if (hardware === undefined) {
        throw new Error(`${definition.name} reports no hardware`);
    }
    return defineSystem({
        ...definition,
        ground: {
            ...definition.ground,
            hardware: {
                ...hardware,
                root: { size: 10 * 1024 * 1024 * 1024, used: 9500 * 1024 * 1024 },
            },
        },
    });
}

export function bootable(definition: SystemDefinition): System {
    return systemOf(definition);
}

// value: the system a machine of that definition says it is, as the engine reads its facts: `macos` for Darwin's
// kernel, `linux` for Linux's, none for any other.
export function saying(definition: SystemDefinition): string {
    const kernel = definition.ground.hardware?.kernel ?? '';
    if (kernel === 'Darwin') {
        return 'macos';
    }
    return kernel === 'Linux' ? 'linux' : '';
}
