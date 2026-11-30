package plugin

import (
	"fmt"
	"slices"
	"strings"

	"spwn.sh/core/kernel/schema"
)

// value: the document of a plugin, its `entry.yaml`, as it is read: everything a plugin may hold and declare. Each
// key is a contribution point; an absent key is an absent contribution, and a key `Document` does not describe is
// refused.
type Manifest struct {
	Summary     string
	Internal    bool
	Provides    []string
	Requires    []string
	Permissions []string
	App         *App
	Settings    []Setting
	Skills      []Skill
	Service     *Service
}

type Service struct {
	Entry   []string
	Cookies *Cookies
}

type Cookies struct {
	Domains []string
	Names   []string
}

type App struct {
	Bundle   string
	Updates  string
	Installs []string
	Needs    []string
	Methods  []Method
}

type Method struct {
	OS     string
	Family string
	Needs  []string
	Apt    []string
	Cask   string
	Bun    string
	Script *Script
	Path   []string
}

// invariant: a method installs as root when the app or the method itself says `needs: sudo`; its steps are then admin
// steps, run through the one port of root.
func (a App) Root(method Method) bool {
	return slices.Contains(a.Needs, sudo.Value) || slices.Contains(method.Needs, sudo.Value)
}

type Script struct {
	URL string
	Run string
}

type Setting struct {
	Name    string
	Summary string
	Values  []string
	Files   []File
	Effect  bool
}

type File struct {
	From string
	To   string
}

type Skill struct {
	Name    string
	Summary string
	From    *Source
}

type Source struct {
	Repo string
}

func word(value, says string) schema.Word[string] {
	return schema.Word[string]{Value: value, Says: says}
}

var (
	name   = schema.String(schema.Pattern(`^[a-z][a-z0-9-]*$`, "lowercase letters, digits and dashes"))
	filled = schema.String(schema.NonEmpty())
	// value: a Library name: bare for a file of the owner, `@<source>/<name>` for one a source gives.
	reference = schema.String(schema.Pattern(`^(@[a-z][a-z0-9-]*/)?[a-z0-9][a-z0-9.-]*$`, "a Library name, bare or `@<source>/<name>`"))
	way       = schema.Enum(
		word("apt", "the names asked of apt"),
		word("cask", "the cask asked of Homebrew"),
		word("bun", "the name asked of Bun"),
		word("script", "a script, fetched or written here"),
		word("path", "the folders the system already holds the command in"),
	)
	// value: the need of an administrator's rights, as a manifest writes it.
	sudo = word("sudo", "the rights of an administrator")
	need = schema.Enum(sudo)
	// value: what a plugin needs granted in the machine it is installed on, each a consent the system of the machine
	// gives.
	permission = schema.Enum(
		word("accessibility", "drive the interface of the other apps"),
		word("screen-recording", "see what the screen shows"),
		word("full-disk-access", "read every file of the user"),
	)
)

// value: the one description of the manifest: its reading, its refusals, its page, its JSON Schema and the table of
// what it owes are all derived from it.
var Document = schema.Document[Manifest]{Kind: "plugin", Address: "docs/reference/plugin-manifest.md", Root: schema.Object(
	"a plugin", "The document of a plugin, its `<name>.yaml`: everything a plugin may hold and declare.",
	func(m *Manifest, f *schema.Fields) {
		schema.Required(f, "summary", &m.Summary, filled, "One sentence, which the store shows.", schema.Label)
		schema.Defaulted(f, "internal", &m.Internal, schema.Bool(), false, "Plumbing: a plugin the others require, which nobody picks from the store.", schema.Label)
		schema.Optional(f, "provides", &m.Provides, schema.List(name, schema.Unique()), "The commands a machine has once the plugin is on it.", schema.Effect)
		schema.Optional(f, "requires", &m.Requires, schema.List(reference, schema.Unique()), "The plugins put on the machine before this one, each by its Library name: `'@spwn/git'` for one that ships with Spwn.", schema.Link)
		schema.Optional(f, "permissions", &m.Permissions, schema.List(permission, schema.Unique()), "What the plugin needs granted in the machine, asked for when it is installed.", schema.Effect)
		schema.Optional(f, "app", &m.App, schema.Maybe(app), "The one app it installs, with the method that installs it on each system.", schema.Effect)
		schema.Optional(f, "settings", &m.Settings, schema.List(setting), "Named values of a machine, which the core sets, reads and takes back.", schema.Effect)
		schema.Optional(f, "skills", &m.Skills, schema.List(skill), "Files an agent reads to use what the plugin installs.", schema.Effect)
		schema.Optional(f, "service", &m.Service, schema.Maybe(service), "One service of the host shown to an agent as an ordinary command; no cookie and no secret is ever put on the machine.", schema.Effect)
	},
	schema.Rule("holds-something", "", func(m Manifest) string {
		if m.App == nil && len(m.Settings) == 0 && len(m.Skills) == 0 && m.Service == nil {
			return "it holds nothing: a plugin is an app, settings, skills, a service, or a mix of them"
		}
		return ""
	}),
	schema.Rule("service-provides", "service", func(m Manifest) string {
		if m.Service != nil && len(m.Provides) == 0 {
			return "its service is shown as no command: it provides the command a machine has for it"
		}
		return ""
	}),
), Retired: retired, Sentences: said}

