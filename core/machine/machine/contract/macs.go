package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/failure"
)

// value: a paired Mac, by the name this Mac's book gave it.
type MacInput struct {
	Mac string `json:"mac" call:"argument" help:"the paired Mac"`
}

// value: a wake of a paired Mac: whether to be told once it answers again, and whether to send no packet at all.
type WakeInput struct {
	Mac      string `json:"mac" call:"argument" help:"the paired Mac"`
	Tell     string `json:"tell" call:"switch" help:"be told once, by a notification, when it answers again"`
	NoPacket string `json:"no-packet" call:"switch" help:"send nothing; only be told when it answers again, with --tell"`
}

// value: how the owner's own ssh reaches a paired Mac that waits for its disk's password: its name, its address on
// the local network, and the file of known hosts its pre-boot host key is kept in, apart from any other.
type Unlocking struct {
	Mac     string `json:"mac"`
	Address string `json:"address"`
	Known   string `json:"known"`
}

// value: what a wake did: the Mac, whether its packet was sent, and whether the owner will be told it answers again.
type Woken struct {
	Mac  string `json:"mac"`
	Sent bool   `json:"sent"`
	Told bool   `json:"told"`
}

var Unlock = call.Declaration[MacInput, Unlocking]{
	Name:    "machines.unlock",
	Summary: "Reach a paired Mac that waits for its disk's password after a power cut, so you type it into the Mac's own prompt.",
	Example: "machines unlock mini",
	Errors:  []failure.Mode{NoMac, Unaddressed, HostFailed},
}

var Wake = call.Declaration[WakeInput, Woken]{
	Name:    "machines.wake",
	Summary: "Wake a sleeping paired Mac over the local network; with --tell, be told the moment it answers again.",
	Example: "machines wake mini --tell",
	Errors:  []failure.Mode{BadWake, NoMac, Unaddressed, HostFailed},
}
