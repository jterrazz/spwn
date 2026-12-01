package contract

import "spwn.sh/core/kernel/failure"

var (
	Refused = failure.Mode{
		Code:   "link.refused",
		Type:   failure.Refused,
		When:   "the two Macs do not say hello the same way, or a channel of security differs between them, so nothing passes",
		Repair: "update Spwn on the Mac that runs the older build, then open the link again",
	}
	Unopened = failure.Mode{
		Code:   "link.unopened",
		Type:   failure.Refused,
		When:   "the device asked a call before it said hello, so nothing is answered",
		Repair: "say hello first: the link compares the two builds before any call passes",
	}
	Local = failure.Mode{
		Code:   "link.local",
		Type:   failure.Refused,
		When:   "the call, or the path of the Mac that answers its input names, is answered at this Mac alone, and never to a device that asks over a link",
		Repair: "run it at the Mac it acts on",
	}
	Off = failure.Mode{
		Code:   "link.off",
		Type:   failure.Refused,
		When:   "the channel of the call is off between these two Macs, since their builds describe it differently, so the call is refused and never translated",
		Repair: "update Spwn on the Mac the sentence names; the channel is on again at the next hello",
	}
	BadFrame = failure.Mode{
		Code:   "link.bad-frame",
		Type:   failure.Refused,
		When:   "what came over the link is not a frame of this format, or not the document its channel's mark promised",
		Repair: "update Spwn on both Macs to one build; the channel whose mark lied stays off until the next hello",
	}
	Undescribed = failure.Mode{
		Code:   "link.undescribed",
		Type:   failure.Refused,
		When:   "the channel asked is not one this build describes, so there is no description of it to give",
		Repair: "ask the description of a channel this build's hello marks",
	}
	Unproved = failure.Mode{
		Code:   "link.unproved",
		Type:   failure.Refused,
		When:   "the hello was not signed by the key the link proved, for the challenge this Mac drew for it, so nothing of it is read",
		Repair: "open the link again from the other Mac: each hello is signed anew by its device key",
	}
	Replayed = failure.Mode{
		Code:   "link.replayed",
		Type:   failure.Refused,
		When:   "the frame was already received, or follows an earlier hello, so it is not answered again",
		Repair: "ask the call again: each frame is counted once, on the hello it follows",
	}
	Answered = failure.Mode{
		Code:   "link.answered",
		Type:   failure.Refused,
		When:   "the far Mac refused the call, and said why after the colon",
		Repair: "do what the far Mac's refusal says, on that Mac",
	}
)
