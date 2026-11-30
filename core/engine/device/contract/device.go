package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/schema"
)

type ListInput struct{}

type ShowInput struct {
	Device string `json:"device" call:"argument,optional" help:"a device's name, as devices list says it; this Mac when none is named"`
}

type PairInput struct {
	Name     string `json:"name" call:"argument" help:"the name this Mac gives the device"`
	Key      string `json:"key" call:"flag" help:"the device's public key line, its type then its base64; never a private key"`
	Channels string `json:"channels" call:"flag" help:"the channels it may use, comma separated, each a family of calls; every channel when none"`
}

type ForgetInput struct {
	Device string `json:"device" call:"argument" help:"the name of a paired device, as devices list says it"`
}

// value: one device as every reader sees it: the name this Mac gave it, its key's fingerprint and never its key,
// the channels it may use, and when it was paired, in UTC.
type Row struct {
	Name        string   `json:"name"`
	Fingerprint string   `json:"fingerprint"`
	Channels    []string `json:"channels"`
	Paired      string   `json:"paired"`
}

// value: the book as it is listed: this Mac's key by its fingerprint, empty on a Mac with no device key; whether the
// book changed outside Spwn, or could not be checked yet, either of which leaves nothing of it trusted; the devices
// it trusts, and the ones whose seal failed, which reach nothing until they are paired again. Both lists are empty,
// never absent.
type Listing struct {
	Fingerprint string `json:"fingerprint"`
	Changed     bool   `json:"changed"`
	Unchecked   bool   `json:"unchecked"`
	Devices     []Row  `json:"devices"`
	Broken      []Row  `json:"broken"`
}

// value: one device shown, or this Mac when none is named, which no book holds: its channels are then every one a
// device may be paired for, by name.
type Shown struct {
	Name        string   `json:"name"`
	This        bool     `json:"this"`
	Fingerprint string   `json:"fingerprint"`
	Channels    []string `json:"channels"`
	Paired      string   `json:"paired"`
}

type Forgot struct {
	Name string `json:"name"`
}

// value: one entry as the book keeps it: the name, the fingerprint of the key, never the key, the channels, when it
// was paired, and the seal, this Mac's device key's signature of the rest.
type Entry struct {
	Name        string   `json:"name"`
	Fingerprint string   `json:"fingerprint"`
	Channels    []string `json:"channels"`
	Added       string   `json:"added"`
	Seal        string   `json:"seal"`
}

// value: the book as the memory keeps it, one document: its generation and its entries in the order they were
// paired.
type BookDocument struct {
	Generation string  `json:"generation"`
	Devices    []Entry `json:"devices"`
}

var entry = schema.Object("a device", "One device this Mac lets in.", func(e *Entry, f *schema.Fields) {
	schema.Required(f, "name", &e.Name, schema.String(schema.Pattern(`^[a-z][a-z0-9-]{0,62}$`, "small letters, digits and dashes")), "the name this Mac gave the device", schema.Label)
	schema.Required(f, "fingerprint", &e.Fingerprint, schema.String(schema.Pattern(`^SHA256:[A-Za-z0-9+/]{43}$`, "the SHA-256 fingerprint of a key")), "the fingerprint of its public key", schema.Label)
	schema.Required(f, "channels", &e.Channels, schema.List(schema.String(schema.NonEmpty()), schema.Unique()), "the channels it may use", schema.Label)
	schema.Required(f, "added", &e.Added, schema.String(schema.NonEmpty()), "when it was paired, in UTC", schema.Label)
	schema.Required(f, "seal", &e.Seal, schema.String(schema.NonEmpty()), "this Mac's signature of the entry", schema.Label)
})

var BookOf = schema.Document[BookDocument]{
	Kind:    "device-book",
	Address: "core/engine/device/README.md",
	Root: schema.Object("a device book", "The devices this Mac lets in, at one generation.", func(b *BookDocument, f *schema.Fields) {
		schema.Required(f, "generation", &b.Generation, schema.String(schema.Pattern(`^[0-9]{1,16}$`, "a whole number")), "the change that wrote the book", schema.Label)
		schema.Required(f, "devices", &b.Devices, schema.List(entry), "the devices, in the order they were paired", schema.Label)
	}),
}

