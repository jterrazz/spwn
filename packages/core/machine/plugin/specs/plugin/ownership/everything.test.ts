import { settled } from '@spwn/test/double';

import { updatesOf } from '../../../../../extension/filed.ts';
import { strict } from '../../../../../extension/strict.ts';
import { withheld } from '../../../../../kernel/confirmation/confirmation.ts';
import {
    background,
    recordedOutput,
    recording,
} from '../../../../../kernel/confirmation/context.ts';
import { wire } from '../../../../../kernel/schema/schema.ts';
import { installing, updating } from '../../../__tests__/plugin/asked.ts';
import { following, inWorld } from '../../../__tests__/plugin/store.ts';
import { changed } from '../../../contract/documents.ts';

const say = '@fleet/say';
const tell = '@fleet/tell';

const texts = wire.list(wire.text());
const foretold = wire.document('', {
    seen: wire.sometimes(wire.text()),
    steps: texts,
    writes: wire.sometimes(texts),
});

// value: an update of everything, asked for its plan alone.
const planned = ['plugins', 'update', '--on', 'dev', '--plan'];

function manifest(name: string): string {
    return `kind: plugin\nsummary: 'A tool.'\napp:\n    install:\n        bun: ${name}\n`;
}

// value: an Ubuntu that follows a file naming two plugins of one package of Bun each, both installed by Spwn: `cowsay`,
// held at the version given, and `left-pad`, held at 0.9.0, Bun's registry at 1.0.0 for both.
async function both(version = '0.9.0') {
    const beside = new Map([
        [say, manifest('cowsay')],
        [tell, manifest('left-pad')],
    ]);
    const followed = following({ plugins: JSON.stringify([say, tell]) });
    const dev = inWorld('linux', { beside, store: true }, new Map(), followed);
    dev.held.add('bun');
    await dev.command(...installing(say));
    await dev.command(...installing(tell));
    for (const [key, row] of await dev.shelf.rows(background())) {
        const now = row.includes('cowsay') ? version : '0.9.0';
        dev.shelf.lay(key, row.replace('"version":"1.0.0"', `"version":"${now}"`));
    }
    dev.ran.splice(0);
    const edit = (more = 'permissions: [full-disk-access]\n') => {
        beside.set(say, `${manifest('cowsay')}${more}`);
    };
    return { dev, edit };
}

// value: each command that changed a package of Bun.
function acts(dev: Awaited<ReturnType<typeof both>>['dev']): readonly string[] {
    return dev.ran.filter((line) => /^bun (?:add|remove|update) /u.test(line));
}

const edited = `${say}: its file changed since its install, so this update leaves it. Read what it runs now with \`spwn-next plugins show ${say} --on dev\`, then run \`spwn-next plugins install ${say} --on dev --confirm ${say}\``;
const silent = `${say}, ${tell}: Bun could not read cowsay from its registry; the same for left-pad; left as they are`;

// invariant: an update that names no plugin moves all it can, and says what it leaves.
describe('everything', () => {
    afterEach(settled);

    // invariant: one edited plugin never holds back the others: it is left, and said with what to do.
    test('leaves the plugin whose file was edited, and moves the others', async () => {
        // Given - two plugins behind their registry, the file of one edited
        const { dev, edit } = await both();
        edit();

        // When - everything is planned, then updated
        const plan = await dev.command(...planned);
        const [exit, said] = await dev.command(...updating());

        // Then - the plan and the update name it, and the other moved
        expect([plan[0], exit]).toStrictEqual([0, 0]);
        expect(strict(plan[1], foretold).steps).toContain(edited);
        expect(strict(said, changed).notices).toStrictEqual([edited]);
        expect(acts(dev)).toStrictEqual(['bun add -g left-pad@1.0.0']);
    });

    test('still refuses an edited plugin that is named', async () => {
        // Given - the same machine
        const { dev, edit } = await both();
        edit();

        // When - both are updated by their names
        const refused = await dev.command(...updating(say, tell));

        // Then - it is refused, and nothing ran
        expect(refused).toStrictEqual([2, '', `plugins.source-changed: ${say}`]);
        expect(acts(dev)).toStrictEqual([]);
    });

    test('has no step for a package already at the version of its manager', async () => {
        // Given - one plugin already at its registry's version, the other behind
        const { dev } = await both('1.0.0');

        // When - everything is planned, then updated, twice
        const [, plan] = await dev.command(...planned);
        await dev.command(...updating());
        const [exit, again] = await dev.command(...updating());

        // Then - only the one behind is named and moved, and the second update has nothing to do or to say
        expect(strict(plan, foretold).steps.join('\n')).not.toContain('cowsay');
        expect(acts(dev)).toStrictEqual(['bun add -g left-pad@1.0.0']);
        expect([exit, strict(again, changed)]).toStrictEqual([0, { machine: 'dev', steps: [] }]);
    });

    test('says once that a manager does not answer, whatever the number of its plugins', async () => {
        // Given - two plugins of Bun, and no network
        const { dev } = await both();
        dev.held.add('bun-offline');

        // When - everything is updated
        const [exit, said] = await dev.command(...updating());

        // Then - one sentence names both, and nothing ran
        expect([exit, strict(said, changed).notices]).toStrictEqual([0, [silent]]);
        expect(acts(dev)).toStrictEqual([]);
    });

    // invariant: words run nothing, so they never keep a plugin from its night.
    test('a night updates a plugin whose title alone changed', async () => {
        // Given - two plugins behind their registry, one of them given a title since its install
        const { dev, edit } = await both();
        edit('title: Say\n');
        const moves = (dev.part.keys ?? []).find((one) => one.name === 'plugins');

        // When - a night plans
        const plan = await (moves && updatesOf(moves))?.(withheld(background()), dev);

        // Then - both are moved, and nothing is left to say
        expect([plan?.steps.length, plan?.notices]).toStrictEqual([2, undefined]);
    });

    // invariant: what a night could not read is in its journal: nobody reads its plan.
    test('a night keeps in its journal the manager that did not answer, once', async () => {
        // Given - the same machine, and a night the journal records
        const { dev } = await both();
        dev.held.add('bun-offline');
        const night = recording(withheld(background()), 'plugins.update');
        const moves = (dev.part.keys ?? []).find((one) => one.name === 'plugins');

        // When - it plans
        const plan = await (moves && updatesOf(moves))?.(night, dev);

        // Then - it has nothing to run, and its journal holds the sentence of the plan
        expect([plan?.steps, plan?.notices]).toStrictEqual([[], [silent]]);
        expect(recordedOutput(night).split(silent)).toHaveLength(2);
    });
});
