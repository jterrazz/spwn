import type {
    CallName,
    CoreGuideGuide,
    MachinesCallsNewIn,
    MachinesCallsNewMachine,
    MachinesCreated,
    Progress,
} from '@jterrazz/station-api';
import { useEffect, useRef, useState } from 'react';
import type { ReactElement } from 'react';

import type { Reading as Answered } from '../../../application/use-cases/entry';
import type { MachineKey } from '../../../domain/machines/machines';
import { keyTyped, machineKey } from '../../../domain/machines/machines';
import { useWatch } from '../../dependencies/dependencies';
import { useGesture } from '../../dependencies/use-gesture';
import type { Gesture } from '../../dependencies/use-gesture';
import { GestureButton, GestureOutcome } from '../../kit/gestures';
import { Unanswered } from '../../kit/readings';
import { Skeleton, SkeletonRows } from '../../kit/skeleton';
import { machineRoute } from '../../navigation/route';
import type { Route } from '../../navigation/route';
import { Button, Dialog, FormField, Screen } from '../../ui/index';
import { createRefusalPlaceOf } from '../../words/provisional';
import type { RefusalPlace } from '../../words/provisional';
import { NEW_MACHINE_WORDS } from '../../words/words';
import {
    askedOf,
    chosenOnOf,
    EMPTY_DRAFT,
    memoryOf,
    nameOf,
    serverInputOf,
    targetOfOn,
    workspaceInputOf,
} from './model';
import type { Draft, Opening } from './model';
import { Lifetimes, Memory, OnRow, Options } from './parts';
import type { Change } from './parts';

import styles from './new-machine.module.css';

const CREATE_REREADS: readonly CallName[] = ['overview.read'];

export type NewMachineProps = {
    go: (to: Route) => void;
    onClose: () => void;
    onGuide: (act: string, served: CoreGuideGuide | undefined) => void;
    opening: Opening;
};

type SheetProps = NewMachineProps & {
    answer: MachinesCallsNewMachine;
    draft: Draft;
    change: Change;
};

function placeOf(gesture: Gesture<unknown>, answer: MachinesCallsNewMachine): RefusalPlace {
    const macs = (answer.On ?? []).map((on) => on.Mac);
    return gesture.state.kind === 'failed'
        ? createRefusalPlaceOf(gesture.state.error, macs)
        : 'foot';
}

// invariant: Launch opens the Guide of the act the engine gave in its first progress frame, drawn as that frame served
// invariant: it until the engine's list holds it, or, when it gave none,
// invariant: hands the owner to the new machine's page once it has answered; it does either once, as the engine has
// invariant: begun or answered, and a refusal comes before either, so it is drawn in the sheet.
function useLaunch({ go, onClose, onGuide }: Pick<NewMachineProps, 'go' | 'onClose' | 'onGuide'>) {
    const launched = useRef(false);
    return (name: MachineKey, first: Progress | undefined) => {
        const act = first?.act;
        if (launched.current || (name === '' && act === undefined)) {
            return;
        }
        launched.current = true;
        if (act === undefined) {
            onClose();
            go(machineRoute(name));
        } else {
            onGuide(act, first?.guide);
        }
    };
}

function useCreate(props: SheetProps) {
    const { answer, draft } = props;
    const on = chosenOnOf(answer);
    const memory = on === undefined ? undefined : memoryOf(answer, on, draft);
    const name = nameOf(answer, draft);
    const launch = useLaunch(props);
    const target = on === undefined ? undefined : targetOfOn(on);
    const keyed = (vm: string) =>
        on === undefined || target === undefined ? keyTyped(vm) : machineKey({ Name: on.Mac }, vm);
    const shared = {
        onDone: (out: MachinesCreated) => {
            launch(keyed(out.VM.Name), undefined);
        },
        rereads: CREATE_REREADS,
        subject: name,
        target,
    };
    const asked = { answer, draft, memory };
    const workspace = useGesture('machines.create-workspace', {
        ...shared,
        input: workspaceInputOf(asked),
    });
    const server = useGesture('machines.create-server', { ...shared, input: serverInputOf(asked) });
    const gesture = draft.kind === 'server' ? server : workspace;
    const first = gesture.state.kind === 'running' ? gesture.state.progress.at(0) : undefined;
    useEffect(() => {
        if (first !== undefined) {
            launch(keyed(name), first);
        }
    });
    const ready =
        on?.Ready === true &&
        memory !== undefined &&
        (draft.kind === 'workspace' || answer.Server !== null);
    return { gesture, memory, name, on, ready };
}

