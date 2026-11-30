import type { MachinesMacView } from '@jterrazz/station-api';

import { sentence } from '../../../domain/format';
import { machineKey } from '../../../domain/machines/machines';
import type { Found } from '../../../domain/machines/machines';
import { SEPARATOR } from '../../../domain/separator';
import { ShowProgress } from '../../features/guide/show-progress';
import { useIdentityOf } from '../../kit/identity';
import { machineRoute, TAB_PANEL, tabsOf } from '../../navigation/route';
import type { Route, Tab } from '../../navigation/route';
import type { Opening } from '../../navigation/window';
import { Button, MachineIcon, StateMark, Switch } from '../../ui/index';
import { machineKindOf } from '../../words/provisional';
import { macState, vmKindWord, vmLifetimeWord, vmState } from '../../words/shown';
import { THIS_MAC_WORD } from '../../words/words';
import { AwakeButton } from './awake';
import { LifecycleGestures } from './gestures';
import { TerminalButton } from './terminal';

import styles from './machine.module.css';

type Props = {
    found: Found;
    tab: Tab;
    go: (to: Route) => void;
    onNewMachine?: ((opening: Opening) => void) | undefined;
    onGuide?: ((act: string) => void) | undefined;
};

function MacLine({ mac }: { mac: MachinesMacView }) {
    return (
        <p className={styles.sentence}>
            {sentence([mac.ThisMac ? THIS_MAC_WORD : undefined, mac.Sentence])}
        </p>
    );
}

function VmLine({ found, go }: { found: Found; go: Props['go'] }) {
    const { mac, vm } = found;
    if (!vm) {
        return null;
    }
    return (
        <p className={styles.sentence}>
            {`${sentence([vmKindWord(vm), vmLifetimeWord(vm)])}${SEPARATOR}on `}
            <button
                className={styles.link}
                onClick={() => {
                    go(machineRoute(machineKey(mac)));
                }}
                type="button"
            >
                {mac.Name}
            </button>
        </p>
    );
}

function Actions({
    found,
    onNewMachine,
    onGuide,
}: Pick<Props, 'found' | 'onGuide' | 'onNewMachine'>) {
    const { mac, vm } = found;
    if (!vm) {
        return (
            <div className={styles.actions}>
                <AwakeButton found={found} />
                <Button
                    name={`New machine on ${mac.Name}`}
                    onClick={() => {
                        onNewMachine?.({ on: mac.Name });
                    }}
                >
                    New machine
                </Button>
            </div>
        );
    }
    return (
        <LifecycleGestures
            beside={
                <>
                    <ShowProgress machine={vm.Name} onShow={onGuide} />
                    <TerminalButton mac={mac} vm={vm} />
                </>
            }
            key={vm.Name}
            mac={mac}
            vm={vm}
        />
    );
}

export function MachineHeader({ found, tab, go, onGuide, onNewMachine }: Props) {
    const { mac, vm } = found;
    const name = vm?.Name ?? mac.Name;
    const identityOf = useIdentityOf();
    return (
        <div className={styles.header}>
            <div className={styles.inner}>
                <div className={styles.top}>
                    <div className={styles.who}>
                        <MachineIcon
                            identity={vm ? identityOf(vm.Name) : undefined}
                            kind={vm ? machineKindOf(vm) : 'mac'}
                            size="large"
                        />
                        <div>
                            <h2 className={styles.name}>
                                {name}
                                <StateMark {...(vm ? vmState(vm) : macState(mac))} />
                            </h2>
                            {vm ? <VmLine found={found} go={go} /> : <MacLine mac={mac} />}
                        </div>
                    </div>
                    <Actions found={found} onGuide={onGuide} onNewMachine={onNewMachine} />
                </div>
                <Switch
                    controls={TAB_PANEL}
                    label="Tabs"
                    onChange={(next) => {
                        go(machineRoute(machineKey(mac, vm?.Name), next));
                    }}
                    options={tabsOf(vm).map((option) => ({
                        id: option,
                        label: option,
                    }))}
                    value={tab}
                    variant="tabs"
                />
            </div>
        </div>
    );
}
