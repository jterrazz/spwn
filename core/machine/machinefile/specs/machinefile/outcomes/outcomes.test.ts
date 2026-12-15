import { settled } from '@spwn/test/double';

import { conformances } from '../../../../../engine/specs/extensiontest/__setup__/conforms.ts';
import { compose } from '../../../composition.ts';
import * as declared from '../../../contract/machinefile.ts';
import {
    asked,
    badFile,
    done,
    groundOf,
    hello,
    loop,
    moved,
    no,
    noFile,
    refusedKey,
    split,
    unknownKey,
    unprovenOf,
    unreadable,
    unreadables,
} from '../__setup__/outcomes.ts';
import type { Outcome } from '../__setup__/outcomes.ts';
import {
    admin,
    argvs,
    digest,
    greeting,
    machineOf,
    named,
    projectOf,
    refusedOf,
    rooted,
    shownDigest,
    updateDigest,
} from '../__setup__/proofs.ts';
import { Held } from '../__setup__/root.adapter.ts';

const rootRefused = 'machinefile.root-refused: dev: system.root-refused: the owner';
const rootKept = 'machinefile.root-kept: dev: system.root-kept: /usr/bin/sudo';
const unsupervised = 'machinefile.root-unsupervised: moss: system.root-unsupervised: apt-get';

// value: the outcomes only two acts at once reach, which one command at a time cannot ask: `acting.test.ts` proves
// them.
const concurrent = [
    'machinefile.apply machinefile.applying',
    'machinefile.update machinefile.applying',
];

function withYes(outcome: Outcome): Outcome {
    const [call, proved, args, exit, answered, refused] = outcome;
    return [call, proved, [...args, '--yes'], exit, answered, refused];
}

function asking(program: string): string[] {
    return [
        `admin: install ${program} as root (apt-get install ${program})`,
        `admin: hold ${program} as root (apt-mark hold ${program})`,
    ];
}

function applies(): readonly Outcome[] {
    const seen = digest('dev', 'Machinefile', hello('dev'));
    const loud = digest('dev', 'loud.yaml', {
        key: 'greeting',
        does: 'say shout to dev',
        run: 'say shout',
    });
    const lab = digest('lab', 'Machinefile', hello('lab'));
    const git = digest('dev', 'admin.yaml', ...rooted('git'), hello('dev'));
    const refuse = digest('dev', 'refused.yaml', ...rooted('refuse'), hello('dev'));
    const keep = digest('dev', 'kept.yaml', ...rooted('keep'));
    const loose = digest('moss', 'loose.yaml', ...rooted('loose'), hello('moss'));
    return [
        no(
            'machinefile.bad-phase',
            'apply --on dev Machinefile --phase dusk --yes',
            'machinefile.bad-phase: dusk',
        ),
        no('machinefile.waits-on-itself', 'apply --on dev loops.yaml --yes', loop, 1),
        no('machinefile.bad-extends', 'apply --on dev split.yaml --yes', split),
        no(
            'confirmation.needed',
            `apply --on dev Machinefile --seen ${seen}`,
            `confirmation.needed: the machine is changed by the plan ${seen} of Machinefile, and by nothing else`,
        ),
        no(
            'machinefile.unseen, no yes',
            'apply --on dev Machinefile',
            `machinefile.unseen: ${seen}, the plan of Machinefile on dev: greeting: say hello to dev (say hello)`,
        ),
        no(
            'machinefile.unseen',
            'apply --on dev Machinefile --yes',
            `machinefile.unseen: ${seen}, the plan of Machinefile on dev: greeting: say hello to dev (say hello)`,
        ),
        done(
            'done',
            `apply --on dev Machinefile --seen ${seen} --yes`,
            `{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to dev","output":"hello"}],"digest":"${seen}"}`,
        ),
        no(
            'machinefile.plan-changed',
            `apply --on dev loud.yaml --seen ${seen} --yes`,
            `machinefile.plan-changed: ${seen}`,
        ),
        no('machinefile.follows-none', 'apply --on dev --yes', 'machinefile.follows-none: dev'),
        ...unreadables('apply --on dev').map((one) => withYes(one)),
        no('machinefile.key-refused', 'apply --on dev wrong.yaml --yes', refusedKey),
        no(
            'machinefile.step-failed',
            `apply --on dev loud.yaml --seen ${loud} --yes`,
            'machinefile.step-failed: greeting: say shout to dev (exit 1)',
            1,
        ),
        no(
            'machinefile.follows-another',
            'apply --on lab quiet.yaml --yes',
            'machinefile.follows-another: Machinefile',
        ),
        done(
            'done, on a machine that follows the file it is given',
            `apply --on lab --seen ${lab} --yes`,
            `{"machine":"lab","file":"Machinefile","steps":[{"key":"greeting","does":"say hello to lab","output":"hello"}],"digest":"${lab}"}`,
        ),
        done(
            'done, its admin steps named',
            'plan --on dev admin.yaml',
            `{"machine":"dev","file":"admin.yaml","steps":[{"key":"admin","does":"install git as root","run":"apt-get install git","root":true},{"key":"admin","does":"hold git as root","run":"apt-mark hold git","root":true},{"key":"greeting","does":"say hello to dev","run":"say hello"}],"digest":"${git}"}`,
        ),
        done(
            'done, its two admin steps asked for once',
            `apply --on dev admin.yaml --seen ${git} --yes`,
            `{"machine":"dev","file":"admin.yaml","steps":[{"key":"admin","does":"install git as root","output":"as root"},{"key":"admin","does":"hold git as root","output":"as root"},{"key":"greeting","does":"say hello to dev","output":"hello"}],"digest":"${git}"}`,
        ),
        no(
            'machinefile.root-refused',
            `apply --on dev refused.yaml --seen ${refuse} --yes`,
            rootRefused,
        ),
        no('machinefile.root-kept', `apply --on dev kept.yaml --seen ${keep} --yes`, rootKept, 1),
        no(
            'machinefile.root-unsupervised',
            `apply --on moss loose.yaml --seen ${loose} --yes`,
            unsupervised,
            1,
        ),
    ];
}

