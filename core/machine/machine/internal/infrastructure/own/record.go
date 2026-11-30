package own

import (
	"encoding/json"

	"spwn.sh/core/kernel/record"
	"spwn.sh/core/kernel/schema"
)

// value: what the engine keeps of a machine it made, on this Mac, in its own memory: its name, the image it was
// made from, the system it runs, and when. A record is the fact that Spwn made the machine: a guest of the folder
// with no record is one made by hand, and is never listed, started or deleted here.
// invariant: the record lives in the memory of the engine on the Mac, never on the machine's disk, so nothing run
// inside the machine reads or writes it.
type Record struct {
	Name   string `json:"name"`
	Image  string `json:"image"`
	System string `json:"system"`
	Made   string `json:"made"`
	// value: a throwaway, which a cleanup deletes once stopped.
	Ephemeral bool `json:"ephemeral,omitempty"`
	// value: the folders of the owner's home it shares at each start, by their path from the home.
	Mounts []string `json:"mounts,omitempty"`
	// value: the host key its first boot printed over the hypervisor's channel, which every later boot must print
	// again.
	HostKey string `json:"host_key,omitempty"`
	// value: the name a rename under way gives it, written before its guest is renamed and gone with the step that
	// moves the record; a record that holds one when no rename runs is put back whole under its own name.
	Renaming string `json:"renaming,omitempty"`
}

const unread = "unread"

var Document = schema.Document[Record]{
	Kind:    "machine-record",
	Address: "core/machine/machine/README.md",
	Root: schema.Object("a machine record", "One machine the engine of this Mac made.", func(r *Record, f *schema.Fields) {
		schema.Required(f, "name", &r.Name, schema.String(schema.Pattern(`^[a-z0-9][a-z0-9-]{0,62}$`, "small letters, digits and dashes")), "the name of the machine, the key of its record", schema.Label)
		schema.Required(f, "image", &r.Image, schema.String(schema.NonEmpty()), "the image it was made from", schema.Label)
		schema.Required(f, "system", &r.System, schema.Enum(schema.Word[string]{Value: "macos", Says: "macOS"}, schema.Word[string]{Value: "linux", Says: "Linux"}, schema.Word[string]{Value: unread, Says: "not read yet: the record is written before its machine is made, and a machine of an unread system counts as one running macOS"}), "the system it runs", schema.Label)
		schema.Required(f, "made", &r.Made, schema.String(schema.NonEmpty()), "when it was made, in UTC", schema.Label)
		schema.Optional(f, "ephemeral", &r.Ephemeral, schema.Bool(), "a throwaway, which a cleanup deletes once stopped; a machine is kept when it is left out", schema.Label)
		schema.Optional(f, "mounts", &r.Mounts, schema.List(schema.String(schema.NonEmpty()), schema.Unique()), "the folders of the owner's home it shares at each start, each by its path from the home; none when left out", schema.Label)
		schema.Optional(f, "host_key", &r.HostKey, schema.String(schema.Pattern(`^ssh-ed25519 [A-Za-z0-9+/]{68}$`, "the type ssh-ed25519, a space, then the key in base64")), "the host key its first lockdown printed, pinned; none before its first lockdown", schema.Label)
		schema.Optional(f, "renaming", &r.Renaming, schema.String(schema.Pattern(`^[a-z0-9][a-z0-9-]{0,62}$`, "small letters, digits and dashes")), "the name a rename under way gives it; a record that holds one when no rename runs is put back whole under its own name", schema.Label)
	}),
}

// value: a record as the memory keeps it: its kind, then its fields.
func Written(kept Record) ([]byte, error) {
	return json.Marshal(struct {
		Kind string `json:"kind"`
		Record
	}{Document.Kind, kept})
}

// value: the store of the machines the engine made, kept: a reset never reaches it, since a machine Spwn made is
// known as such only by its record.
var Store = record.Declare("machine.machines", record.Kept, Document)
