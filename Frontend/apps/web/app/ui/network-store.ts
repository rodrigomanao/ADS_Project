import { useSyncExternalStore } from "react";
import type { DataLine, NetworkLayout } from "./network-geometry";

/**
 * Shared state between the network drawing behind every page (`NetworkBackdrop`, in the layout) and the
 * interactive map on the home page (`NetworkMapSection`). Kept outside React context because the two
 * live in different parts of the tree.
 */
export type NetworkState = {
  /** Network data placed on the shapes; null on pages without a map. */
  layout: NetworkLayout | null;
  /** Every line with its ordered stops, as `core` returned them (the map draws only the first three). */
  lines: DataLine[] | null;
  /** The map's frame on the page: the drawing shrinks into it while the page scrolls. */
  frame: HTMLElement | null;
  /** True once the drawing sits in the frame, so the stops can be chosen. */
  ready: boolean;
  /** The chosen stop, if any. */
  selected: string | null;
};

let state: NetworkState = { layout: null, lines: null, frame: null, ready: false, selected: null };
const listeners = new Set<() => void>();

export function setNetworkState(patch: Partial<NetworkState>) {
  const next = { ...state, ...patch };
  if (Object.keys(patch).every((key) => next[key as keyof NetworkState] === state[key as keyof NetworkState])) return;
  state = next;
  listeners.forEach((listener) => listener());
}

export function getNetworkState(): NetworkState {
  return state;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

const serverState: NetworkState = { layout: null, lines: null, frame: null, ready: false, selected: null };

export function useNetworkState(): NetworkState {
  return useSyncExternalStore(subscribe, getNetworkState, () => serverState);
}
