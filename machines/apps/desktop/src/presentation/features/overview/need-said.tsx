import type { MachinesMacView, OverviewNeed } from '@jterrazz/station-api';
import type { ReactNode } from 'react';

import { sentence } from '../../../domain/format';
import { findMachine } from '../../../domain/machines/machines';
import { Openable } from '../../kit/openable';
import { OpenButton } from '../../kit/opens';
import { carriesCommand } from '../../ui/command';
import { CopyButton } from '../../ui/copy-button';
import { Row } from '../../ui/index';
import type { RowProps } from '../../ui/row';
import { wordOf } from '../../words/engine-words';
import { needState } from '../../words/shown';

import styles from './needs.module.css';

export type NeedProps = {
    need: OverviewNeed;
    primary: boolean;
    macs: readonly MachinesMacView[];
    onOpen: () => void;
    named?: boolean;
    away?: string | undefined;
};

// invariant: `away` is the other Mac whose engine reported the need, by the machine the window asked, never by a field
// invariant: of the need: a need of it is drawn as that Mac's, its call runs at that Mac or one of its machines alone,
// invariant: and nothing it carries opens a terminal, a pane or the clipboard of this Mac.
function reportedAt({ away, macs, need }: NeedProps): string | undefined {
    if (away !== undefined) {
        return away;
    }
    const found = findMachine(macs, need.Machine);
    return found?.mac.ThisMac === true ? undefined : (found?.mac.Name ?? need.Machine);
}

export function runsWhereReported({ away, macs, need }: NeedProps): boolean {
    if (away === undefined) {
        return true;
    }
    const found = findMachine(macs, need.On);
    return found !== undefined && !found.mac.ThisMac && found.mac.Name === away;
}

function machineSaid({ away, macs, need }: NeedProps): string {
    return away === undefined || findMachine(macs, need.Machine) ? need.Machine : away;
}

export function rowOf(props: NeedProps, gesture: ReactNode): RowProps {
    const { need, onOpen, named = false } = props;
    return {
        link: gesture,
        onOpen,
        sentence: sentence([machineSaid(props), need.Noun]),
        state: named ? { ...needState(need), said: 'name' } : needState(need),
        stateAt: 'start',
        title: need.Text,
    };
}

export function verbOf(need: OverviewNeed): string {
    return wordOf('OverviewVerb', need.Verb).Word;
}

function Opened(props: NeedProps & { label: string; openable: Openable }) {
    const { label, openable, primary } = props;
    const variant = primary ? 'primary' : 'plain';
    return (
        <Row
            {...rowOf(
                props,
                <OpenButton held="" label={label} openable={openable} variant={variant} />,
            )}
        />
    );
}

export function Said(props: NeedProps) {
    const { need } = props;
    const { Command, Path } = need;
    const where = reportedAt(props);
    if (where !== undefined) {
        const said = Path === '' || carriesCommand(Path) ? `Fix it on ${where}` : Path;
        return (
            <Row
                {...rowOf(props, null)}
                below={where === '' ? null : <span className={styles.path}>{said}</span>}
            />
        );
    }
    const pane = Openable.ofPane(need);
    if (pane) {
        return <Opened {...props} label={`${verbOf(need)} ${need.Object}`} openable={pane} />;
    }
    const line = Openable.ofFixLine(need);
    if (line) {
        return <Opened {...props} label={verbOf(need)} openable={line} />;
    }
    if (Command !== '') {
        return (
            <Row
                {...rowOf(
                    props,
                    <CopyButton label="Copy the command" name="Copy the command" text={Command} />,
                )}
            />
        );
    }
    return (
        <Row
            {...rowOf(props, null)}
            below={
                Path === '' || carriesCommand(Path) ? null : (
                    <span className={styles.path}>{Path}</span>
                )
            }
        />
    );
}
