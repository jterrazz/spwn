import { failed, refused as refusedType } from '../../../kernel/failure/failure.ts';
import { Mode } from '../../../kernel/failure/mode.ts';

export const refused = new Mode({
    code: 'link.refused',
    repair: 'update Spwn on the Mac that runs the older build, then open the link again',
    type: refusedType,
    when: 'the two Macs do not say hello the same way, or a channel of security differs between them, so nothing passes',
});

export const unopened = new Mode({
    code: 'link.unopened',
    repair: 'say hello first: the link compares the two builds before any call passes',
    type: refusedType,
    when: 'the device asked a call before it said hello, so nothing is answered',
});

export const local = new Mode({
    code: 'link.local',
    repair: 'run it at the Mac it acts on',
    type: refusedType,
    when: 'the call, or the path of the Mac that answers its input names, is answered at this Mac alone, and never to a device that asks over a link',
});

export const off = new Mode({
    code: 'link.off',
    repair: 'update Spwn on the Mac the sentence names; the channel is on again at the next hello',
    type: refusedType,
    when: 'the channel of the call is off between these two Macs, since their builds describe it differently, so the call is refused and never translated',
});

export const badFrame = new Mode({
    code: 'link.bad-frame',
    repair: 'update Spwn on both Macs to one build; the channel whose mark lied stays off until the next hello',
    type: refusedType,
    when: "what came over the link is not a frame of this format, or not the document its channel's mark promised",
});

export const undescribed = new Mode({
    code: 'link.undescribed',
    repair: "ask the description of a channel this build's hello marks",
    type: refusedType,
    when: 'the channel asked is not one this build describes, so there is no description of it to give',
});

export const unproved = new Mode({
    code: 'link.unproved',
    repair: 'open the link again from the other Mac: each hello is signed anew by its device key',
    type: refusedType,
    when: 'the hello was not signed by the key the link proved, for the challenge this Mac drew for it, so nothing of it is read',
});

export const replayed = new Mode({
    code: 'link.replayed',
    repair: 'ask the call again: each frame is counted once, on the hello it follows',
    type: refusedType,
    when: 'the frame was already received, or follows an earlier hello, so it is not answered again',
});

export const answered = new Mode({
    code: 'link.answered',
    repair: "do what the far Mac's refusal says, on that Mac",
    type: refusedType,
    when: 'the far Mac refused the call, and said why after the colon',
});

export const unbegun = new Mode({
    code: 'link.unbegun',
    repair: 'ask the call again when you want it',
    type: refusedType,
    when: 'the call was stopped before it left this Mac, so the far Mac was asked nothing',
});

// invariant: a call is said stopped only once the far Mac said it was running when the stop came and ends by it, and that
// it ended without its answer: what it had begun is not said undone.
export const stopped = new Mode({
    code: 'link.stopped',
    repair: 'read why it ended after the colon, and look on the far Mac at what it had begun before asking it again',
    type: refusedType,
    when: 'the far Mac was told to stop the call, and the call ended there without finishing',
});

// invariant: a frame that left and was not answered is never said as refused: an act it asked may be done.
export const unanswered = new Mode({
    code: 'link.unanswered',
    repair: 'look on the far Mac at what the call changes before asking it again: it may still be running there, or be done',
    type: failed,
    when: 'the far Mac was sent the call, and did not say for sure what became of it',
});