var (
	BadName = failure.Mode{
		Code:   "device.bad-name",
		Type:   failure.Refused,
		When:   "a device is named with small letters, digits and dashes, a letter first, 63 at most",
		Repair: "name the device again, as `phone` or `mini`",
	}
	BadKey = failure.Mode{
		Code:   "device.bad-key",
		Type:   failure.Refused,
		When:   "what --key holds is not a public key line Spwn pairs by, `ecdsa-sha2-nistp256` or `ssh-ed25519` then its base64",
		Repair: "copy the public key line from the device itself, never its private key",
	}
	BadChannels = failure.Mode{
		Code:   "device.bad-channels",
		Type:   failure.Refused,
		When:   "--channels names a channel this program does not have, or one twice",
		Repair: "name each channel once, as `spwn devices show` lists them for this Mac, or leave --channels out for every channel",
	}
	Duplicate = failure.Mode{
		Code:   "device.duplicate",
		Type:   failure.Refused,
		When:   "a device of that name or with that key is already paired",
		Repair: "forget the device named after the colon first, or pair this one under another name",
	}
	OwnKey = failure.Mode{
		Code:   "device.own-key",
		Type:   failure.Refused,
		When:   "the key is this Mac's own device key, which no book holds",
		Repair: "pair the other device with its own key, read on that device",
	}
	NoKey = failure.Mode{
		Code:   "device.no-key",
		Type:   failure.Failed,
		When:   "no device key seals the book here, since this build reaches no Secure Enclave",
		Repair: "pair the device from a build of Spwn that holds this Mac's device key",
	}
	PresenceRefused = failure.Mode{
		Code:   "device.presence-refused",
		Type:   failure.Refused,
		When:   "you declined at this Mac, so the device was not let in",
		Repair: "pair it again and accept at this Mac",
	}
	NoPresence = failure.Mode{
		Code:   "device.no-presence",
		Type:   failure.Failed,
		When:   "this Mac could not ask you to accept, so the device was not let in",
		Repair: "pair it again at this Mac, where it can ask you",
	}
	Unchecked = failure.Mode{
		Code:   "device.unchecked",
		Type:   failure.Failed,
		When:   "the login keychain could not be read, so the book is not checked and nothing is written to it",
		Repair: "unlock this Mac's login keychain, then ask again",
	}
	RolledBack = failure.Mode{
		Code:   "device.rolled-back",
		Type:   failure.Failed,
		When:   "the book or the head the keychain holds is older than one this engine already read or wrote, so a copy was put back and nothing of it is trusted",
		Repair: "quit Spwn and open it again, then read `spwn devices list` and forget every device this Mac should not let in: the copy put back may hold one forgotten since",
	}
	Unknown = failure.Mode{
		Code:   "device.unknown",
		Type:   failure.NotFound,
		When:   "this Mac paired no device of that name",
		Repair: "run `spwn devices list` to read the name of each device",
	}
	Unpaired = failure.Mode{
		Code:   "device.unpaired",
		Type:   failure.Refused,
		When:   "the key that asks is held by no device this Mac trusts, so nothing is answered",
		Repair: "pair the device at this Mac with `spwn devices pair`, then ask again",
	}
	ChannelOff = failure.Mode{
		Code:   "device.channel-off",
		Type:   failure.Refused,
		When:   "the device was not paired for this channel, so the call is not answered",
		Repair: "forget the device and pair it again with this channel named in --channels",
	}
	HereOnly = failure.Mode{
		Code:   "device.here-only",
		Type:   failure.Refused,
		When:   "the call reads or changes what this Mac trusts, so it is answered at this Mac alone and never to a device",
		Repair: "run it at this Mac itself",
	}
)

var List = call.Declaration[ListInput, Listing]{
	Name:    "devices.list",
	Summary: "List the devices this Mac lets in, each by the name this Mac gave it and its key's fingerprint.",
	Example: "devices list",
	Errors:  []failure.Mode{RolledBack},
	Here:    true,
}

var Show = call.Declaration[ShowInput, Shown]{
	Name:    "devices.show",
	Summary: "Show one device, or this Mac when none is named: its name, its key's fingerprint and never its key, its channels.",
	Example: "devices show phone",
	Errors:  []failure.Mode{Unknown, RolledBack},
	Here:    true,
}

var Pair = call.Declaration[PairInput, Row]{
	Name:    "devices.pair",
	Summary: "Let a device in by its public key, asking you at this Mac each time; nothing reaches this Mac before you accept.",
	Example: "devices pair phone --key 'ssh-ed25519 AAAA...'",
	Errors:  []failure.Mode{BadName, BadKey, BadChannels, Duplicate, OwnKey, NoKey, PresenceRefused, NoPresence, Unchecked, RolledBack},
	Here:    true,
}

var Forget = call.Declaration[ForgetInput, Forgot]{
	Name:    "devices.forget",
	Summary: "Stop letting a device in: it reaches nothing of this Mac from then on, and nothing is deleted on it.",
	Example: "devices forget phone --confirm phone",
	Errors:  []failure.Mode{Unknown, Unchecked, RolledBack},
	Names:   "device",
	Here:    true,
	Confirm: func(in ForgetInput) confirmation.Action {
		return confirmation.Action{Consequence: "the pairing of " + in.Device + ", which reaches nothing of this Mac until it is paired again"}
	},
}
