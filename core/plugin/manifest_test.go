package plugin_test

import (
	"testing"

	"spwn.sh/core/plugin"
)

func TestAManifestIsShelvedOnlyWhenItIsSound(t *testing.T) {
	whole := func(change func(*plugin.Manifest)) plugin.Manifest {
		m := plugin.Manifest{
			Manifest: plugin.API, Kind: "plugin", Name: "editor", Summary: "An editor.",
			App:      &plugin.App{Installs: []string{"cask"}, Methods: []plugin.Method{{OS: "macos", Cask: "editor"}}},
			Settings: []plugin.Setting{{Name: "editor-theme"}},
			Skills:   []plugin.Skill{{Name: "editor"}},
		}
		change(&m)
		return m
	}
	for _, c := range []struct {
		does  string
		given plugin.Manifest
		says  string
	}{
		{"a whole manifest", whole(func(*plugin.Manifest) {}), ""},
		{"settings alone", whole(func(m *plugin.Manifest) { m.App, m.Skills = nil, nil }), ""},
		{"another number", whole(func(m *plugin.Manifest) { m.Manifest = 0 }), "it says `manifest: 0`, and the plugin API is 1"},
		{"another kind", whole(func(m *plugin.Manifest) { m.Kind = "kit" }), "its kind is not `plugin`"},
		{"a name with a capital", whole(func(m *plugin.Manifest) { m.Name = "Editor" }), "its name is not lowercase letters, digits and dashes"},
		{"no summary", whole(func(m *plugin.Manifest) { m.Summary = "" }), "it has no summary"},
		{"nothing held", whole(func(m *plugin.Manifest) { m.App, m.Settings, m.Skills = nil, nil, nil }), "it holds nothing: a plugin is an app, settings, skills, or a mix of them"},
		{"an app with no method", whole(func(m *plugin.Manifest) { m.App.Methods = nil }), "its app has no method"},
		{"an app that installs an unknown way", whole(func(m *plugin.Manifest) { m.App.Installs = []string{"snap"} }), `its app installs "snap", which is no way of a method: [apt cask bun script path]`},
		{"a method for no system", whole(func(m *plugin.Manifest) { m.App.Methods[0].OS = "" }), "the method 1 of its app names one system, by `os` or by `family`"},
		{"a method for two systems", whole(func(m *plugin.Manifest) { m.App.Methods[0].Family = "linux" }), "the method 1 of its app names one system, by `os` or by `family`"},
		{"a method with no way", whole(func(m *plugin.Manifest) { m.App.Methods[0].Cask = "" }), "the method 1 of its app has the ways [], and a method has exactly one of [apt cask bun script path]"},
		{"a method with two ways", whole(func(m *plugin.Manifest) { m.App.Methods[0].Bun = "editor" }), "the method 1 of its app has the ways [cask bun], and a method has exactly one of [apt cask bun script path]"},
		{"a setting with no name", whole(func(m *plugin.Manifest) { m.Settings[0].Name = "" }), `its setting "" is not named in lowercase letters, digits and dashes`},
		{"a skill with no name", whole(func(m *plugin.Manifest) { m.Skills[0].Name = "" }), `its skill "" is not named in lowercase letters, digits and dashes`},
	} {
		said := ""
		if err := c.given.Sound(); err != nil {
			said = err.Error()
		}
		if said != c.says {
			t.Errorf("%s: got %q, want %q", c.does, said, c.says)
		}
	}
}
