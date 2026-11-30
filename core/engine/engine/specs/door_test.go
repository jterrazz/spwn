package specs_test

import (
	"context"
	"encoding/json"
	"errors"
	"os"
	"slices"
	"testing"

	devices "spwn.sh/core/engine/device/contract"
	"spwn.sh/core/engine/device/specs/fake"
	"spwn.sh/core/engine/engine"
	configured "spwn.sh/core/engine/engine/specs/fake"
	"spwn.sh/core/kernel/confirmation"
	"spwn.sh/core/kernel/failure"
	"spwn.sh/extensions/example"
)

func TestNoChannelOpensTheCallsOfTheBook(t *testing.T) {
	core, err := engine.Over(configured.Configuration{}, &configured.Clock{}, engine.World{Project: t.TempDir()}, engine.Spaces{}, example.Extension())
	if err != nil {
		t.Fatal(err)
	}
	pair := func(channels string) error {
		in, _ := json.Marshal(devices.PairInput{Name: "phone", Key: fake.Device(), Channels: channels})
		for _, handler := range core.Calls {
			if handler.Meta().Name == devices.Pair.Name {
				_, err := handler.Invoke(confirmation.Given(context.Background()), in, nil)
				return err
			}
		}
		t.Fatal("the engine lists no devices.pair")
		return nil
	}
	if err := pair("devices"); failure.From(err).Mode.Code != devices.BadChannels.Code {
		t.Errorf("a device was paired for the calls of the book: %v", err)
	}
	if err := pair("extensions"); failure.From(err).Mode.Code != devices.BadChannels.Code {
		t.Errorf("a device was paired for the calls of this Mac alone: %v", err)
	}
	if err := pair("needs"); failure.From(err).Mode.Code != devices.NoKey.Code {
		t.Errorf("a channel of the engine: %v", err)
	}
	folder := t.TempDir()
	t.Chdir(folder)
	held, err := os.Open(folder)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = held.Close() })
	closed, err := core.Remember(context.Background(), int(held.Fd()))
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = closed() })
	for _, handler := range core.Calls {
		if handler.Meta().Name != devices.Show.Name {
			continue
		}
		out, err := handler.Invoke(context.Background(), nil, nil)
		if err != nil {
			t.Fatal(err)
		}
		if channels := out.(devices.Shown).Channels; slices.Contains(channels, "devices") || slices.Contains(channels, "extensions") || !slices.Contains(channels, "needs") {
			t.Errorf("this Mac shows the channels %v", channels)
		}
	}
	described, err := engine.Channels(core.Calls)
	if err != nil {
		t.Fatal(err)
	}
	for _, described := range described {
		if described.Channel == "devices" {
			t.Errorf("the hello announces the channel of the book: %+v", described)
		}
	}
}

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
