import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { resolveFilterViewParameters } from 'structured-context/api';
import type { FilterViewMode } from '../core/definition';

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
  const selectId = useId();
  const isMissingView = Boolean(viewName && availableViews && !availableViews.includes(viewName));
  const showSelector = Boolean(onViewChange && ((availableViews && availableViews.length > 0) || isMissingView));
  const active = onViewChange ? Boolean(viewName && !isMissingView) : true;
  if (!showSelector && !active) return null;

  return (
    <div className="mv:flex mv:flex-wrap mv:items-center mv:gap-x-3 mv:gap-y-2 mv:text-sm">
      {showSelector && onViewChange && (
        <div className="mv:flex mv:items-center mv:gap-1.5">
          <label htmlFor={selectId} className="mv:text-xs mv:text-muted">
            Filter view
          </label>
          <select
            id={selectId}
            value={viewName ?? ''}
            onChange={(e) => onViewChange(e.target.value || undefined)}
            className="mv:rounded mv:border mv:border-edge mv:bg-card mv:px-2 mv:py-1 mv:text-xs mv:text-ink"
          >
            <option value="">None</option>
            {isMissingView && viewName && (
              <option value={viewName} disabled>
                {viewName} (unavailable)
              </option>
            )}
            {(availableViews ?? []).map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      )}
      {active &&
        parameters.map((param) => (
          <FilterParameterDropdown
            key={param.name}
            parameter={param}
            selected={values[param.name] ?? []}
            onChange={(next) => onChange(param.name, next)}
          />
        ))}
      {active && <ModeToggle mode={mode} onChange={onModeChange} />}
    </div>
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
      className="mv:inline-flex mv:overflow-hidden mv:rounded mv:border mv:border-edge mv:bg-surface mv:text-xs"
    >
      {options.map((opt) => {
        const active = mode === opt.value;
        return (
          // biome-ignore lint/a11y/useSemanticElements: native buttons inherit host button styles.
          <div
            key={opt.value}
            role="radio"
            aria-checked={active}
            tabIndex={0}
            onClick={() => onChange(opt.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onChange(opt.value);
              }
            }}
            className={`mv:cursor-pointer mv:px-2 mv:py-1 mv:select-none mv:focus-visible:outline-2 mv:focus-visible:outline-accent ${
              active ? 'mv:bg-accent/15 mv:font-medium mv:text-accent' : 'mv:text-muted mv:hover:text-ink'
            }`}
          >
            {opt.label}
          </div>
        );
      })}
    </div>
  );
}

function FilterParameterDropdown({
  parameter,
  selected,
  onChange,
}: {
  parameter: FilterParameterSpec;
  selected: readonly string[];
  onChange: (values: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const searchId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: MouseEvent) => {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setOpen(false);
        setQuery('');
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const optionByValue = useMemo(() => new Map(parameter.options.map((opt) => [opt.value, opt])), [parameter.options]);
  // Ignore stale saved IDs in the trigger summary so deleted nodes don't clutter the label.
  const activeSelected = useMemo(() => selected.filter((v) => optionByValue.has(v)), [selected, optionByValue]);
  const selectedSet = useMemo(() => new Set(activeSelected), [activeSelected]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return parameter.options;
    return parameter.options.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q),
    );
  }, [parameter.options, query]);

  const summary =
    activeSelected.length === 0
      ? 'All'
      : activeSelected.length === 1
        ? (optionByValue.get(activeSelected[0]!)?.label ?? activeSelected[0]!)
        : `${optionByValue.get(activeSelected[0]!)?.label ?? activeSelected[0]!} (+${activeSelected.length - 1})`;

  const toggleValue = (val: string) => {
    const next = selectedSet.has(val) ? activeSelected.filter((v) => v !== val) : [...activeSelected, val];
    onChange(next);
  };

  return (
    <div ref={rootRef} className="mv:relative">
      {/* biome-ignore lint/a11y/useSemanticElements: native buttons inherit host button styles. */}
      <div
        role="button"
        tabIndex={0}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((was) => !was)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen((was) => !was);
          }
        }}
        className={`mv:flex mv:cursor-pointer mv:items-center mv:gap-1.5 mv:rounded mv:border mv:bg-card mv:px-2 mv:py-1 mv:text-xs mv:select-none mv:hover:border-accent mv:focus-visible:outline-2 mv:focus-visible:outline-accent ${
          activeSelected.length > 0 ? 'mv:border-accent' : 'mv:border-edge'
        }`}
      >
        <span className="mv:text-muted">{parameter.title}:</span>
        <span className="mv:max-w-40 mv:truncate mv:text-ink">{summary}</span>
        <span aria-hidden="true" className="mv:text-[0.65rem] mv:text-muted">
          ▾
        </span>
      </div>

      {open && (
        <div className="mv:absolute mv:left-0 mv:z-30 mv:mt-1 mv:w-64 mv:rounded-md mv:border mv:border-edge mv:bg-card mv:p-2 mv:shadow-md">
          <div className="mv:mb-1.5 mv:flex mv:items-center mv:gap-1.5">
            <input
              id={searchId}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${parameter.title.toLowerCase()}…`}
              aria-label={`Search ${parameter.title}`}
              className="mv:w-full mv:rounded mv:border mv:border-edge mv:bg-surface mv:px-2 mv:py-1 mv:text-xs mv:text-ink mv:focus-visible:outline-2 mv:focus-visible:outline-accent"
            />
            {activeSelected.length > 0 && (
              // biome-ignore lint/a11y/useSemanticElements: native buttons inherit host button styles.
              <div
                role="button"
                tabIndex={0}
                onClick={() => onChange([])}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onChange([]);
                  }
                }}
                className="mv:shrink-0 mv:cursor-pointer mv:px-1 mv:text-xs mv:text-muted mv:hover:text-accent"
              >
                Clear
              </div>
            )}
          </div>

          <div role="listbox" aria-multiselectable="true" className="mv:max-h-56 mv:overflow-y-auto">
            {filteredOptions.length === 0 ? (
              <div className="mv:px-1 mv:py-2 mv:text-xs mv:text-muted">No matching options</div>
            ) : (
              filteredOptions.map((opt) => {
                const checked = selectedSet.has(opt.value);
                return (
                  <label
                    key={opt.value}
                    className="mv:flex mv:cursor-pointer mv:items-center mv:gap-2 mv:rounded mv:px-1.5 mv:py-1 mv:text-xs mv:text-ink mv:hover:bg-surface"
                  >
                    <input type="checkbox" checked={checked} onChange={() => toggleValue(opt.value)} />
                    <span className="mv:truncate">{opt.label}</span>
                  </label>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
