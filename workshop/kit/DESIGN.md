# Graphite for desktop tools

Operators use Graphite to find a machine, check its health and act on it. Start each screen with the current scope and one primary action. Keep system window controls clear of navigation.

## Visual rules

Use neutral surfaces in both appearances. A selected item needs a visible shape. Reserve saturated color for measurements, live status and risk. Give each status a text equivalent. Keep missing samples as gaps and distinguish unavailable data from zero.

## Interaction

Keep the same reading order when the window narrows. Compact tabs keep accessible names and reveal labels on focus and hover. Keyboard focus returns to the opener after a sheet closes. Reduced motion preserves the result of every action.

## Ownership

The shared web kit owns theme roles and common controls. The desktop adapter maps them to Spwn. Graphite components receive values and callbacks. Product code owns device selection and engine actions.

## Components

<!-- design:index:start -->

### Organisms

- **Chart** (`src/ui/organisms/chart/chart.tsx`): A measured series with axis labels, a threshold and inspectable samples. States: Gaps; Flat; Threshold.
- **EmptyState** (`src/ui/organisms/empty-state/empty-state.tsx`): Explain why a collection is empty and what can be done next. States: Filtered; Failed.
- **PageHead** (`src/ui/organisms/page-head/page-head.tsx`): A page title with optional metadata and actions. States: Described; Action.
- **Section** (`src/ui/organisms/section/section.tsx`): Group rows under a heading with an optional explanation. States: Bare; Padded; Described.
- **Tabs** (`src/ui/organisms/tabs/tabs.tsx`): Navigate between related sections without changing context. States: Templates; Images.

### Molecules

- **Gauge** (`src/ui/molecules/gauge/gauge.tsx`): Memory occupancy from a fraction between zero and one. States: Full; Zero; Critical.
- **HealthCount** (`src/ui/molecules/health-count/health-count.tsx`): Health as a fraction with accessible context. States: Failing.
- **Meter** (`src/ui/molecules/meter/meter.tsx`): Capacity and its readable equivalent. States: High; Empty.
- **Ring** (`src/ui/molecules/ring/ring.tsx`): Proportion of checks passing. Pair with counts. States: Partial; None.
- **RowText** (`src/ui/molecules/row-text/row-text.tsx`): The name of a row and its optional explanation. States: Detailed.
- **Row** (`src/ui/molecules/row/row.tsx`): One entry in a collection. Only actionable entries receive a callback. States: Tall; Interactive.
- **Segments** (`src/ui/molecules/segments/segments.tsx`): Choose one value from a short list. States: Files; Blocked.
- **ShareBar** (`src/ui/molecules/share-bar/share-bar.tsx`): Memory shares on one common scale. States: Reserved; Adding; Leaving; Empty.
- **SwitchRow** (`src/ui/molecules/switch-row/switch-row.tsx`): A setting that can be unavailable independently of its value. States: Off; Unavailable; Detailed.
- **TextField** (`src/ui/molecules/text-field/text-field.tsx`): One controlled text input with validation and a named hint. States: Disabled; Empty; Invalid; Hint.
- **Toast** (`src/ui/molecules/toast/toast.tsx`): A short acknowledgement of a completed action. States: Saved.
- **Trace** (`src/ui/molecules/trace/trace.tsx`): One slot per reading. Missing data stays blank. States: Gaps; Overload; Inspect.

### Atoms

- **Brand** (`src/ui/atoms/brand/brand.tsx`): The lowercase product name at the head of the workspace. States: Linked.
- **Button** (`src/ui/atoms/button/button.tsx`): Trigger one named action. Confirmation belongs to the caller. States: Disabled; Compact; Secondary; Danger; Quiet.
- **Chip** (`src/ui/atoms/chip/chip.tsx`): Short metadata or a reversible selection. States: Selected; Interactive.
- **Count** (`src/ui/atoms/count/count.tsx`): A count with a named unit. States: Zero; Large.
- **Dot** (`src/ui/atoms/dot/dot.tsx`): Pair a signal with visible state text. States: Settled; Loading; Error; Idle; Warning.
- **Keycap** (`src/ui/atoms/keycap/keycap.tsx`): Keyboard equivalent of an action. States: Enter; Escape.
- **Mascot** (`src/ui/atoms/mascot/mascot.tsx`): The ghost the tools of the studio share, beside the name of each. States: Alone.
- **SearchButton** (`src/ui/atoms/search-button/search-button.tsx`): Open command search in the sidebar or the collapsed workspace. States: Sidebar; Compact.
- **Tag** (`src/ui/atoms/tag/tag.tsx`): Filter by a label. States: Long.

<!-- design:index:end -->
