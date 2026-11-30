package plugin_test

import (
	"slices"
	"strings"
	"testing"

	"spwn.sh/core/plugin"
)

const (
	whole = "kind: plugin\n" +
		"name: editor\n" +
		"summary: 'An editor.'\n" +
		"app:\n" +
		"    installs: [cask]\n" +
		"    methods:\n" +
		"        - os: macos\n" +
		"          cask: editor\n" +
		"settings:\n" +
		"    - name: editor-theme\n" +
		"      summary: 'Its theme.'\n" +
		"skills:\n" +
		"    - name: editor\n" +
		"      summary: 'Use the editor.'\n"
	served = "kind: plugin\n" +
		"name: notes\n" +
		"summary: 'The notes of a team.'\n" +
		"provides: [notes]\n" +
		"service:\n" +
		"    entry: [node, index.js]\n" +
		"    cookies:\n" +
		"        domains: [notes.example]\n" +
		"        names: [session]\n"
)

func with(document, old, new string) string {
	if !strings.Contains(document, old) {
		panic("the document does not hold " + old)
	}
	return strings.Replace(document, old, new, 1)
}

// invariant: a manifest is shelved only when it is read whole, and each refusal says where and what, in these words:
// the twenty cases the manifest had before it was described keep their sentences word for word, but the number it no
// longer carries.
func TestAManifestIsShelvedOnlyWhenItIsReadWhole(t *testing.T) {
	for _, c := range []struct {
		does  string
		given string
		says  []string
	}{
		{"a whole manifest", whole, nil},
		{"settings alone", "kind: plugin\nname: editor\nsummary: 'An editor.'\nsettings:\n    - name: editor-theme\n      summary: 'Its theme.'\n", nil},
		{"a number, which a manifest no longer carries", "manifest: 2\n" + whole, []string{"1:1: `manifest` is no key of a plugin now: a plugin says its kind and no number, so remove the line"}},
		{"another kind", with(whole, "kind: plugin", "kind: kit"), []string{"1:1: its kind is not `plugin`"}},
		{"no kind", with(whole, "kind: plugin\n", ""), []string{"1:1: it has no `kind`: a plugin opens with `kind: plugin`"}},
		{"a name with a capital", with(whole, "name: editor\n", "name: Editor\n"), []string{"2:7: its name is not lowercase letters, digits and dashes"}},
		{"no summary", with(whole, "'An editor.'", "''"), []string{"3:10: it has no summary"}},
		{"nothing held", "kind: plugin\nname: editor\nsummary: 'An editor.'\n", []string{"1:1: it holds nothing: a plugin is an app, settings, skills, a service, or a mix of them"}},
		{"a service alone", served, nil},
		{"a service that needs no cookie", with(served, "    cookies:\n        domains: [notes.example]\n        names: [session]\n", ""), nil},
		{"a service with no entry", with(served, "[node, index.js]", "[]"), []string{"6:12: its service has no entry: the command the host starts it with"}},
		{"a service shown as no command", with(served, "provides: [notes]\n", ""), []string{"4:1: its service is shown as no command: it provides the command a machine has for it"}},
		{"cookies of no domain", with(served, "[notes.example]", "[]"), []string{"8:18: the cookies of its service name no domain"}},
		{"an app with no method", with(whole, "    methods:\n        - os: macos\n          cask: editor\n", "    methods: []\n"), []string{"6:14: its app has no method"}},
		{"an app that installs an unknown way", with(whole, "[cask]", "[snap]"), []string{"5:16: its app installs \"snap\", which is no way of a method: [apt cask bun script path]"}},
		{"a method for no system", with(whole, "        - os: macos\n          cask: editor\n", "        - cask: editor\n"), []string{"7:11: the method 1 of its app names one system, by `os` or by `family`"}},
		{"a method for two systems", with(whole, "          cask: editor\n", "          cask: editor\n          family: linux\n"), []string{"9:11: the method 1 of its app names one system, by `os` or by `family`"}},
		{"a method with no way", with(whole, "          cask: editor\n", ""), []string{"7:11: the method 1 of its app has the ways [], and a method has exactly one of [apt cask bun script path]"}},
		{"a method with two ways", with(whole, "          cask: editor\n", "          cask: editor\n          bun: editor\n"), []string{"9:11: the method 1 of its app has the ways [cask bun], and a method has exactly one of [apt cask bun script path]"}},
		{"a setting with no name", with(whole, "name: editor-theme", "name: ''"), []string{"10:13: its setting \"\" is not named in lowercase letters, digits and dashes"}},
		{"a skill with no name", with(whole, "    - name: editor\n", "    - name: ''\n"), []string{"13:13: its skill \"\" is not named in lowercase letters, digits and dashes"}},
		{"a permission that is none", whole + "permissions: [screen-recordin]\n", []string{"15:15: `permissions[0]` is `screen-recordin`, and it is one of `accessibility`, `screen-recording`, `full-disk-access`; the nearest is `screen-recording`"}},
		{"three things wrong at once", with(with(whole, "summary: 'An editor.'", "sumary: 'An editor.'"), "[cask]", "cask") + "permissions: accessibility\n", []string{
			"1:1: it has no summary",
			"3:1: `sumary` is no key of a plugin; the nearest is `summary`",
			"5:15: `app.installs` is text, where a list is expected",
			"15:14: `permissions` is text, where a list is expected",
		}},
	} {
		_, _, refusals := plugin.Document.Parse("entry.yaml", []byte(c.given))
		if got := refusals.Sentences(); !slices.Equal(got, c.says) {
			t.Errorf("%s:\n got %q\nwant %q", c.does, got, c.says)
		}
	}
}