// value: the words the manifest refused with before it was described, kept as they were for the faults they name;
// every other fault is said by the reading.
func said(f schema.Fault) string {
	listed := func(words []string) string { return "[" + strings.Join(words, " ") + "]" }
	switch f.Property() + " " + f.Rule {
	case "summary missing", "summary empty-text":
		return "it has no summary"
	case "service.entry too-few":
		return "its service has no entry: the command the host starts it with"
	case "service.cookies.domains too-few":
		return "the cookies of its service name no domain"
	case "app.methods too-few":
		return "its app has no method"
	case "app.installs no-word":
		return fmt.Sprintf("its app installs %q, which is no way of a method: %s", f.Text, listed(f.Words))
	case "app.methods none.system", "app.methods two.system":
		return fmt.Sprintf("the method %d of its app names one system, by `os` or by `family`", f.Item())
	case "app.methods none.way", "app.methods two.way":
		return fmt.Sprintf("the method %d of its app has the ways %s, and a method has exactly one of %s", f.Item(), listed(f.Has), listed(f.Arms))
	case "settings.name does-not-fit":
		return fmt.Sprintf("its setting %q is not named in lowercase letters, digits and dashes", f.Text)
	case "skills.name does-not-fit":
		return fmt.Sprintf("its skill %q is not named in lowercase letters, digits and dashes", f.Text)
	}
	return ""
}

var service = schema.Object("a service", "One service of the host a plugin shows inside the closed place an agent works in.",
	func(s *Service, f *schema.Fields) {
		schema.Required(f, "entry", &s.Entry, schema.List(filled, schema.AtLeast(1)), "The command line the host starts the service with, which then answers calls over MCP.", schema.Effect)
		schema.Optional(f, "cookies", &s.Cookies, schema.Maybe(cookies), "The cookies of a browser session the host keeps for the service; absent for a service that needs none.", schema.Effect)
	})

var cookies = schema.Object("cookies", "Which cookies of a browser session sign a service in.",
	func(c *Cookies, f *schema.Fields) {
		schema.Required(f, "domains", &c.Domains, schema.List(filled, schema.AtLeast(1)), "The sites the cookies are read from, each a domain.", schema.Effect)
		schema.Optional(f, "names", &c.Names, schema.List(filled), "The names of the cookies that are kept; none listed is every cookie of the domains.", schema.Effect)
	})

var app = schema.Object("an app", "The one app a plugin installs.",
	func(a *App, f *schema.Fields) {
		schema.Optional(f, "bundle", &a.Bundle, filled, "The name the app has among the applications of macOS.", schema.Effect)
		schema.Optional(f, "updates", &a.Updates, schema.Enum(word("self", "the app brings itself up to date")), "Who brings the app up to date.", schema.Effect)
		schema.Optional(f, "installs", &a.Installs, schema.List(way, schema.Unique()), "The ways this app gives the methods of the other plugins once it is installed.", schema.Effect)
		schema.Optional(f, "needs", &a.Needs, schema.List(need, schema.Unique()), "What installing asks of the machine, whatever the method.", schema.Effect)
		schema.Required(f, "methods", &a.Methods, schema.List(method, schema.AtLeast(1)), "How the app is installed, one method per system.", schema.Effect)
	})

