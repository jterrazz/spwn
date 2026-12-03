import type { Handler } from '../../../../kernel/call/call.ts';
import type { Build, Description } from '../../../../kernel/channel/channel.ts';
import type { Connection } from '../../../../kernel/command/lines.ts';
import type { Context } from '../../../../kernel/confirmation/context.ts';
import type { Device } from '../../../device/composition.ts';
import type { Findings } from '../../../findings/composition.ts';
import { compose as composeLink } from '../../../link/composition.ts';
import type { Link } from '../../../link/composition.ts';

// value: the link of this Mac, joined once the program knows every call it answers and their channels, and the ssh
// agent the owner's own ssh signs a login to a machine of this Mac through.
export type Linked = {
    readonly agent: (context: Context, connection: Connection) => Promise<void>;
    readonly link: (
        build: Build,
        channels: readonly Description[],
        program: readonly Handler[],
    ) => Link;
};

// value: whether a host key is the one pinned for a machine of this Mac: none is while no space hands the machines.
async function unpinned(): Promise<boolean> {
    return await Promise.resolve(false);
}

// value: the link of this Mac and its ssh agent, over the device key and the book the devices hold, and the needs that
// are told what a device tried.
export function linked(devices: Device, needs: Findings): Linked {
    return {
        agent: async (context, connection) => {
            await composeLink({
                build: { commit: '', version: '' },
                calls: [],
                channels: [],
                own: devices.own,
                recognize: devices.recognize,
                sign: devices.sign,
            }).agent(context, connection, unpinned);
        },
        link: (build, described, answered) =>
            composeLink({
                build,
                calls: devices.door(answered),
                channels: described,
                named: devices.named,
                own: devices.own,
                proves: devices.proves,
                recognize: devices.recognize,
                sign: devices.sign,
                tried: needs.tried,
            }),
    };
}