// invariant: a refusal names its file, its line, its column and the nearest key or word, below the root as at it; a
// `format:` line is no key anywhere; and nothing under the retired `manifest` is read, whatever it holds.
func TestARefusalSaysItsFileItsPlaceAndTheNearestName(t *testing.T) {
	given := "format: 2\n" +
		"kind: plugin\n" +
		"name: editor\n" +
		"sumary: 'An editor.'\n" +
		"app:\n" +
		"    format: 2\n" +
		"    installs: [cask]\n" +
		"    methods:\n" +
		"        - os: macos\n" +
		"          cak: editor\n" +
		"permissions: [screen-recordin]\n" +
		"manifest: {format: 2, kind: [plugin]}\n"
	want := "zed/entry.yaml:1:1: it has no summary\n" +
		"zed/entry.yaml:1:1: `format` is no key of a plugin\n" +
		"zed/entry.yaml:4:1: `sumary` is no key of a plugin; the nearest is `summary`\n" +
		"zed/entry.yaml:6:5: `app.format` is no key of an app\n" +
		"zed/entry.yaml:9:11: the method 1 of its app has the ways [], and a method has exactly one of [apt cask bun script path]\n" +
		"zed/entry.yaml:10:11: `app.methods[0].cak` is no key of a method; the nearest is `cask`\n" +
		"zed/entry.yaml:11:15: `permissions[0]` is `screen-recordin`, and it is one of `accessibility`, `screen-recording`, `full-disk-access`; the nearest is `screen-recording`\n" +
		"zed/entry.yaml:12:1: `manifest` is no key of a plugin now: a plugin says its kind and no number, so remove the line\n" +
		"every key it reads: docs/reference/plugin-manifest.md"
	_, _, refusals := plugin.Document.Parse("zed/entry.yaml", []byte(given))
	if got := refusals.Error(); got != want {
		t.Errorf("got:\n%s\nwant:\n%s", got, want)
	}
	nearest := make([]string, len(refusals))
	for i, refusal := range refusals {
		nearest[i] = refusal.Nearest
	}
	if want := []string{"", "", "summary", "", "", "cask", "screen-recording", ""}; !slices.Equal(nearest, want) {
		t.Errorf("the nearest names: got %q, want %q", nearest, want)
	}
}

// invariant: what is read is the manifest: the permissions a plugin needs granted, in the order it writes them.
func TestAManifestSaysThePermissionsItNeeds(t *testing.T) {
	read, _, refusals := plugin.Document.Parse("entry.yaml", []byte(whole+"permissions: [accessibility, screen-recording]\n"))
	if len(refusals) > 0 {
		t.Fatal(refusals)
	}
	if !slices.Equal(read.Permissions, []string{"accessibility", "screen-recording"}) || read.App.Methods[0].Cask != "editor" || read.Internal {
		t.Errorf("read %+v", read)
	}
	refused := plugin.Document.Parse
	if _, _, refusals := refused("zed/entry.yaml", []byte(with(whole, "name: editor\n", "nam: editor\n"))); !strings.HasSuffix(refusals.Error(), "\nevery key it reads: docs/reference/plugin-manifest.md") || !strings.HasPrefix(refusals.Error(), "zed/entry.yaml:1:1: it has no `name`\nzed/entry.yaml:2:1: `nam` is no key of a plugin; the nearest is `name`\n") {
		t.Errorf("a refusal names its file, and ends on the page of the manifest: %q", refusals.Error())
	}
}

// invariant: a method's steps are admin steps when the app or that method says `needs: sudo`, and no other's are.
func TestAMethodRunsAsRootWhereItsManifestNeedsSudo(t *testing.T) {
	document := with(with(whole, "          cask: editor\n", "          cask: editor\n          needs: [sudo]\n        - os: any\n          apt: [editor]\n"), "    installs: [cask]\n", "    installs: [cask, apt]\n")
	read, _, refusals := plugin.Document.Parse("entry.yaml", []byte(document))
	if len(refusals) > 0 {
		t.Fatal(refusals)
	}
	if !read.App.Root(read.App.Methods[0]) || read.App.Root(read.App.Methods[1]) {
		t.Errorf("by its method: got %v and %v, want true and false", read.App.Root(read.App.Methods[0]), read.App.Root(read.App.Methods[1]))
	}
	everywhere, _, refusals := plugin.Document.Parse("entry.yaml", []byte(with(document, "    installs: [cask, apt]\n", "    installs: [cask, apt]\n    needs: [sudo]\n")))
	if len(refusals) > 0 {
		t.Fatal(refusals)
	}
	if !everywhere.App.Root(everywhere.App.Methods[1]) {
		t.Error("an app that needs sudo installs as root by every method")
	}
}
