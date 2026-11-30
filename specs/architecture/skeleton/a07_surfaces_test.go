package skeleton_test

import (
	"strings"
)

var fixturesA07 = []fixture{
	{surfaces, "a holder inside the API of extensions", func(f map[string]string) {
		f["core/extension/zone.yaml"] = strings.Replace(f["core/extension/zone.yaml"], "    - package\n", "    - package\n    - host\n", 1)
		f["core/extension/host/host.go"] = "package host\n\nimport _ \"spwn.sh/core/extension\"\n"
	}, "An API grows a holder"},
}
