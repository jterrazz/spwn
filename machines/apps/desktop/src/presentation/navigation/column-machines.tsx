import type { MachinesMacView } from '@jterrazz/station-api';
import { useState } from 'react';

import { machineKeyOf, machineNamesOf } from '../../domain/machines/machines';
import { useCore, useReach } from '../dependencies/dependencies';
import { Icon } from '../ui/icon';
import { identityOf, MachineIcon, NavItem } from '../ui/index';
import { FIT_MACHINES_WORDS } from '../words/fit';
import { machineKindOf } from '../words/provisional';
import { macState, vmState } from '../words/shown';
import { CORE_MACHINES_WORDS } from '../words/words';
import { machineRoute } from './route';
import type { Route } from './route';

import styles from './column.module.css';

type Go = (to: Route) => void;

export function QuietMachines() {
    const { state } = useCore();
    const reach = useReach();
    return (
        <div aria-labelledby="column-machines" className={styles.group} role="group">
            <div className={styles.caption} id="column-machines">
                Machines
            </div>
            <p className={styles.none}>
                {reach.kind === 'incompatible'
                    ? FIT_MACHINES_WORDS[reach.fit]
                    : CORE_MACHINES_WORDS[state.kind]}
            </p>
        </div>
    );
}

type MacProps = {
    mac: MachinesMacView;
    listed: readonly string[];
    macs: readonly MachinesMacView[];
    route: Route;
    go: Go;
};

// invariant: a Mac folds its VMs under its row, which then says how many it holds; the Mac of the open machine
// invariant: stays open, so the open machine is always in sight. A VM's row is keyed and opened by the name that finds
// invariant: that very VM, its address when another Mac bears the name.
function Mac({ mac, listed, macs, route, go }: MacProps) {
    const [folded, setFolded] = useState(false);
    const vms = (mac.VMs ?? []).map((vm) => ({ key: machineKeyOf(macs, mac, vm.Name), vm }));
    const on = (machine: string) => route.page === 'machine' && route.machine === machine;
    const holdsOpen = vms.some(({ key }) => on(key));
    const open = !folded || holdsOpen;
    return (
        <div className={styles.mac}>
            <div className={styles.macRow}>
                {vms.length === 0 ? (
                    <span className={styles.fold} />
                ) : (
                    <button
                        aria-expanded={open}
                        aria-label={`${mac.Name}'s machines`}
                        className={styles.fold}
                        disabled={holdsOpen}
                        onClick={() => {
                            setFolded(open);
                        }}
                        type="button"
                    >
                        <Icon name="chevron" />
                    </button>
                )}
                <NavItem
                    count={open ? undefined : { urgent: false, value: vms.length }}
                    current={on(mac.Name)}
                    label={mac.Name}
                    lead={<MachineIcon kind="mac" />}
                    onSelect={() => {
                        go(machineRoute(mac.Name));
                    }}
                    state={macState(mac)}
                />
            </div>
            {open && vms.length > 0 ? (
                <div className={styles.vms}>
                    {vms.map(({ key, vm }) => (
                        <NavItem
                            current={on(key)}
                            key={key}
                            label={vm.Name}
                            lead={
                                <MachineIcon
                                    identity={identityOf(vm.Name, listed)}
                                    kind={machineKindOf(vm)}
                                />
                            }
                            onSelect={() => {
                                go(machineRoute(key));
                            }}
                            state={vmState(vm)}
                        />
                    ))}
                </div>
            ) : null}
        </div>
    );
}

type MachinesProps = {
    macs: readonly MachinesMacView[];
    route: Route;
    go: Go;
};

export function Machines({ macs, route, go }: MachinesProps) {
    const listed = machineNamesOf(macs);
    return (
        <div aria-labelledby="column-machines" className={styles.group} role="group">
            <div className={styles.caption} id="column-machines">
                Machines
            </div>
            {macs.map((mac) => (
                <Mac go={go} key={mac.Name} listed={listed} mac={mac} macs={macs} route={route} />
            ))}
        </div>
    );
}
