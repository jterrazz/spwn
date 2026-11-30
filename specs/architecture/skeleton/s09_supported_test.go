package skeleton_test

import (
	"strings"
)

var fixturesS09 = []fixture{
	{supported, "a proof that is owed, with no case and no pending line", func(f map[string]string) {
		f["core/plugin/specs/schema/pending.txt"] = strings.Replace(f["core/plugin/specs/schema/pending.txt"], "plugin permissions effect\n", "", 1)
	}, "core/plugin/specs/schema/pending.txt: `plugin permissions effect` is owed: no case proves it, and no line says it is pending", "A property is neither proved nor pending"},
}
