import { Duplex } from 'node:stream';
import { Client } from 'ssh2';
import type { Protocol } from 'ssh2';

// value: a client whose library reads what it is handed as the proof says, each message it acted on noted.
export function library(parse: (data: Buffer, from: number, to: number) => void = () => undefined) {
    const acted: string[] = [];
    const note =
        (name: string) =>
        (...[, ...said]: readonly unknown[]): void => {
            acted.push([name, ...said].join(' '));
        };
    const handlers: Protocol['_handlers'] = {
        CHANNEL_DATA: note('data'),
        CHANNEL_EXTENDED_DATA: note('errors'),
        CHANNEL_OPEN: note('open'),
        CHANNEL_OPEN_CONFIRMATION: note('opened'),
        CHANNEL_OPEN_FAILURE: note('unopened'),
        CHANNEL_WINDOW_ADJUST: note('room'),
        GLOBAL_REQUEST: note('request'),
    };
    const protocol: Protocol = {
        _handlers: handlers,
        channelData: note('data sent'),
        channelEOF: note('end sent'),
        channelExtData: note('errors sent'),
        channelOpen: note('open sent'),
        channelOpenConfirm: note('open answered'),
        channelOpenFail: note('open refused'),
        channelWindowAdjust: note('room sent'),
        openssh_forwardedStreamLocal: note('opens'),
        parse,
        requestFailure: note('refused'),
    };
    const client = new Client();
    Object.assign(client, { _chanMgr: { _count: 0, get: () => undefined }, _protocol: protocol });
    const stream = new Duplex({ read: () => undefined, write: () => undefined });
    return { acted, client, handlers, protocol, stream };
}
