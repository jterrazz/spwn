package specs_test

import (
	"context"
	"errors"
	"testing"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/device/specs/fake"
	"spwn.sh/core/engine/engine"
	configured "spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/extensions/example"
)

func TestEveryCallOfTheEngineIsRefusedToADeviceThisMacDidNotPair(t *testing.T) {
	core, err := engine.Over(configured.Configuration{}, &configured.Clock{}, engine.World{Project: t.TempDir()}, engine.Spaces{}, example.Extension())
	if err != nil {
		t.Fatal(err)
	}
	ctx := confirmation.Given(context.Background())
	behind := core.Door(core.Calls)
	if len(behind) != len(core.Calls) || len(behind) == 0 {
		t.Fatalf("the door holds %d of %d calls", len(behind), len(core.Calls))
	}
	for _, asked := range []context.Context{ctx, devices.Presenting(ctx, fake.Device())} {
		for _, handler := range behind {
			_, err := handler.Invoke(asked, nil, nil)
			var refused *failure.Error
			if !errors.As(err, &refused) || refused.Mode.Code != devices.Unpaired.Code {
				t.Errorf("%s answered a device this Mac did not pair: %v", handler.Meta().Name, err)
			}
		}
	}
}