function updates(): readonly Outcome[] {
    const move = updateDigest('dev', 'Machinefile', moved('dev', 'hello'));
    const louder = updateDigest('dev', 'loud.yaml', moved('dev', 'shout'));
    const quiet = updateDigest('dev', 'quiet.yaml');
    const refuse = updateDigest('dev', 'refused.yaml', ...rooted('refuse'), moved('dev', 'hello'));
    const keep = updateDigest('dev', 'kept.yaml', ...rooted('keep'));
    const loose = updateDigest('moss', 'loose.yaml', ...rooted('loose'), moved('moss', 'hello'));
    return [
        no(
            'confirmation.needed',
            `update --on dev Machinefile --seen ${move}`,
            `confirmation.needed: the machine is changed by the update ${move} of Machinefile, and by nothing else; the file is not written`,
        ),
        no(
            'machinefile.unseen, no yes',
            'update --on dev Machinefile',
            `machinefile.unseen: ${move}, the update of Machinefile on dev: greeting: move hello on dev (say hello)`,
        ),
        done(
            'done, with nothing that moves, no word asked',
            'update --on dev quiet.yaml',
            `{"machine":"dev","file":"quiet.yaml","steps":[],"digest":"${quiet}"}`,
        ),
        no(
            'machinefile.unseen',
            'update --on dev Machinefile --yes',
            `machinefile.unseen: ${move}, the update of Machinefile on dev: greeting: move hello on dev (say hello)`,
        ),
        done(
            'done',
            `update --on dev Machinefile --seen ${move} --yes`,
            `{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"move hello on dev","output":"hello"}],"digest":"${move}"}`,
        ),
        done(
            'done, with nothing that moves',
            `update --on dev quiet.yaml --seen ${quiet} --yes`,
            `{"machine":"dev","file":"quiet.yaml","steps":[],"digest":"${quiet}"}`,
        ),
        no(
            'machinefile.plan-changed',
            `update --on dev loud.yaml --seen ${move} --yes`,
            `machinefile.plan-changed: ${move}`,
        ),
        no(
            'machinefile.step-failed',
            `update --on dev loud.yaml --seen ${louder} --yes`,
            'machinefile.step-failed: greeting: move shout on dev (exit 1)',
            1,
        ),
        no('machinefile.follows-none', 'update --on dev --yes', 'machinefile.follows-none: dev'),
        no(
            'machinefile.follows-another',
            'update --on lab quiet.yaml --yes',
            'machinefile.follows-another: Machinefile',
        ),
        no('machinefile.no-file', 'update --on dev absent.yaml --yes', noFile),
        no('machinefile.bad-file', 'update --on dev broken.yaml --yes', badFile),
        no('machinefile.unreadable', 'update --on dev ../Machinefile --yes', unreadable),
        no('machinefile.unknown-key', 'update --on dev stranger.yaml --yes', unknownKey),
        no('machinefile.key-refused', 'update --on dev wrong.yaml --yes', refusedKey),
        no('machinefile.waits-on-itself', 'update --on dev loops.yaml --yes', loop, 1),
        no('machinefile.bad-extends', 'update --on dev split.yaml --yes', split),
        no(
            'machinefile.root-refused',
            `update --on dev refused.yaml --seen ${refuse} --yes`,
            rootRefused,
        ),
        no('machinefile.root-kept', `update --on dev kept.yaml --seen ${keep} --yes`, rootKept, 1),
        no(
            'machinefile.root-unsupervised',
            `update --on moss loose.yaml --seen ${loose} --yes`,
            unsupervised,
            1,
        ),
    ];
}

