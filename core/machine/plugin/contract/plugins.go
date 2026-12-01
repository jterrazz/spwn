package contract

import (
	"spwn.sh/core/kernel/call"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/core/kernel/schema"
)

// value: what one install of a plugin's app holds on a machine, as the engine's memory keeps it: the machine, the
// plugin, the way its method installs by, every name it asked of its manager, and those of them the machine did not
// hold before, the only ones a removal may take, the digest of the app it ran, its source, and for a script fetched
// from its address the digest of the body it ran.
type Install struct {
	Machine string   `json:"machine"`
	Plugin  string   `json:"plugin"`
	Way     string   `json:"way"`
	Names   []string `json:"names"`
	Added   []string `json:"added"`
	Source  string   `json:"source"`
	Body    string   `json:"body,omitempty"`
}

var digest = schema.String(schema.Pattern(`^sha256:[0-9a-f]{64}$`, "a sha256 digest"))

var name = schema.String(schema.NonEmpty())

// invariant: a record names its machine, its plugin, its way and at least one name: an empty record is unfit, and is
// never read as one that added nothing.
var InstallDocument = schema.Document[Install]{Kind: "install", Address: "core/machine/plugin/README.md", Root: schema.Object("an install record", "What one install of a plugin's app asked of its manager, and what of it the machine did not hold before.", func(i *Install, f *schema.Fields) {
	schema.Required(f, "machine", &i.Machine, name, "the machine the plugin is installed on", schema.Label)
	schema.Required(f, "plugin", &i.Plugin, name, "the plugin, by its Library name", schema.Label)
	schema.Required(f, "way", &i.Way, schema.String(schema.Pattern(`^(apt|cask|script)$`, "a way that keeps a record: apt, cask or script")), "the way its method installs by", schema.Label)
	schema.Required(f, "names", &i.Names, schema.List(name, schema.AtLeast(1), schema.Unique()), "every name the method asked of its manager; for a script, the address it fetched or the words it ran", schema.Label)
	schema.Required(f, "added", &i.Added, schema.List(name, schema.Unique()), "the names the machine did not hold before the install, the only ones a removal takes; none for a script, whose writes are not declared", schema.Label)
	schema.Required(f, "source", &i.Source, digest, "the digest of the plugin's app the install ran, which a later install or update must find again", schema.Label)
	schema.Optional(f, "body", &i.Body, digest, "the digest of the body a script fetched from its address and ran, which a later install or update must fetch again", schema.Label)
})}

// value: one plugin as a machine carries it: its name, the way it was installed by, and what its install added.
type Carried struct {
	Plugin string   `json:"plugin"`
	Way    string   `json:"way"`
	Names  []string `json:"names"`
	Added  []string `json:"added"`
}

type Carries struct {
	Machine string    `json:"machine"`
	Plugins []Carried `json:"plugins"`
}

type ListInput struct {
	All string `json:"all" call:"switch" help:"unfold every group"`
}

type ShowInput struct {
	Plugin string `json:"plugin" call:"argument" help:"a Library name"`
}

// value: one plugin of the Library on a machine: whether it is installed, by which way, the method chosen for the
// machine's system, what it requires, and what its install added.
type Shown struct {
	Plugin    string   `json:"plugin"`
	Summary   string   `json:"summary"`
	Installed bool     `json:"installed"`
	Way       string   `json:"way"`
	Requires  []string `json:"requires"`
	Names     []string `json:"names"`
	Added     []string `json:"added"`
}

type PluginsInput struct {
	Plugins string `json:"plugin" call:"words" help:"Library names"`
}

type UpdateInput struct {
	Plugins string `json:"plugin" call:"words" help:"only these"`
	Manager string `json:"manager" call:"flag" help:"update everything one installer holds; not with names"`
}

type MoveInput struct {
	Plugin string `json:"plugin" call:"argument" help:"a Library name"`
	To     string `json:"to" call:"flag" help:"the method to move to"`
}

// value: one step that ran, the words a person approved, whether it ran as root, and the files it said it may change,
// or why it could not say them.
type Done struct {
	Plugin  string   `json:"plugin"`
	Does    string   `json:"does"`
	Root    bool     `json:"root,omitempty"`
	Writes  []string `json:"writes"`
	Unknown string   `json:"unknown,omitempty"`
}

type Changed struct {
	Machine string `json:"machine"`
	Steps   []Done `json:"steps"`
}

var reading = []failure.Mode{Unknown, Unfit, Cycle, NoMethod, RecordUnreadable}

var acting = []failure.Mode{Unknown, Unfit, Cycle, NoMethod, RecordUnreadable, RecordUnwritten, RootRefused, RootKept, StepFailed, Widens, NotInstalled, UnknownWrites, Escalates, SourceChanged, ScriptTooLarge}

var List = call.Declaration[ListInput, Carries]{
	Name:    "plugins.list",
	Summary: "List what a machine carries, by attention: updates, failed, not managed, then what is fine, folded.",
	Example: "plugins list --all",
	Errors:  []failure.Mode{RecordUnreadable},
}

var Show = call.Declaration[ShowInput, Shown]{
	Name:    "plugins.show",
	Summary: "Show one plugin on a machine: installed or not, by which method, its version and the newest, what it brings, which files it writes.",
	Example: "plugins show @spwn/git",
	Errors:  reading,
}

var InstallOf = call.Declaration[PluginsInput, Changed]{
	Name:    "plugins.install",
	Summary: "Install plugins on a machine, with what each requires, saying each step and each file written before it happens.",
	Example: "plugins install @spwn/git --confirm @spwn/git",
	Errors:  acting,
	Names:   "plugin",
	Confirm: func(in PluginsInput) confirmation.Action {
		return confirmation.Action{Consequence: in.Plugins + " and what it requires is installed on the machine, a script among them running what it alone says"}
	},
}

var Update = call.Declaration[UpdateInput, Changed]{
	Name:    "plugins.update",
	Summary: "Update the plugins that have a newer version; bare, all of them.",
	Example: "plugins update",
	Errors:  acting,
	Acts:    true,
}

var Remove = call.Declaration[PluginsInput, Changed]{
	Name:    "plugins.remove",
	Summary: "Uninstall plugins from a machine. What you changed by hand in their files stays.",
	Example: "plugins remove @spwn/zed --yes",
	Errors:  acting,
	Confirm: func(in PluginsInput) confirmation.Action {
		return confirmation.Action{Consequence: "what " + in.Plugins + " installed is removed from the machine"}
	},
}

var Move = call.Declaration[MoveInput, Changed]{
	Name:    "plugins.move",
	Summary: "Switch an installed plugin to another of its install methods, installing the new copy before removing the old.",
	Example: "plugins move @spwn/git --to brew",
	Errors:  append([]failure.Mode{NoWay}, acting...),
	Acts:    true,
}
