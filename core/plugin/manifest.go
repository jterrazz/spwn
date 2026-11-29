package plugin

import (
	"errors"
	"fmt"
	"regexp"
	"slices"
)

// value: the document of a plugin, its `entry.yaml`: everything a plugin may hold and declare. Each key is a
// contribution point; an absent key is an absent contribution, and a key that is not here is refused.
type Manifest struct {
	// invariant: the number of this API, `API`.
	Manifest int `yaml:"manifest"`
	// invariant: always `plugin`, the size of the store it is.
	Kind string `yaml:"kind"`
	// invariant: lowercase letters, digits and dashes, and the name of its folder.
	Name string `yaml:"name"`
	// invariant: one sentence, which the store shows.
	Summary string `yaml:"summary"`
	// value: plumbing: a plugin the others require, which nobody picks from the store.
	Internal bool `yaml:"internal"`
	// value: the commands a machine has once the plugin is on it.
	Provides []string `yaml:"provides"`
	// value: the plugins put on the machine before this one, each by its name.
	Requires []string  `yaml:"requires"`
	App      *App      `yaml:"app"`
	Settings []Setting `yaml:"settings"`
	Skills   []Skill   `yaml:"skills"`
}

// value: the one app a plugin installs, with the method that installs it on each system.
type App struct {
	// value: the name the app has among the applications of macOS.
	Bundle string `yaml:"bundle"`
	// value: who brings the app up to date: `self` for an app that does it alone.
	Updates string `yaml:"updates"`
	// value: the ways this app gives the methods of the other plugins once it is installed, each a way of `Method`.
	Installs []string `yaml:"installs"`
	// value: what installing asks of the machine, whatever the method: `sudo`.
	Needs   []string `yaml:"needs"`
	Methods []Method `yaml:"methods"`
}

// value: how an app is installed on one system: the system, said by `os` or by `family`, and exactly one way among
// `apt`, `cask`, `bun`, `script` and `path`.
type Method struct {
	// value: the system the method is for: `macos`, or `any`.
	OS string `yaml:"os"`
	// value: the family of systems the method is for: `debian`, `linux`.
	Family string `yaml:"family"`
	// value: what this method asks of the machine: `sudo`.
	Needs []string `yaml:"needs"`
	// value: a way: the names asked of apt.
	Apt []string `yaml:"apt"`
	// value: a way: the cask asked of Homebrew.
	Cask string `yaml:"cask"`
	// value: a way: the name asked of Bun, which installs a command written for it.
	Bun string `yaml:"bun"`
	// value: a way: a script, fetched or written here.
	Script *Script `yaml:"script"`
	// value: a way: the folders the system already holds the command in.
	Path []string `yaml:"path"`
}

// value: a script that installs an app: one fetched from an address, or one command line run as it is written.
type Script struct {
	// value: the address the script is fetched from, then run.
	URL string `yaml:"url"`
	// value: the command line run as it is written.
	Run string `yaml:"run"`
}

// value: a named value of a machine, which the core sets, reads and takes back.
type Setting struct {
	// invariant: lowercase letters, digits and dashes; the name a person sets it by.
	Name string `yaml:"name"`
	// invariant: one sentence.
	Summary string `yaml:"summary"`
	// value: the values it takes; none listed is any text.
	Values []string `yaml:"values"`
	// value: the files setting it puts on the machine.
	Files []File `yaml:"files"`
	// value: whether setting it needs a procedure: the `effect.go` of the folder, which answers an `Effect` named
	// after the setting.
	Effect bool `yaml:"effect"`
}

// value: one file a setting puts on a machine: where it is taken from, and where it lands.
type File struct {
	// value: the file, from the folder of files the store keeps.
	From string `yaml:"from"`
	// value: where it lands on the machine.
	To string `yaml:"to"`
}

// value: a file an agent reads to use what the plugin installs.
type Skill struct {
	// invariant: lowercase letters, digits and dashes; the name an agent finds it by.
	Name string `yaml:"name"`
	// invariant: one sentence, which tells an agent when to read it.
	Summary string  `yaml:"summary"`
	From    *Source `yaml:"from"`
}

// value: where a skill is taken from, when the plugin does not hold it.
type Source struct {
	// value: the repository that holds the skill, as `owner/name`.
	Repo string `yaml:"repo"`
}

var (
	named = regexp.MustCompile(`^[a-z][a-z0-9-]*$`)
	ways  = []string{"apt", "cask", "bun", "script", "path"}
)

func (m Method) given() []string {
	has := map[string]bool{"apt": len(m.Apt) > 0, "cask": m.Cask != "", "bun": m.Bun != "", "script": m.Script != nil, "path": len(m.Path) > 0}
	return slices.DeleteFunc(slices.Clone(ways), func(way string) bool { return !has[way] })
}

// invariant: a manifest the store can shelve is written for this API, is a plugin by kind, has a name and a summary,
// and holds at least one of an app, settings and skills. Each method of its app names one system and has exactly one
// way; each way its app installs is a way of a method; each setting and each skill has a name.
func (m Manifest) Sound() error {
	switch {
	case m.Manifest != API:
		return fmt.Errorf("it says `manifest: %d`, and the plugin API is %d", m.Manifest, API)
	case m.Kind != "plugin":
		return errors.New("its kind is not `plugin`")
	case !named.MatchString(m.Name):
		return errors.New("its name is not lowercase letters, digits and dashes")
	case m.Summary == "":
		return errors.New("it has no summary")
	case m.App == nil && len(m.Settings) == 0 && len(m.Skills) == 0:
		return errors.New("it holds nothing: a plugin is an app, settings, skills, or a mix of them")
	}
	if m.App != nil {
		if len(m.App.Methods) == 0 {
			return errors.New("its app has no method")
		}
		for _, way := range m.App.Installs {
			if !slices.Contains(ways, way) {
				return fmt.Errorf("its app installs %q, which is no way of a method: %v", way, ways)
			}
		}
		for i, method := range m.App.Methods {
			if (method.OS == "") == (method.Family == "") {
				return fmt.Errorf("the method %d of its app names one system, by `os` or by `family`", i+1)
			}
			if given := method.given(); len(given) != 1 {
				return fmt.Errorf("the method %d of its app has the ways %v, and a method has exactly one of %v", i+1, given, ways)
			}
		}
	}
	for _, setting := range m.Settings {
		if !named.MatchString(setting.Name) {
			return fmt.Errorf("its setting %q is not named in lowercase letters, digits and dashes", setting.Name)
		}
	}
	for _, skill := range m.Skills {
		if !named.MatchString(skill.Name) {
			return fmt.Errorf("its skill %q is not named in lowercase letters, digits and dashes", skill.Name)
		}
	}
	return nil
}