type ActionsProps = {
    gesture: Gesture<unknown>;
    onClose: () => void;
    ready: boolean;
    shown: string;
};

function Actions({ gesture, onClose, ready, shown }: ActionsProps) {
    return (
        <>
            <Button onClick={onClose}>Cancel</Button>
            {ready ? (
                <GestureButton
                    gesture={gesture}
                    label="Launch"
                    title={`Launch ${shown}?`}
                    variant="primary"
                />
            ) : (
                <Button disabled variant="primary">
                    Launch
                </Button>
            )}
        </>
    );
}

type PurposeProps = { draft: Draft; change: Change; refusal: null | ReactElement };

function Purpose({ draft, change, refusal }: PurposeProps) {
    return (
        <section aria-label={NEW_MACHINE_WORDS.purpose} className={styles.field}>
            <FormField
                label="What is it for?"
                look="boxed"
                onChange={(purpose) => {
                    change({ purpose });
                }}
                placeholder="What is it for?"
                value={draft.purpose}
            />
            {refusal}
        </section>
    );
}

function NameField({ answer, draft, change, refusal }: Pick<SheetProps, 'answer'> & PurposeProps) {
    return (
        <section aria-label={NEW_MACHINE_WORDS.called} className={styles.field}>
            <FormField
                label="Name"
                look="boxed"
                onChange={(typed) => {
                    change({ name: typed });
                }}
                value={draft.name ?? answer.Name}
            />
            {refusal}
        </section>
    );
}

function Sheet(props: SheetProps) {
    const { answer, draft, change, onClose } = props;
    const [open, setOpen] = useState(false);
    const { gesture, memory, name, on, ready } = useCreate(props);
    const place = placeOf(gesture, answer);
    const outcome = (at: RefusalPlace) =>
        place === at ? <GestureOutcome gesture={gesture} /> : null;
    const file = outcome('file');
    return (
        <Dialog
            actions={
                <Actions
                    gesture={gesture}
                    onClose={onClose}
                    ready={ready}
                    shown={name === '' ? `a ${draft.kind}` : name}
                />
            }
            consequence={`It will follow the machine file ${answer.From}`}
            onClose={onClose}
            title={`New machine on ${answer.Mac}`}
        >
            {file === null ? null : <div className={styles.outcome}>{file}</div>}
            <Purpose change={change} draft={draft} refusal={outcome('purpose')} />
            <NameField answer={answer} change={change} draft={draft} refusal={outcome('name')} />
            <OnRow answer={answer} change={change} refusal={outcome('on')} />
            {on === undefined ? null : (
                <Memory
                    answer={answer}
                    change={change}
                    memory={memory}
                    name={name}
                    on={on}
                    refusal={outcome('memory')}
                />
            )}
            <Lifetimes answer={answer} change={change} draft={draft} />
            <Options
                answer={answer}
                change={change}
                draft={draft}
                onToggle={() => {
                    setOpen((before) => !before);
                }}
                open={open}
            />
            <div className={styles.outcome}>
                {outcome('foot')}
                {on === undefined ? outcome('memory') : null}
            </div>
        </Dialog>
    );
}

// invariant: a Mac picked asks machines.new again with its On, and the answer drawn stays until the engine's next
// invariant: one comes, so the sheet is never redrawn as reading in between.
function useAnswer(input: MachinesCallsNewIn): Answered<MachinesCallsNewMachine> {
    const reading = useWatch('machines.new', input);
    const [held, setHeld] = useState<Answered<MachinesCallsNewMachine> | undefined>(undefined);
    if (reading.kind === 'read' && reading !== held) {
        setHeld(reading);
    }
    if (reading.kind !== 'reading' || held?.kind !== 'read') {
        return reading;
    }
    return { ...held, done: false };
}

export function NewMachine(props: NewMachineProps) {
    const { opening, onClose } = props;
    const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
    const reading = useAnswer(askedOf(opening, draft));
    const change: Change = (next) => {
        setDraft((before) => ({ ...before, ...next }));
    };
    if (reading.kind === 'read') {
        return (
            <Screen>
                <Sheet {...props} answer={reading.out} change={change} draft={draft} />
            </Screen>
        );
    }
    return (
        <Screen>
            <Dialog
                actions={<Button onClick={onClose}>Cancel</Button>}
                onClose={onClose}
                title="New machine"
            >
                {reading.kind === 'failed' ? (
                    <Unanswered error={reading.error} size="panel" />
                ) : (
                    <Skeleton what="What a new machine can be">
                        <SkeletonRows sentence={false} />
                    </Skeleton>
                )}
            </Dialog>
        </Screen>
    );
}
