import { describe, expect, test } from 'vitest';

import { page } from '../index.ts';

describe('page', () => {
    test('asks for the channel and draws the document with the display of the brick', async () => {
        // Given - a program that answers `board read general` with two messages, one holding markup
        const asked: string[][] = [];
        const ask = async (words: string[]): Promise<unknown> => {
            asked.push(words);
            return {
                channel: 'general',
                messages: [
                    { number: 1, text: 'the build is green' },
                    { number: 2, text: 'ship <it>' },
                ],
            };
        };

        // When - the page of the channel is asked for
        const html = await page(ask, 'general');

        // Then - one call was asked, and the page is the display of its document
        expect(asked).toStrictEqual([['board', 'read', 'general']]);
        expect(html).toBe(
            '<!doctype html><title>#general</title><section class="thread"><h1>#general</h1><ol><li value="1">the build is green</li><li value="2">ship &lt;it&gt;</li></ol></section>',
        );
    });
});
