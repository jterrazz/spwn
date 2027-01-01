import type { Plan } from '@spwn/core/kernel/call/call';
import type { Context } from '@spwn/core/kernel/confirmation/context';

import type {
    Changed,
    Followed as Follows,
    Sources as Kept,
    Made,
    OpenedFolder,
    Removed,
    Shown,
    Tree,
    Updated,
    Validated,
} from '../../contract/documents.ts';
import type {
    AddInput,
    ChangeInput,
    CopyInput,
    EditInput,
    ListInput,
    NewInput,
    OpenInput,
    RemoveInput,
    ShowInput,
    UpdateInput,
    ValidateInput,
} from '../../contract/inputs.ts';
import type { Filesystem } from '../../contract/ports.ts';
import { kindOf } from '../domain/kind.ts';
import type { Titles } from '../domain/titles.ts';
import { changed, changing } from './changing.ts';
import { besideOf, manifestOf } from './entry.ts';
import type {
    Copies,
    Folders,
    Followed,
    Followers,
    Following,
    Judge,
    Sources,
    Yours,
} from './gateway/gateways.ts';
import { listed, namesOf, shownOf } from './listing.ts';
import { made, making } from './making.ts';
import { opened } from './opening.ts';
import { pieceOf } from './piece.ts';
import type { Piece } from './piece.ts';
import type { Unread } from './reading.ts';
import { removed } from './removing.ts';
import { added, kept, updated } from './sources.ts';
import { textsOf } from './texts.ts';
import { updating } from './updating.ts';
import { validated } from './validate.ts';
import { copied, edited } from './writing.ts';

// value: the use cases of the Library, one method per call of the contract, over its three sources: the owner's own
// files, what ships with the program, and the sources this Mac follows.
export class Library {
    readonly #sources: Sources;

    constructor(sources: {
        readonly copies: Copies;
        readonly folders: Folders;
        readonly followed: Followed;
        readonly followers?: Followers | undefined;
        readonly following?: Following | undefined;
        readonly judge?: Judge | undefined;
        readonly shipped: Filesystem;
        readonly titles?: Titles | undefined;
        readonly yours: Yours;
    }) {
        this.#sources = { ...sources, index: {}, turn: {} };
    }

    async list(context: Context, input: ListInput, unread?: Unread): Promise<Tree> {
        return await listed(this.#sources, context, input, unread);
    }

    async show(context: Context, input: ShowInput): Promise<Shown> {
        return await shownOf(this.#sources, context, input.name);
    }

    async piece(context: Context, name: string): Promise<Piece> {
        return await pieceOf(this.#sources, context, name);
    }

    async manifest(context: Context, name: string): ReturnType<typeof manifestOf> {
        return await manifestOf(this.#sources, context, name);
    }

    async beside(context: Context, name: string, from: string): ReturnType<typeof besideOf> {
        return await besideOf(this.#sources, context, name, from);
    }

    async names(context: Context, kind: string, unread: Unread): ReturnType<typeof namesOf> {
        return await namesOf(this.#sources, context, kindOf(kind), unread);
    }

    async texts(context: Context, kind: string, unread: Unread): ReturnType<typeof textsOf> {
        return await textsOf(this.#sources, context, kindOf(kind), unread);
    }

    async new(context: Context, input: NewInput): Promise<Made> {
        return await made(this.#sources, context, input);
    }

    async copy(context: Context, input: CopyInput): Promise<Made> {
        return await copied(this.#sources, context, input);
    }

    async edit(context: Context, input: EditInput): Promise<Made> {
        return await edited(this.#sources, context, input.name);
    }

    async change(context: Context, input: ChangeInput): Promise<Changed> {
        return await changed(this.#sources, context, input);
    }

    async making(context: Context, input: NewInput): Promise<Plan> {
        return await making(this.#sources, context, input);
    }

    async changing(context: Context, input: ChangeInput): Promise<Plan> {
        return await changing(this.#sources, context, input);
    }

    async validate(context: Context, input: ValidateInput): Promise<Validated> {
        return await validated(this.#sources, context, input.name);
    }

    async sources(context: Context): Promise<Kept> {
        return await kept(this.#sources, context);
    }

    async add(context: Context, input: AddInput): Promise<Follows> {
        return await added(this.#sources, context, input);
    }

    async open(context: Context, input: OpenInput): Promise<OpenedFolder> {
        return await opened(this.#sources, context, input);
    }

    async remove(context: Context, input: RemoveInput): Promise<Removed> {
        return await removed(this.#sources, context, input.name);
    }

    async updating(context: Context, input: UpdateInput): Promise<Plan> {
        return await updating(this.#sources, context, input.name);
    }

    async update(context: Context, input: UpdateInput): Promise<Updated> {
        return await updated(this.#sources, context, input.name);
    }
}
