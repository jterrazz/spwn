import type { Home, Machine } from '../../extension/machine.ts';
import type { Context } from '../../kernel/confirmation/context.ts';
import { notGranted } from './modes.ts';

type Reach<Given extends readonly unknown[], Answer> = (...given: Given) => Promise<Answer>;

type Holds = <Given extends readonly unknown[], Answer>(
    reach: Reach<Given, Answer>,
) => Reach<Given, Answer>;

function homeLent(home: Home, held: Holds): Home {
    const { fetched } = home;
    return {
        erase: held(home.erase),
        ...(fetched === undefined
            ? {}
            : {
                  fetched: {
                      all: held(fetched.all),
                      free: held(fetched.free),
                      list: held(fetched.list),
                  },
              }),
        holds: held(home.holds),
        identity: held(home.identity),
        make: held(home.make),
        move: held(home.move),
        read: held(home.read),
        within: held(home.within),
    };
}

// invariant: the Mac of a guest is opened once for a handler, so a handler that asks for it twice holds one machine.
function machineLent(machine: Machine, held: Holds): Machine {
    const { mac, stopped } = machine;
    let opened: Promise<Machine> | undefined;
    const opening = async (context: Context, of: NonNullable<Machine['mac']>): Promise<Machine> =>
        machineLent(await of(context), held);
    const once = async (context: Context): Promise<Machine> =>
        mac === undefined ? machine : await (opened ??= opening(context, mac));
    return {
        ...machine,
        address: held(machine.address),
        entries: held(machine.entries),
        home: held(async (context) => homeLent(await machine.home(context), held)),
        installed: held(machine.installed),
        installedEach: held(machine.installedEach),
        ...(mac === undefined ? {} : { mac: held(once) }),
        read: held(machine.read),
        readEach: held(machine.readEach),
        remove: held(machine.remove),
        run: held(machine.run),
        runGiven: held(machine.runGiven),
        ...(stopped === undefined ? {} : { stopped: held(stopped) }),
        upheld: held(machine.upheld),
    };
}

// invariant: a handle is lent for the time of one handler. Once what it was handed to has settled, it starts nothing
// more on the machine and reads nothing more of it, so no loop left running can use it: only a job comes back, at the
// `every` it declares. A program already begun goes on, and what an extension took outside Spwn can still be taken
// back: its admin plans and its histories stay open.
export async function lent<Answer>(
    extension: string,
    machine: Machine,
    use: (lent: Machine) => Promise<Answer>,
): Promise<Answer> {
    let over = false;
    const held: Holds =
        (reach) =>
        async (...given) => {
            if (over) {
                throw notGranted.of(
                    `${extension}: ${machine.name()}, asked after the handler it was given to ended`,
                );
            }
            return await reach(...given);
        };
    try {
        return await use(machineLent(machine, held));
    } finally {
        over = true;
    }
}
