package catalog

const GrantsDir = ".config/station/grants" // value: where a VM keeps the environment files of the programs granted to it, from its home; the zsh block sources every `*.env` in it.

var GuestPath = `export PATH="` + homeBins() + `:$HOME/.local/share/mise/shims:/opt/homebrew/bin:$PATH"` // value: the PATH a delivery line runs under inside a VM, so it finds the program a non-interactive shell would not, a macOS guest's Homebrew among them.

const guestPathKey = "{path}" // value: what a package's `inject` or `remove` line writes where GuestPath stands.

// value: how a password granted for a program reaches it inside a VM, as
// its package says it under `grant:`.

type Delivery struct {
	// value: the program's wire name, its package's sign-in's.
	Program string `yaml:"-"`
	// value: the variables an environment-file program reads a token from,
	// one per kind; empty for a program that keeps the token in its own
	// store.
	Env []EnvVar `yaml:"env,omitempty"`
	// value: the shell lines that write the token read on stdin into the
	// program's own store, and that delete it; empty for an
	// environment-file program, whose file station writes and deletes.
	Inject string `yaml:"inject,omitempty"`
	Remove string `yaml:"remove,omitempty"`
	// value: the command on this Mac that prints the token its sign-in left,
	// empty when that token cannot be taken.
	Capture []string `yaml:"capture,omitempty"`
	// value: the kind of the token Capture prints, by the wire name of a
	// key kind; empty when nothing can be captured.
	CaptureKind string `yaml:"capture-kind,omitempty"`
	// value: the kinds a token typed for the program may be, the first the
	// one offered by default, by the wire name of a key kind.
	Kinds []string `yaml:"kinds"`
	// value: the variable that moves the program's own store, its sign-in
	// among it, to another folder (or to another file); the one an
	// agent that is not given the program has pointed at an empty one of
	// its own (ADR-022).
	Store string `yaml:"store,omitempty"`
}

type EnvVar struct {
	// value: a key kind by its wire name, and the variable a token of that
	// kind is exported as.
	Kind string `yaml:"kind"`
	Name string `yaml:"name"`
}

func (d Delivery) EnvOf(kind string) string {
	// value: the variable a token of the kind is exported as, empty when the
	// program names none for it.
	for _, v := range d.Env {
		if v.Kind == kind {
			return v.Name
		}
	}
	return ""
}
