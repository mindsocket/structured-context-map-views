import type { SpaceGraph } from 'structured-context/api';
import { spaceGraphFrom } from 'structured-context/browser';
import type { ValidationInput } from 'structured-context-map-views';
import type { SpaceResponse } from './space-response';

type Space = {
  schemaId: string | undefined;
  graph: SpaceGraph;
  views?: SpaceResponse['graph']['views'];
};

/** A readable message for anything thrown: `String(error)` would prefix it with "Error: ". */
export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const body = await res.json();
  if (!res.ok) throw new Error(body.error ?? res.statusText);
  return body as T;
}

export async function fetchSpace(url: string): Promise<Space> {
  const { schemaId, graph } = await fetchJson<SpaceResponse>(url);
  return {
    schemaId,
    graph: spaceGraphFrom(graph),
    ...(graph.views !== undefined ? { views: graph.views } : {}),
  };
}

export const fetchValidation = (url: string) => fetchJson<ValidationInput>(url);

export const validationUrl = (name: string) => `/api/validation?space=${encodeURIComponent(name)}`;

export const spaceUrl = (name: string) => `/api/spaces/${encodeURIComponent(name)}`;
