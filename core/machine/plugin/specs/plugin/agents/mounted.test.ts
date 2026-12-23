import { settled } from '@spwn/test/double';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { placesSkill, unplacesSkill } from '../../../internal/domain/agented.ts';
import {
    claude,
    local,
    loreOfClaude,
    owner,
    place,
    ran,
    roots,
    skill,
    world,
} from '../__setup__/shell.ts';

describe('mounted', () => {
    afterEach(settled);

    afterAll(() => {
        for (const root of roots.splice(0)) {
            rmSync(root, { force: true, recursive: true });
        }
    });

    test('a skill with something mounted in its folder is neither placed again nor taken back', () => {
        // Given - a skill Spwn placed, and a list of mounts with one in its folder
        const at = world();
        const dest = join(at.home, '.claude', 'skills', 'lore');
        const placed = place(at, 'lore', at.commit);
        const list = join(at.root, 'mounts');
        const line = `30 22 0:21 /mine ${dest}/mnt rw - ext4 /dev/sda1 rw\n`;
        const words = (step: readonly string[]) =>
            step.map((word) => word.replaceAll('/proc/self/mountinfo', () => list));
        const one = skill('lore', at.commit);
        const again = words(local(placesSkill(owner, claude, one.skill, one.from), at.url));
        const back = words(unplacesSkill(owner.plugin, loreOfClaude).run());
        writeFileSync(join(dest, 'mine'), 'mine');
        writeFileSync(list, line);

        // When - it is placed again and taken back, then taken back as it was placed with nothing mounted in it
        const refused = [ran(at.home, again), ran(at.home, back)];
        const kept = existsSync(join(dest, 'mine'));
        rmSync(join(dest, 'mine'));
        writeFileSync(list, line.replace(`${dest}/mnt`, '/elsewhere'));
        const taken = ran(at.home, back);

        // Then - the first two are refused with every file there, and the last one takes it
        expect([placed, refused, kept]).toStrictEqual([0, [1, 1], true]);
        expect([taken, existsSync(dest)]).toStrictEqual([0, false]);
    });
});
