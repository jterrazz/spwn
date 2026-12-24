import type { Call } from './model.ts';
import { serviceName } from './said.ts';
import type { Said, View } from './viewed.ts';
import { plain, seatName, text } from './viewed.ts';

const extensionName = (view: View, id: string): string =>
    view.extensions?.find((one) => one.id === id)?.name ?? id;

const UNFETCHED = 'Some programs keep data in .cache that they cannot fetch again.';

// value: a free of what a machine's tools rebuild, the one a need read on this Mac carries, or of the fetched images
// value: nothing uses.
// invariant: This Mac empties one folder, whose name its owner types.
export function emptied(call: Call, view: View): Said {
    const machine = text(call, 'device');
    const folder = text(call, 'folder');
    const words = { title: `Free space on ${seatName(view, machine)}?`, verb: 'Free space' };
    if (folder === 'images') {
        return plain(machine, {
            ...words,
            body: 'The fetched images nothing uses any more are deleted. One is fetched again when a System image needs it.',
        });
    }
    return folder === ''
        ? plain(machine, {
              ...words,
              body: `Its caches are emptied. ${UNFETCHED}`,
          })
        : plain(
              machine,
              {
                  ...words,
                  body: `Everything in ${folder} is deleted. ${UNFETCHED} Close what uses it first.`,
              },
              { danger: true, typed: folder },
          );
}

// value: a folder its tool left behind, copied to where the tool keeps it now.
export function moved(call: Call, view: View): Said {
    const [machine, plugin] = [text(call, 'on'), text(call, 'plugin')];
    return plain(
        machine,
        {
            body: 'Each file is copied and checked before the old folder goes.',
            title: `Move what ${plugin} left on ${seatName(view, machine)}?`,
            verb: 'Move',
        },
        { typed: plugin },
    );
}

export function signedOut(call: Call, view: View): Said {
    const machine = seatName(view, text(call, 'on'));
    const service = serviceName(text(call, 'account'), call.windowService);
    return plain(text(call, 'on'), {
        body: `${machine} stays signed out until you sign in again.`,
        title: `Sign ${machine} out of ${service}?`,
        verb: 'Sign out',
    });
}

export function unshared(call: Call, view: View): Said {
    const [machine, port] = [text(call, 'on'), text(call, 'port')];
    return plain(machine, {
        body: 'Its link stops working. The program keeps running.',
        title: `Stop sharing port ${port} of ${seatName(view, machine)}?`,
        verb: 'Stop sharing',
    });
}

export function forgottenJob(call: Call, view: View): Said {
    const [machine, label] = [text(call, 'on'), text(call, 'label')];
    return plain(
        machine,
        {
            body: 'It stops now and never starts by itself again.',
            title: `Remove this job from ${seatName(view, machine)}?`,
            verb: 'Remove',
        },
        { danger: true, typed: label },
    );
}

// value: an extension turned on or off for one machine, or its own choice there taken back.
export function turned(call: Call, view: View, to: 'off' | 'on' | 'unset'): Said {
    const machine = text(call, 'on');
    const [name, on] = [extensionName(view, text(call, 'extension')), seatName(view, machine)];
    return plain(
        machine,
        {
            off: {
                body: 'It stops there. Nothing it holds is deleted.',
                title: `Turn ${name} off for ${on}?`,
                verb: 'Turn off',
            },
            on: {
                body: 'It starts working there again.',
                title: `Turn ${name} on for ${on}?`,
                verb: 'Turn on',
            },
            unset: {
                body: `Your choice for ${on} is removed.`,
                title: `Go back to the usual choice for ${name} on ${on}?`,
                verb: 'Go back',
            },
        }[to],
    );
}
