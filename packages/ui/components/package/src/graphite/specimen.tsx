import type { ReactElement } from 'react';

import { Button } from './button.tsx';
import { Chart, HealthCount, Meter, Ring, ShareBar } from './data.tsx';
import { PageHead, Row, RowText, Section } from './layout.tsx';
import { Chip, Dot, Tag, Toast } from './marks.tsx';
import { Tabs } from './tabs.tsx';

const still = (): void => undefined;

// value: an hour of CPU in sixty bars, the last one past its threshold.
const HOUR = Array.from({ length: 60 }, (_, at) => (at === 59 ? 95 : 40));

const ARROWS = {
    left: { icon: null, label: 'Show the tabs on the left' },
    right: { icon: null, label: 'Show the tabs on the right' },
};

const SECTIONS = [
    { id: 'overview', label: 'Overview' },
    { id: 'machinefile', label: 'Machinefile' },
];

export function Specimen(): ReactElement {
    return (
        <>
            <PageHead sub="A live fact" title="Specimen" />
            <Section title="Rows">
                <Row>
                    <RowText title="One line" />
                </Row>
                <Row two>
                    <RowText detail="Its second line" title="Two lines" />
                </Row>
            </Section>
            <Button press={still}>Secondary</Button>
            <Button press={still} weight="primary">
                Primary
            </Button>
            <Button press={still} weight="danger">
                Danger
            </Button>
            <Button press={still} small>
                Small
            </Button>
            <Dot tone="ok" />
            <Dot tone="busy" />
            <Dot tone="off" />
            <span className="st">
                <Dot tone="warn" />
                Not answering
            </span>
            <HealthCount failing pass={8} title="8 of 9 checks pass" total={9} />
            <Meter high max={100} text="84 %" value={84} />
            <ShareBar
                kept={{ name: 'kept', share: 0.1 }}
                parts={[{ name: 'a', share: 0.3, slot: 'k1' }]}
            />
            <ShareBar parts={[{ name: 'b', share: 0.3, slot: 'k2' }]} size="xl" />
            <Chart
                axis={['1 h ago', 'max 100 %', 'now']}
                label="CPU over 1 h"
                max={100}
                say={String}
                threshold={80}
                values={HOUR}
            />
            <Tabs arrows={ARROWS} items={SECTIONS} label="Sections" open="overview" pick={still} />
            <Chip>Reports</Chip>
            <Tag name="dev" press={still} />
            <Ring failing pass={8} total={9} />
            <Toast>Copied</Toast>
        </>
    );
}
