import { settled } from '@spwn/test/double';
import { mountedAt, readingMounts } from '@spwn/test/mounted';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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
} from '../../../__tests__/plugin/shell.ts';
import { placesSkill, unplacesSkill } from '../../../internal/domain/agented.ts';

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
        const words = (step: readonly string[]) => step.map((word) => readingMounts(word, list));
        const one = skill('lore', at.commit);
        const again = words(local(placesSkill(owner, claude, one.skill, one.from), at.url));
        const back = words(unplacesSkill(owner.plugin, loreOfClaude).run());
        writeFileSync(join(dest, 'mine'), 'mine');
        writeFileSync(list, mountedAt(`${dest}/mnt`));

        // When - it is placed again and taken back, then taken back as it was placed with nothing mounted in it
        const refused = [ran(at.home, again), ran(at.home, back)];
        const kept = existsSync(join(dest, 'mine'));
        rmSync(join(dest, 'mine'));
        writeFileSync(list, mountedAt('/elsewhere'));
        const taken = ran(at.home, back);

        // Then - the first two are refused with every file there, and the last one takes it
        expect([placed, refused, kept]).toStrictEqual([0, [1, 1], true]);
        expect([taken, existsSync(dest)]).toStrictEqual([0, false]);
    });
});
