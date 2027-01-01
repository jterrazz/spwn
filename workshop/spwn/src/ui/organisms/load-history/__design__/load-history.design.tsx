import { defineStories } from '@jterrazz/design/workshop';

import { LoadHistory } from '../load-history';

export default defineStories({
    component: LoadHistory,
    topic: 'Resources',
    summary: 'A measured value or the reason it is missing.',
    stage: 'width',
    args: {
        reading: {
            kind: 'read',
            value: {
                bars: [
                    18, 35, 75, 45, 22, 25, 11, 45, 67, 84, 108, 119, 78, 56, 41, 38, 53, 61, 92,
                    44, 33, 18, 17, 34,
                ],
                high: [10, 11],
            },
            caption: '34%',
        },
    },
    states: { Unavailable: { reading: { kind: 'missing', reason: 'No reading yet' } } },
    scenarios: {
        Refresh: {
            steps: {
                0: { reading: { kind: 'missing', reason: 'No reading yet' } },
                600: {
                    reading: {
                        kind: 'read',
                        value: {
                            bars: [
                                18, 35, 75, 45, 22, 25, 11, 45, 67, 84, 108, 119, 78, 56, 41, 38,
                                53, 61, 92, 44, 33, 18, 17, 34,
                            ],
                            high: [10, 11],
                        },
                        caption: '34%',
                    },
                },
            },
            duration: 1300,
        },
    },
});
