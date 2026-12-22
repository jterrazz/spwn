import { stale } from './declared.ts';
import type { Declared, DeclaredRule, Program } from './declared.ts';

const file = 'specs/architecture/__setup__/declared/planned.ts';

// value: the calls that change something and answer no plan, each with why its command, or the sentence it asks its
// word with, already says all a plan would; `owed` opens the reason of one whose plan is still to be written.
export const unplanned: Readonly<Record<string, string>> = {
    'accounts.sign-in':
        'it opens the page of the provider and waits for its code: the person does each step, and stops before any by leaving it',
    'accounts.sign-out': 'owed: the files and the keychain items it takes away',
    'automations.remove': 'owed: the job it stops and the file it deletes',
    'awake.keep': 'one switch with a term the command writes, which ends by itself',
    'awake.off': 'one switch, given back by `awake keep`',
    'devices.forget': 'owed: the way out or the access it takes away, by the lot of the devices',
    'devices.link':
        'owed: what it writes here and asks of the other Mac, by the lot of the devices',
    'devices.pair': 'owed: the access it gives, by the lot of the devices',
    'engine.beat':
        'the clock asks it, and no person: each job it runs is foretold by the call of its own part',
    'engine.open': 'it opens the app, which the person sees, and changes no machine',
    'engine.use':
        'it names the machine of later commands for one terminal; the next command says the machine it acts on, and `use -` goes back',
    'images.build': 'owed: the image it makes, the base it starts from and the files it reads',
    'images.delete': 'owed: the image it deletes, its size and the machines made from it',
    'images.update': 'owed: the images it fetches or builds, and those already at their digest',
    'library.copy':
        'it writes one new file of the person, whose path it answers, and refuses a name already taken',
    'library.new':
        'it writes one new file of the person, whose path it answers, and refuses a name already taken',
    'machinefile.apply': 'owed: `machinefile plan` shows it, and `--plan` is to answer the same',
    'machinefile.unfollow':
        'it forgets the name of one file and removes nothing: its sentence says the machine and that nothing goes',
    'machinefile.update': 'owed: the items it moves, each with its two versions',
    'machines.cp': 'owed: the files it copies and what it replaces',
    'machines.exec': 'it runs the very words the person wrote, whose effect Spwn cannot know',
    'machines.keep': 'one switch: the machine it names is no throwaway any more',
    'machines.rebuild': 'it is refused whatever it is asked, and changes nothing',
    'machines.ssh': 'it opens a session in which the person does each thing',
    'machines.wake': 'it sends one packet to the Mac it names, and writes nothing',
    'operations.cancel':
        'its sentence says the operation it stops; what the operation had left to do is in its own steps',
    'permissions.tell': 'the window asks it, and no person: it keeps what macOS said',
    'plugins.import':
        'it writes a draft in a folder the person names, applies nothing, and refuses a folder that holds one',
    'plugins.install': 'owed: `plugins plan` shows it, and `--plan` is to answer the same',
    'plugins.move': 'owed: the copy it removes and the one it installs',
    'plugins.remove': 'owed: the steps that take each plugin away, and the files that stay',
    'plugins.update': 'owed: the plugins it moves, each with its two versions',
    'ports.declare':
        'it lists a route something else opened, opens none, and `undeclare` takes it back',
    'ports.https': 'owed: the links it changes',
    'ports.share': 'owed: who reaches the port, and by which link',
    'ports.undeclare': 'it takes one line off a list and closes nothing',
    'ports.unshare': 'owed: the links it closes',
    'preferences.edit': 'it opens the editor of the person on their own file, and writes nothing',
    'rules.choose': 'one rule at the value the command writes',
    'rules.disable': 'one switch, and its sentence says what the rule no longer does',
    'rules.enable': 'one switch, and its sentence says what the rule will do',
    'servers.disable': 'one switch: the machine keeps running, and nothing is deleted',
    'servers.enable': 'owed: what starts with the Mac, and what is watched',
    'settings.refresh': 'owed: the level it applies and the one there',
    'settings.set': 'owed: the value there, the value written and what restarts',
    'settings.unset': 'owed: the value it gives back',
    'sources.add':
        'the command writes the name and the address it follows, and `sources remove` takes it back',
    'sources.remove':
        'its sentence names the source; nothing is deleted, and `sources add` follows it again',
    'sources.update': 'owed: the files that would change, each as added, changed or gone',
    'storage.erase': 'owed: the folders it erases and their size',
    'storage.free': 'owed: what it frees, by its size',
    'storage.move': 'owed: the folder it moves and where',
    'upkeep.set': 'one hour, which the command writes',
};

function silent(call: Declared): boolean {
    return call.mark === 'acts' || call.mark === 'confirm';
}

// invariant: a call that changes something answers its plan, or its reason is written in `unplanned`; a reason names a
// call that still answers none.
function planned(program: Program): readonly string[] {
    return [
        ...program.calls
            .filter((call) => silent(call) && !(call.name in program.unplanned))
            .map(
                (call) =>
                    `${call.at}: the call \`${call.name}\` changes something and answers no plan: mark it plans and bind it with its plan, or write why its command says enough in \`unplanned\``,
            ),
        ...stale(
            { file, names: program.unplanned },
            program.calls,
            silent,
            'call that changes something with no plan',
        ),
    ];
}

export const plannedRule: DeclaredRule = {
    check: planned,
    id: 'W-05',
    name: 'a call that changes something says first what it would do',
    protects:
        'a person who writes `--plan` is answered what the command would do before it does it; a call that answers none has its reason written, so none is left out unseen',
};
