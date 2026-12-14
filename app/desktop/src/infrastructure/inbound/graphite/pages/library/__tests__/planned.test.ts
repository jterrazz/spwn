import { describe, expect, test } from 'vitest';

import { NB } from '../../../../../../application/fleet/said.ts';
import { FIXED_NOW, fresh, instantsAt } from '../../../../../outbound/fixture/state.ts';
import { devicesOf, libraryOf } from '../../../../../outbound/fixture/world.ts';
import { planOf, yamlOf } from '../planned.ts';

const LIBRARY = libraryOf('drawn');
const DEVICES = devicesOf(fresh(false), 'drawn', instantsAt(FIXED_NOW));
const entry = (id: string) => {
    const found = LIBRARY.find((one) => one.id === id);
    if (found === undefined) {
        throw new Error(`no ${id}`);
    }
    return found;
};

describe('planned', () => {
    test('its plan is three lines: what it creates, what it installs, the checks that start', () => {
        // Given - the developer's job on the Mac mini
        const device = DEVICES.find((one) => one.id === 'mac-mini');
        const plan = device === undefined ? undefined : planOf(entry('webdev'), device, 'fixture');

        // Then - the demo's words
        expect(plan?.map((line) => line.title)).toStrictEqual([
            `Creates a Linux machine, 16${NB}GB, on Mac mini`,
            'Installs 7 programs',
            '16 checks start',
        ]);
        expect(plan?.[0]?.items).toStrictEqual([
            'From the ubuntu-24.04 system image',
            `120${NB}GB disk`,
            'Kept',
        ]);
    });

    test('its YAML names each setting on its own line, with where the owner fixes it', () => {
        // Given - the video editor's job, a macOS one
        const yaml = yamlOf(entry('video'), 'machine', 'fixture') ?? '';

        // Then - the head, the image and a check with its resolution
        expect(yaml.split('\n').slice(0, 7)).toStrictEqual([
            'machinefile:',
            "  title: Video editor's computer",
            '  icon: film',
            '  tags: [Video, macos, resolve, ffmpeg]',
            "extends: '@spwn/base'",
            'image: macos-tahoe-base',
            'memory: 16GB',
        ]);
        expect(yaml).toContain(
            '  filevault: { run: "fdesetup status", expect: "On", resolution: "System Settings › Privacy & Security › FileVault" }',
        );
    });
});
