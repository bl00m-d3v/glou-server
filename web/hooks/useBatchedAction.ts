'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api';
import { NetworkError } from '@/lib/network-error';
import { randomId } from '@/lib/uuid';

/**
 * #1106: a failure that does not say whether the request was applied — no
 * answer, a proxy's error, or a first send still running. A refusal of the API
 * says it was not.
 */
export function isAnswerLost(error: unknown): boolean {
  if (error instanceof NetworkError) return true;
  if (error instanceof ApiError) {
    // A 5xx without a code is a proxy's (`NETWORK_ERROR`); the API's own refusals have one.
    return [502, 503, 504].includes(error.status) || error.message === 'NETWORK_ERROR' || error.message === 'IDEMPOTENCY_IN_PROGRESS';
  }
  return error instanceof Error || error instanceof DOMException ? error.name === 'TimeoutError' || error.name === 'AbortError' : false;
}

/** Where a batched action is: its elements done out of the total, and whether it goes on. */
export interface BatchProgressState {
  done: number;
  total: number;
  status: 'running' | 'interrupted' | 'done';
  /** Interrupted: the words key of why the last request failed (a named refusal), if the caller knows it. */
  reason?: string;
  /** Interrupted: the last request may or may not have been applied (#1106). */
  unanswered?: boolean;
  /** Interrupted: how many times it stopped, so that a relaunch that fails again is announced again. */
  attempt?: number;
}

/** How a run (or a resumed one) ended: every batch through, or stopped on a failure. */
export interface BatchOutcome<R> {
  /** What each batch sent answered, this run and the ones before it. */
  results: R[];
  done: number;
  total: number;
  complete: boolean;
  error?: unknown;
}

export interface BatchedActionOptions<I, B, R> {
  /** The requests to send in turn for what was asked. */
  split: (input: I) => B[];
  /** `key`: the request's own, the same when it is relaunched (#1106). */
  send: (batch: B, key: string) => Promise<R>;
  /** Elements (wines, tastings) one request carries: what the progress counts. */
  sizeOf: (batch: B) => number;
  /** After a run or a resume, whatever its end: refresh the lists, tell the member. */
  onSettled: (outcome: BatchOutcome<R>, input: I) => void;
  /** The words key naming a failure the member can act on; none for a generic one. */
  reasonOf?: (error: unknown) => string | undefined;
  /**
   * #1106: the API replays a request's answer for its key. An answer lost then
   * stops the run even with nothing done yet, so that it can be relaunched.
   */
  replayable?: boolean;
}

export interface BatchedAction<I, R> {
  /** Null while nothing runs, nor has stopped part way. */
  progress: BatchProgressState | null;
  isPending: boolean;
  run: (input: I) => Promise<BatchOutcome<R>>;
  /** Sends what an interruption left: the failed request and the ones after it. */
  resume: () => Promise<BatchOutcome<R>>;
  reset: () => void;
}

interface Job<I, B, R> {
  input: I;
  batches: { batch: B; key: string }[];
  results: R[];
  done: number;
  total: number;
  attempt: number;
}

/**
 * FEAT-117 (ux-ui.md §7.4): a bulk action has no cap for the member; it is
 * sent as requests of a bounded size, one after the other, counting the
 * elements done ("1 200 / 3 000"). A failure stops the run: the requests
 * already answered stay done, the failed one and the rest are kept for
 * `resume` — nothing is sent twice. A failure before anything was done
 * leaves no progress: nothing was changed, the action is simply asked again —
 * unless its answer was lost ({@link BatchedActionOptions.replayable}).
 */
export function useBatchedAction<I, B, R>({ split, send, sizeOf, onSettled, reasonOf, replayable }: BatchedActionOptions<I, B, R>): BatchedAction<I, R> {
  const [progress, setProgress] = useState<BatchProgressState | null>(null);
  const job = useRef<Job<I, B, R> | null>(null);
  // The latest callbacks, without restarting a run when the caller re-renders.
  const latest = useRef({ send, sizeOf, onSettled, reasonOf, replayable });
  useEffect(() => {
    latest.current = { send, sizeOf, onSettled, reasonOf, replayable };
  });
  // Review of #1099: two presses on "Relancer le reste" before a re-render
  // would both send the first remaining request.
  const busy = useRef(false);

  const drive = useCallback(async (): Promise<BatchOutcome<R>> => {
    const current = job.current;
    if (!current || busy.current) return { results: current?.results ?? [], done: current?.done ?? 0, total: current?.total ?? 0, complete: !current };
    busy.current = true;
    let outcome: BatchOutcome<R> | null = null;
    while (current.batches.length > 0) {
      const { batch, key } = current.batches[0];
      try {
        current.results.push(await latest.current.send(batch, key));
      } catch (error) {
        outcome = { results: current.results, done: current.done, total: current.total, complete: false, error };
        break;
      }
      current.batches.shift();
      current.done += latest.current.sizeOf(batch);
      setProgress({ done: current.done, total: current.total, status: current.batches.length > 0 ? 'running' : 'done' });
    }
    outcome ??= { results: current.results, done: current.done, total: current.total, complete: true };
    const unanswered = !outcome.complete && latest.current.replayable === true && isAnswerLost(outcome.error);
    if (outcome.complete || (outcome.done === 0 && !unanswered)) {
      job.current = null;
      setProgress(null);
    } else {
      current.attempt += 1;
      setProgress({ done: outcome.done, total: outcome.total, status: 'interrupted', reason: latest.current.reasonOf?.(outcome.error), ...(unanswered ? { unanswered } : {}), attempt: current.attempt });
    }
    busy.current = false;
    latest.current.onSettled(outcome, current.input);
    return outcome;
  }, []);

  const run = useCallback((input: I) => {
    const batches = split(input);
    const total = batches.reduce((sum, batch) => sum + latest.current.sizeOf(batch), 0);
    job.current = { input, batches: batches.map((batch) => ({ batch, key: randomId() })), results: [], done: 0, total, attempt: 0 };
    setProgress({ done: 0, total, status: 'running' });
    return drive();
  }, [split, drive]);

  const resume = useCallback(() => {
    const current = job.current;
    if (current) setProgress({ done: current.done, total: current.total, status: 'running' });
    return drive();
  }, [drive]);

  const reset = useCallback(() => {
    if (busy.current) return;
    job.current = null;
    setProgress(null);
  }, []);

  return { progress, isPending: progress?.status === 'running', run, resume, reset };
}
