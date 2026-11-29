import type { MachinefileChapter, MachinefileDrift } from '@jterrazz/station-api';

import { driftAsked, machineKey } from '../../../../domain/machines/machines';
import type { Found, MachineKey } from '../../../../domain/machines/machines';
import { useRead } from '../../../dependencies/dependencies';
import { Unanswered } from '../../../kit/readings';
import { machineRoute } from '../../../navigation/route';
import type { Route, Tab } from '../../../navigation/route';
import { Button, Panel, Row, StateMark } from '../../../ui/index';
import { verdictShown } from '../../../words/shown';

import styles from './overview.module.css';

type Go = (to: Route) => void;

// value: the mockup's three rows, one per tab; Packages reads the apps chapter, as the Packages tab's head does.
const FILE_ROWS: readonly { chapter: MachinefileChapter; tab: Tab; about: string }[] = [
    { about: 'what is installed, and its settings', chapter: 'apps', tab: 'Packages' },
    { about: 'which ports are shared, and with whom', chapter: 'ports', tab: 'Ports' },
    { about: 'which accounts it borrows', chapter: 'accounts', tab: 'Sign-ins' },
];

function stateOf(drift: MachinefileDrift | undefined, chapter: MachinefileChapter) {
    const read = (drift?.Chapters ?? []).find((one) => one.Chapter === chapter);
    return read === undefined ? null : verdictShown(read.Verdict);
}

export function FileChapters({
    at,
    drift,
    go,
}: {
    at: MachineKey;
    drift: MachinefileDrift | undefined;
    go: Go;
}) {
    return (
        <Panel
            action={
                <span className={styles.fileHead}>
                    {drift === undefined ? null : <StateMark {...verdictShown(drift.Verdict)} />}
                    <Button
                        onClick={() => {
                            go(machineRoute(at, 'Packages'));
                        }}
                    >
                        Plan
                    </Button>
                </span>
            }
            note={drift?.Plan.Name ?? ''}
            title="Its file"
        >
            {FILE_ROWS.map(({ chapter, tab, about }) => (
                <Row
                    key={chapter}
                    onOpen={() => {
                        go(machineRoute(at, tab));
                    }}
                    sentence={about}
                    state={stateOf(drift, chapter)}
                    title={tab}
                />
            ))}
        </Panel>
    );
}

export function ItsFile({ found, go }: { found: Found; go: Go }) {
    const at = machineKey(found.mac, found.vm?.Name);
    const drift = useRead('machinefile.drift', driftAsked(found));
    if (drift.kind === 'failed') {
        return (
            <Panel title="Its file">
                <Unanswered error={drift.error} size="panel" />
            </Panel>
        );
    }
    return <FileChapters at={at} drift={drift.kind === 'read' ? drift.out : undefined} go={go} />;
}
