import type { SpaceNode } from 'structured-context/api';
import { type NodeAnnotation, type Severity, worstSeverity } from '../core/annotations';
import type { NodesConfig } from '../core/definition';
import { useAnnotations } from './annotations-context';
import { ActionSurface } from './ControlPrimitives';
import { highlightAttr, useHighlighted } from './highlight-context';

type Props = {
  node: SpaceNode;
  /** The node's subtree is rendered at another occurrence. */
  repeat: boolean;
  nodes: NodesConfig;
  onSelect?: (node: SpaceNode) => void;
};

/** A clickable node, drawn as a card (title plus selected fields) or a compact shape with a tooltip. */
export function NodeComponent({ node, repeat, nodes, onSelect }: Props) {
  const select = () => onSelect?.(node);
  const annotations = useAnnotations().get(node.id);
  const highlighted = highlightAttr(useHighlighted(), node.id);
  const label = `${node.resolvedType}: ${node.title}${repeat ? ' (shown in full elsewhere)' : ''}${annotationsLabel(annotations)}`;
  const repeatAttr = repeat ? '' : undefined;

  if (nodes.style === 'shape') {
    // 24px: the minimum target size for pointer input (WCAG 2.2 AA). The type's initial is the
    // visible cue; the full type and title are in the tooltip and accessible name.
    return (
      <ActionSurface
        title={label}
        data-mv-part="node"
        data-node-id={node.id}
        data-node-type={node.resolvedType}
        data-node-style="shape"
        data-repeat={repeatAttr}
        data-highlighted={highlighted}
        onActivate={select}
        aria-label={label}
        className="mv:relative mv:flex mv:size-6 mv:items-center mv:justify-center mv:rounded-full mv:border-2 mv:border-edge mv:bg-card mv:text-[0.65rem] mv:font-semibold mv:uppercase mv:text-muted mv:hover:border-accent"
      >
        <span aria-hidden="true">{node.resolvedType.charAt(0)}</span>
        <AnnotationBadge annotations={annotations} />
      </ActionSurface>
    );
  }

  const fields = nodes.fields
    .map((field) => [field, formatValue(node.schemaData[field])] as const)
    .filter(([, value]) => value !== undefined);

  return (
    <ActionSurface
      title={label}
      data-mv-part="node"
      data-node-id={node.id}
      data-node-type={node.resolvedType}
      data-node-style="card"
      data-repeat={repeatAttr}
      data-highlighted={highlighted}
      onActivate={select}
      className="mv:relative mv:border mv:border-edge mv:bg-card mv:px-2.5 mv:py-1.5 mv:text-left mv:shadow-sm mv:hover:border-accent"
    >
      <NodeEyebrow type={node.resolvedType} repeat={repeat} />
      <span className="mv:block mv:text-sm mv:leading-snug">{node.title}</span>
      {fields.length > 0 && (
        <dl className="mv:m-0 mv:mt-1 mv:text-xs mv:text-muted">
          {fields.map(([field, value]) => (
            <div key={field} className="mv:flex mv:gap-1">
              <dt className="mv:shrink-0">{field}:</dt>
              <dd className="mv:m-0 mv:truncate mv:text-ink">{value}</dd>
            </div>
          ))}
        </dl>
      )}
      <AnnotationBadge annotations={annotations} />
    </ActionSurface>
  );
}

/** Uppercase node type header. */
export function NodeEyebrow({ type, repeat }: { type: string; repeat: boolean }) {
  return (
    <span
      data-mv-part="node-eyebrow"
      className="mv:block mv:text-[0.65rem] mv:uppercase mv:tracking-wide mv:text-muted"
    >
      {type}
      {repeat && ' · repeat'}
    </span>
  );
}

/** Compact title label drawn beside a node in `shape` style. */
export function ShapeLabel({ node }: { node: SpaceNode }) {
  return (
    <span
      data-mv-part="shape-label"
      data-highlighted={highlightAttr(useHighlighted(), node.id)}
      className="mv:whitespace-nowrap mv:rounded mv:bg-surface/80 mv:px-0.5 mv:text-xs"
    >
      {node.title}
    </span>
  );
}

const BADGE: Record<Severity, string> = {
  error: 'mv:bg-error',
  warning: 'mv:bg-warning',
  info: 'mv:bg-info',
};

/** A count of the node's validation results in the corner, coloured by the most serious. Decorative: the count is in the card's label. */
function AnnotationBadge({ annotations }: { annotations: readonly NodeAnnotation[] | undefined }) {
  const worst = annotations && worstSeverity(annotations);
  if (!annotations || !worst) return null;
  return (
    <span
      aria-hidden="true"
      data-mv-part="badge"
      data-severity={worst}
      className={`mv:absolute mv:-top-1.5 mv:-right-1.5 mv:flex mv:h-4 mv:min-w-4 mv:items-center mv:justify-center mv:rounded-full mv:px-1 mv:text-[0.6rem] mv:font-semibold mv:text-white ${BADGE[worst]}`}
    >
      {annotations.length}
    </span>
  );
}

function annotationsLabel(annotations: readonly NodeAnnotation[] | undefined): string {
  const worst = annotations && worstSeverity(annotations);
  if (!annotations || !worst) return '';
  return ` (${annotations.length} validation ${annotations.length === 1 ? 'result' : 'results'}, most serious: ${worst})`;
}

function formatValue(value: unknown): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (Array.isArray(value)) return value.map(String).join(', ');
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}