var method = schema.Object("a method", "How an app is installed on one system.",
	func(m *Method, f *schema.Fields) {
		system := schema.ExactlyOne(f, "system", "names one system, by `os` or by `family`")
		schema.Arm(f, system, "os", &m.OS, schema.Enum(word("macos", "macOS"), word("any", "every system")), "The system the method is for.", schema.Effect)
		schema.Arm(f, system, "family", &m.Family, schema.Enum(word("debian", "Debian and its children"), word("linux", "every Linux")), "The family of systems the method is for.", schema.Effect)
		schema.Optional(f, "needs", &m.Needs, schema.List(need, schema.Unique()), "What this method asks of the machine.", schema.Effect)
		one := schema.ExactlyOne(f, "way", "has exactly one way")
		schema.Arm(f, one, "apt", &m.Apt, schema.List(filled, schema.AtLeast(1)), "A way: the names asked of apt.", schema.Effect)
		schema.Arm(f, one, "cask", &m.Cask, filled, "A way: the cask asked of Homebrew.", schema.Effect)
		schema.Arm(f, one, "bun", &m.Bun, filled, "A way: the name asked of Bun, which installs a command written for it.", schema.Effect)
		schema.Arm(f, one, "script", &m.Script, schema.Maybe(script), "A way: a script, fetched or written here.", schema.Effect)
		schema.Arm(f, one, "path", &m.Path, schema.List(filled, schema.AtLeast(1)), "A way: the folders the system already holds the command in.", schema.Effect)
	})

var script = schema.Object("a script", "A script that installs an app.",
	func(s *Script, f *schema.Fields) {
		source := schema.ExactlyOne(f, "source", "is fetched from a `url` or written as a `run`")
		schema.Arm(f, source, "url", &s.URL, filled, "The address the script is fetched from, then run.", schema.Effect)
		schema.Arm(f, source, "run", &s.Run, filled, "The command line run as it is written.", schema.Effect)
	})

var setting = schema.Object("a setting", "A named value of a machine, which the core sets, reads and takes back.",
	func(s *Setting, f *schema.Fields) {
		schema.Required(f, "name", &s.Name, name, "The name a person sets it by.", schema.Label)
		schema.Required(f, "summary", &s.Summary, filled, "One sentence.", schema.Label)
		schema.Optional(f, "values", &s.Values, schema.List(filled, schema.Unique()), "The values it takes; none listed is any text.", schema.Effect)
		schema.Optional(f, "files", &s.Files, schema.List(file), "The files setting it puts on the machine.", schema.Effect)
		schema.Defaulted(f, "effect", &s.Effect, schema.Bool(), false, "Whether setting it needs a procedure: the `effect.go` of the folder, which answers an `Effect` named after the setting.", schema.Effect)
	})

var file = schema.Object("a file", "One file a setting puts on a machine.",
	func(file *File, f *schema.Fields) {
		schema.Required(f, "from", &file.From, filled, "The file, from the folder of files the store keeps.", schema.Effect)
		schema.Required(f, "to", &file.To, filled, "Where it lands on the machine.", schema.Effect)
	})

var skill = schema.Object("a skill", "A file an agent reads to use what the plugin installs.",
	func(s *Skill, f *schema.Fields) {
		schema.Required(f, "name", &s.Name, name, "The name an agent finds it by.", schema.Label)
		schema.Required(f, "summary", &s.Summary, filled, "One sentence, which tells an agent when to read it.", schema.Label)
		schema.Optional(f, "from", &s.From, schema.Maybe(source), "Where the skill is taken from, when the plugin does not hold it.", schema.Link)
	})

var source = schema.Object("a source", "Where a skill is taken from.",
	func(s *Source, f *schema.Fields) {
		schema.Required(f, "repo", &s.Repo, schema.String(schema.Pattern(`^[\w.-]+/[\w.-]+$`, "a repository, as `owner/name`")), "The repository that holds the skill.", schema.Link)
	})
