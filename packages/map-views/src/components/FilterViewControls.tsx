import { useMemo } from 'react';
import type { resolveFilterViewParameters } from 'structured-context/api';
import type { FilterViewMode } from '../core/definition';
import { ActionSurface, MultiSelectDropdown, SelectControl, ToolbarRow } from './ControlPrimitives';

export type FilterParameterSpec = ReturnType<typeof resolveFilterViewParameters>[number];

export type FilterParameterValues = Readonly<Record<string, readonly string[]>>;

type Props = {
  /** Resolved parameter specs for the active filter view (from `resolveFilterViewParameters`). */
  parameters: readonly FilterParameterSpec[];
  /** Current selected values per parameter name. */
  values: FilterParameterValues;
  /** Active presentation mode: show only matches (`filter`) or emphasise matches (`highlight`). */
  mode: FilterViewMode;
  onChange: (name: string, values: string[]) => void;
  onModeChange: (mode: FilterViewMode) => void;
  /** Filter views available in the current space/schema; when provided with `onViewChange`, renders a view selector. */
  availableViews?: readonly string[];
  /** Currently selected filter view name, or undefined for none. */
  viewName?: string;
  onViewChange?: (name: string | undefined) => void;
};

/**
 * Toolbar controls for a map view's filter view: an optional view selector, a compact searchable
 * multi-select dropdown per parameter, and a Filter / Highlight mode toggle.
 */
export function FilterViewControls({
  parameters,
  values,
  mode,
  onChange,
  onModeChange,
  availableViews,
  viewName,
  onViewChange,
}: Props) {
  const isMissingView = Boolean(viewName && availableViews && !availableViews.includes(viewName));
  const showSelector = Boolean(onViewChange && ((availableViews && availableViews.length > 0) || isMissingView));
  const active = onViewChange ? Boolean(viewName && !isMissingView) : true;

  const viewOptions = useMemo(() => {
    const opts: { value: string; label: string; disabled?: boolean }[] = [{ value: '', label: 'None' }];
    if (isMissingView && viewName) {
      opts.push({ value: viewName, label: `${viewName} (unavailable)`, disabled: true });
    }
    for (const name of availableViews ?? []) {
      opts.push({ value: name, label: name });
    }
    return opts;
  }, [availableViews, isMissingView, viewName]);

  if (!showSelector && !active) return null;

  return (
    <ToolbarRow>
      {showSelector && onViewChange && (
        <div className="mv:flex mv:items-center mv:gap-1.5">
          <SelectControl
            label="Filter view"
            value={viewName ?? ''}
            options={viewOptions}
            onChange={(next) => onViewChange(next || undefined)}
          />
        </div>
      )}
      {active &&
        parameters.map((param) => (
          <MultiSelectDropdown
            key={param.name}
            label={param.title}
            options={param.options}
            selected={values[param.name] ?? []}
            onChange={(next) => onChange(param.name, next)}
          />
        ))}
      {active && <ModeToggle mode={mode} onChange={onModeChange} />}
    </ToolbarRow>
  );
}

function ModeToggle({ mode, onChange }: { mode: FilterViewMode; onChange: (mode: FilterViewMode) => void }) {
  const options: { value: FilterViewMode; label: string }[] = [
    { value: 'filter', label: 'Filter' },
    { value: 'highlight', label: 'Highlight' },
  ];
  return (
    <div
      role="radiogroup"
      aria-label="Filter view mode"
      data-mv-part="mode-toggle"
      className="mv:inline-flex mv:overflow-hidden mv:rounded mv:border mv:border-edge mv:bg-surface mv:text-xs"
    >
      {options.map((opt) => {
        const active = mode === opt.value;
        return (
          <ActionSurface
            key={opt.value}
            role="radio"
            aria-checked={active}
            data-mv-part="mode-option"
            data-active={active ? '' : undefined}
            onActivate={() => onChange(opt.value)}
            className={`mv:px-2 mv:py-1 mv:select-none ${
              active ? 'mv:bg-accent/15 mv:font-medium mv:text-accent' : 'mv:text-muted mv:hover:text-ink'
            }`}
          >
            {opt.label}
          </ActionSurface>
        );
      })}
    </div>
  );
}