// value: the calls of the brick whose word, asked of a file with no digest, only shows what they would run: each
// declaration's own `confirm`, read for the input an apply with no `--seen` hands it.
function showing(): readonly string[] {
    const asked = { machinefile: 'Machinefile', phase: null, remove: 'false', seen: null };
    return Object.values(declared).flatMap((one: unknown) => {
        if (typeof one !== 'object' || one === null) {
            return [];
        }
        const confirm: unknown = Reflect.get(one, 'confirm');
        const action: unknown =
            typeof confirm === 'function' ? Reflect.apply(confirm, one, [asked]) : undefined;
        const shows = typeof action === 'object' && action !== null && Reflect.get(action, 'shows');
        return shows === true ? [String(Reflect.get(one, 'name'))] : [];
    });
}

describe('outcomes', () => {
    afterEach(settled);

    // invariant: every call that declares `shows` runs no step and answers `machinefile.unseen` when asked with no
    // digest, with a yes and without: what it would run is shown, never run.
    test('every call that shows what it would run runs no step and answers unseen when asked with no digest', async () => {
        // Given - the machines of the outcome tables, and the calls whose declaration shows
        const ground = await groundOf();
        const calls = showing();

        // When - each is asked of dev's Machinefile with no digest, without a yes then with one
        const told: (readonly [string, number, string])[] = [];
        for (const call of calls) {
            const verb = call.slice('machinefile.'.length);
            for (const yes of [[], ['--yes']]) {
                const [exit, , refused] = await named(ground.machines, 'dev').command(
                    'machinefile',
                    verb,
                    '--on',
                    'dev',
                    'Machinefile',
                    ...yes,
                );
                told.push([call, exit, refused.split(':')[0] ?? '']);
            }
        }

        // Then - some call shows, each answered unseen, and no step ran on dev
        expect(calls.length).toBeGreaterThan(0);
        expect(told).toStrictEqual(
            calls.flatMap((call) => [
                [call, 2, 'machinefile.unseen'],
                [call, 2, 'machinefile.unseen'],
            ]),
        );
        expect(named(ground.machines, 'dev').ran).toStrictEqual([]);
    });

    test('testEveryDeclaredOutcomeOfMachinefile: every declared outcome of the calls that change a machine, once, through the command derived from their declaration', async () => {
        // Given - the machines of the outcome tables: `dev`, `lab` following Machinefile, and `moss` whose guard is killed
        const ground = await groundOf();

        // When - each outcome of `apply` and `update` is asked of its machine, in order
        const [wrong, proven] = await asked(ground, [...applies(), ...updates()]);

        // Then - each answered exactly, every declared outcome is proven, and only the steps of the plans shown ran
        const calls = ['machinefile.apply', 'machinefile.update'];
        expect([
            wrong,
            unprovenOf(ground, new Set([...proven, ...concurrent]), calls),
        ]).toStrictEqual([[], []]);
        expect(named(ground.machines, 'dev').ran).toStrictEqual([
            'say hello',
            'say shout',
            'say hello',
            'say hello',
            'say shout',
        ]);
        expect(ground.root.asked).toStrictEqual([
            asking('git'),
            asking('refuse'),
            asking('keep'),
            asking('refuse'),
            asking('keep'),
        ]);
        expect([ground.root.ran, ground.root.ended]).toStrictEqual([
            [
                'apt-get install git',
                'apt-mark hold git',
                'apt-get install keep',
                'apt-mark hold keep',
                'apt-get install keep',
                'apt-mark hold keep',
            ],
            3,
        ]);
        const moss = named(ground.machines, 'moss');
        expect([ground.loosened.ran, ground.loosened.ended, moss.ran]).toStrictEqual([
            ['apt-get install loose', 'apt-get install loose'],
            2,
            [],
        ]);
    });

    test('testAnApplyRunsThePlanItShowedOrNothing: with no digest it shows the plan, a plan changed since is refused, the plan shown again runs', async () => {
        // Given - a machine over a project whose file says hello
        const project = await projectOf({ Machinefile: 'greeting: hello\n' });
        const dev = machineOf('dev', compose(project.files, [greeting], undefined));
        const shown = digest('dev', 'Machinefile', hello('dev'));
        const apply = ['apply', '--on', 'dev', 'Machinefile'];

        // When - an apply with no digest, then the file changes and the digest shown is given, then the new plan's
        const first = await dev.command('machinefile', ...apply, '--yes');
        project.lay('Machinefile', 'greeting: there\n');
        const changed = await dev.command('machinefile', ...apply, '--seen', shown, '--yes');
        const ranBefore = [...dev.ran];
        const again = digest('dev', 'Machinefile', {
            key: 'greeting',
            does: 'say there to dev',
            run: 'say there',
        });
        const last = await dev.command('machinefile', ...apply, '--seen', again, '--yes');

        // Then - the first runs nothing and shows the plan, the second is refused, the third runs that plan alone
        expect([first, changed, ranBefore]).toStrictEqual([
            [
                2,
                '',
                `machinefile.unseen: ${shown}, the plan of Machinefile on dev: greeting: say hello to dev (say hello)`,
            ],
            [2, '', `machinefile.plan-changed: ${shown}`],
            [],
        ]);
        expect([last, dev.ran]).toStrictEqual([
            [
                0,
                `{"machine":"dev","file":"Machinefile","steps":[{"key":"greeting","does":"say there to dev","output":"there"}],"digest":"${again}"}\n`,
                '',
            ],
            ['say there'],
        ]);
    });

    test('testADigestNamesTheWordsOfACommandNotTheLineTheyMakeUp: a plan whose one command word holds a space is not the plan of two words', async () => {
        // Given - a machine over a file that says one word with a space, whose plan was shown, then the file says two
        const project = await projectOf({ Machinefile: "argvs: ['a b']\n" });
        const dev = machineOf('dev', compose(project.files, [argvs], undefined));
        const apply = ['apply', '--on', 'dev', 'Machinefile'];
        const shown = shownDigest(refusedOf(await dev.command('machinefile', ...apply, '--yes')));
        project.lay('Machinefile', 'argvs: [a, b]\n');

        // When - the apply is given the digest of the plan of one word
        const changed = await dev.command('machinefile', ...apply, '--seen', shown, '--yes');

        // Then - it is refused as another plan and nothing ran
        expect([changed, dev.ran]).toStrictEqual([
            [2, '', `machinefile.plan-changed: ${shown}`],
            [],
        ]);
    });

    test('testAnUpdateRunsOnlyTheUpdateItShowed: the digest of an apply of the same steps is another plan', async () => {
        // Given - a machine over a file whose key plans the same steps to apply and to update, an apply's plan shown
        const project = await projectOf({ 'kept.yaml': 'admin: keep\n' });
        const root = new Held();
        const dev = machineOf('dev', compose(project.files, [admin], root.port));
        const shown = shownDigest(
            refusedOf(
                await dev.command('machinefile', 'apply', '--on', 'dev', 'kept.yaml', '--yes'),
            ),
        );

        // When - the update is given the digest of that apply
        const changed = await dev.command(
            'machinefile',
            'update',
            '--on',
            'dev',
            'kept.yaml',
            '--seen',
            shown,
            '--yes',
        );

        // Then - it is refused as another plan, no right was asked and nothing ran
        expect([changed, root.asked, root.ran, dev.ran]).toStrictEqual([
            [2, '', `machinefile.plan-changed: ${shown}`],
            [],
            [],
            [],
        ]);
    });

    test('testTheBrickConformsToTheAPI: every concept of the API says nothing against the brick', async () => {
        // Given - the brick composed over an empty project, with no key and no port
        const project = await projectOf();
        const part = compose(project.files, [], undefined);

        // When - each concept of the API is run on it
        const said: string[] = [];
        for (const [name, refusals] of conformances(part)) {
            const refused = await refusals();
            said.push(...refused.map((one) => `${name}: ${one}`));
        }

        // Then - none says anything against it
        expect(said).toStrictEqual([]);
    });
});
