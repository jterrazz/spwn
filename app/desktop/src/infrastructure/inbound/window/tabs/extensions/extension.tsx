import { Section } from '@spwn/components/graphite';
import type { ReactElement, ReactNode } from 'react';

import type { Extension } from '../../../../../application/fleet/model.ts';
import { Refusal, useRefused } from '../../parts/refused.tsx';
import { Unread } from '../../parts/unread.tsx';
import { tabOf } from '../../shell/modules.ts';
import type { Tabbed, TabModule } from '../../shell/modules.ts';
import { bodyOf } from './bodies.tsx';
import { Unserved } from './here.tsx';
import type { Here } from './here.tsx';
import { useHeld, useSheet } from './source.tsx';
import { spotOf } from './spots.ts';
import { Turned } from './turned.tsx';

function Bones(): ReactElement {
    return <div aria-busy="true" aria-label="Reading" className="bones" role="status" />;
}

function Undrawn({ here }: { readonly here: Here }): ReactElement {
    return (
        <Section description={here.extension.summary} title={here.extension.name}>
            <p className="empty">{`No reading available on ${here.spot.name}.`}</p>
        </Section>
    );
}

function missing(id: string, extension: Extension | undefined): string {
    return extension === undefined
        ? `The ${id} extension is unavailable.`
        : `${extension.name} is unavailable on this machine.`;
}

export function ExtensionTab({
    id,
    machine,
}: {
    readonly id: string;
    readonly machine: string;
}): ReactElement {
    useSheet();
    const { refuse, refused } = useRefused(`${id} ${machine}`);
    const held = useHeld(refuse);
    const extension = held.extensions?.find((one) => tabOf(one.id) === id);
    const spot = held.devices === undefined ? undefined : spotOf(held.devices, machine);
    let drawn: ReactNode =
        held.standing.kind === 'waiting' ? (
            <Bones />
        ) : (
            <Unserved sentence={missing(id, extension)} />
        );
    if (held.standing.kind === 'unread') {
        drawn = <Unread read={held.standing} said={held.standing.said} />;
    } else if (extension !== undefined && spot !== undefined) {
        const Body = bodyOf(id);
        const here: Here = { extension, held, spot };
        drawn = (
            <Turned here={here}>
                {Body === undefined ? <Undrawn here={here} /> : <Body here={here} />}
            </Turned>
        );
    }
    return (
        <div className="xtab">
            <Refusal refused={refused} />
            {drawn}
        </div>
    );
}

// value: what an extension is for when it is not for every place, as its adapters say in the engine: a device alone, or
// value: any place that runs macOS.
const ONLY = {
    device: { applies: (place: Tabbed) => place.device, only: 'the Mac itself' },
    macos: {
        applies: (place: Tabbed) => place.device || place.system !== 'linux',
        only: 'Macs',
    },
} as const;

// value: one extension's tab: it applies to every place, or to those it is for.
export function extensionTab(id: string, only?: keyof typeof ONLY): TabModule {
    function Tab({ machine }: { readonly machine: string }): ReactElement {
        return <ExtensionTab id={id} machine={machine} />;
    }
    return {
        Tab,
        ...(only === undefined ? { applies: () => true } : ONLY[only]),
        id,
        kind: 'extension',
    };
}
