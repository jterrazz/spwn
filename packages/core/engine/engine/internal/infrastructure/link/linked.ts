import type { Handler } from '../../../../../kernel/call/call.ts';
import type { Build, Description } from '../../../../../kernel/channel/channel.ts';
import type { Connection } from '../../../../../kernel/command/lines.ts';
import { app, clean, preferences } from '../../../../../kernel/configuration/place.ts';
import type { Context } from '../../../../../kernel/confirmation/context.ts';
import { hold } from '../../../../../kernel/secret/value.ts';
import type { Device } from '../../../../device/composition.ts';
import type { Findings } from '../../../../findings/composition.ts';
import { compose as composeLink, overSSH } from '../../../../link/composition.ts';
import type { Link, Trusting } from '../../../../link/composition.ts';
import type { Runner } from '../../../../system/contract/local.ts';
import { doorsOf } from '../../application/doors.ts';
import type { Doors } from '../../application/doors.ts';
import type { Home } from '../../application/installed.ts';
import type { Pinned } from '../../application/machinery.ts';

// value: the link of this Mac as the engine holds it: its ssh agent over one connection, which signs by what it is
// handed, and by the host keys of the machines otherwise, and its one join.
export type Linked = {
    readonly agent: (
        context: Context,
        connection: Connection,
        trusting?: Trusting,
    ) => Promise<void>;
    readonly link: (
        build: Build,
        channels: readonly Description[],
        program: readonly Handler[],
    ) => Link;
};

// invariant: the link of this Mac is joined once, on the program it is handed: a second join is refused, and that one
// link is the one whose far Macs report their needs here. It and its ssh agent hold the device key and the book the
// devices hold, and the needs are told what a device tried. The agent is served by that one link alone, and asks the
// machines whether a host key is pinned; before the link is joined it answers nothing, and the connection is let go
// unread.
export function linked(
    devices: Device,
    needs: Findings,
    held: { readonly joined: (link: Link) => void; readonly pinned: Pinned },
): Linked {
    let one: Link | undefined;
    return {
        agent: async (context, connection, trusting) => {
            await one?.agent(context, connection, trusting ?? { pinned: held.pinned });
        },
        link: (build, described, answered) => {
            if (one !== undefined) {
                throw new TypeError('the link of this Mac is joined once');
            }
            one = composeLink({
                build,
                calls: devices.door(answered),
                channels: described,
                named: devices.named,
                own: devices.own,
                proves: devices.proves,
                recognize: devices.recognize,
                sign: devices.sign,
                tried: needs.tried,
            });
            held.joined(one);
            return one;
        },
    };
}

export function outbound(
    world: {
        readonly home?: Home;
        readonly programs?: Runner;
        readonly devices?: Doors;
    },
    preferenceTarget: (
        files: Home['files'],
        path: string,
    ) => (context: Context) => Promise<unknown>,
) {
    const { home, programs } = world;
    const doors = doorsOf(world.devices);
    if (home === undefined || !clean(home.path) || programs === undefined) {
        return doors;
    }
    const env = ['PATH=/usr/bin:/bin', `HOME=${home.path}`];
    return {
        ...doors,
        target: preferenceTarget(home.files, preferences()),
        connect: overSSH(
            app,
            async (context, args, input) =>
                await programs.run(context, {
                    program: '/usr/bin/ssh',
                    args,
                    env,
                    input: hold('build', input),
                    most: 4096,
                }),
        ),
    };
}
