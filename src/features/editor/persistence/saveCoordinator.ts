import {
  DesignConflictError, DesignGoneError, DesignLimitError, reconcileAfterLostResponse, sameContent, saveSnapshot, shouldNavigateAfterSave,
  validateTitle, type ReadApi, type SaveApi, type SaveResult, type SaveSnapshot, type UnsureWrite,
} from './designManagement';

/**
 * Stage 8.1: the saving rules as a plain class (no React), so they can be tested with a fake server.
 * `useDesignSave` only connects it to React (store, router, query cache).
 *
 * It guarantees: one save at a time; a request made while one runs is chained after it; a manual save with nothing to save
 * writes nothing; a failed write whose answer was lost is checked against the server before the next try (no false conflict);
 * an error belongs to one design and is cleared when another design is shown.
 */

export type SaveStatus =
  | { kind: 'idle' }
  | { kind: 'saving' }
  | { kind: 'error'; message: string; conflict: boolean; limit: boolean };

export interface EditorSnapshot extends SaveSnapshot {
  /** Something differs from what was last saved (isDirty in editorState). */
  dirty: boolean;
}

export interface CoordinatorEnv {
  api: SaveApi & ReadApi;
  /** null when signed out. */
  ownerId: () => string | null;
  state: () => EditorSnapshot;
  /** The id in the URL (undefined on /studio). */
  route: () => string | undefined;
  mounted: () => boolean;
  onStatus: (s: SaveStatus) => void;
  /** Apply a finished save to the editor. Returns true when the editor still showed the saved design (so it was updated). */
  onSaved: (r: SaveResult, snap: SaveSnapshot, mode: 'save' | 'copy') => boolean;
  navigate: (id: string) => void;
}

interface Queued { snap: SaveSnapshot; mode: 'save' | 'copy'; background: boolean }

export class SaveCoordinator {
  private busy = false;
  private queued: Queued | null = null;
  private failed: { spec: unknown; title: string } | null = null;
  private unsure: UnsureWrite | null = null;
  private current: SaveStatus = { kind: 'idle' };

  constructor(private readonly env: CoordinatorEnv) {}

  get status(): SaveStatus { return this.current; }
  get isBusy(): boolean { return this.busy; }
  /** The last attempt failed (for any content). */
  get hasFailed(): boolean { return this.failed !== null; }
  /** The last attempt failed for exactly this content, so retrying it automatically would only repeat the failure. */
  failedFor(spec: unknown, title: string): boolean { return this.failed !== null && this.failed.spec === spec && this.failed.title === title; }

  /** Another design is now shown: an error, a pending doubt about an earlier write and the failure mark belong to the old one. */
  reset(): void {
    this.failed = null;
    this.unsure = null;
    this.setStatus({ kind: 'idle' });
  }

  request(mode: 'save' | 'copy', background = false): void {
    if (!this.env.ownerId()) {
      if (!background) this.setStatus({ kind: 'error', message: 'Sign in to save your design.', conflict: false, limit: false });
      return;
    }
    const st = this.env.state();
    // Nothing to save for a design that already has a row: no write, no new revision, no new "last edited" time.
    if (mode === 'save' && st.designId !== null && !st.dirty) return;
    const check = validateTitle(st.title);
    if (!check.ok) {
      if (!background) this.setStatus({ kind: 'error', message: check.message, conflict: false, limit: false });
      return;
    }
    const q: Queued = { snap: { designId: st.designId, revision: st.revision, title: st.title, spec: st.spec }, mode, background };
    if (this.busy) { this.queued = q; return; }
    void this.run(q);
  }

  private setStatus(s: SaveStatus): void {
    this.current = s;
    this.env.onStatus(s);
  }

  /** Resolves when the running save (and everything chained after it) has finished. For tests and for flushing. */
  async settled(): Promise<void> {
    while (this.busy) await new Promise((r) => setTimeout(r, 0));
  }

  private async run(q: Queued): Promise<void> {
    const ownerId = this.env.ownerId();
    if (!ownerId) return;
    this.busy = true;
    if (!q.background && this.env.mounted()) this.setStatus({ kind: 'saving' });
    let result: SaveResult | null = null;
    let wrote = false;
    try {
      let snap = q.snap;
      const savedId = snap.designId;
      if (q.mode === 'save' && savedId !== null && this.unsure !== null && this.unsure.id === savedId) {
        // The previous write of this design got no answer. Find out what the server has before writing again.
        const unsure = this.unsure;
        const server = await this.env.api.read(savedId);
        const verdict = reconcileAfterLostResponse(unsure, server);
        if (verdict === 'conflict') throw new DesignConflictError();
        if (verdict === 'gone' || server === null) throw new DesignGoneError();
        this.unsure = null;
        if (verdict === 'applied') {
          // Our own earlier write did arrive. Continue from the revision it produced; if nothing changed since, there is nothing to write.
          snap = { ...snap, revision: server.revision };
          if (sameContent(snap, unsure)) result = { id: savedId, revision: server.revision, title: snap.title.trim(), created: false };
        }
      }
      if (result === null) {
        wrote = true;
        result = await saveSnapshot(this.env.api, ownerId, snap, q.mode);
      }
      this.failed = null;
      this.unsure = null;
      const applied = this.env.onSaved(result, snap, q.mode);
      if (shouldNavigateAfterSave({
        created: result.created, mode: q.mode, background: q.background, routeDesignId: this.env.route(), resultId: result.id,
        stillShowingSavedDesign: applied, mounted: this.env.mounted(),
      })) this.env.navigate(result.id);
      if (this.env.mounted()) this.setStatus({ kind: 'idle' });
    } catch (e) {
      this.failed = { spec: q.snap.spec, title: q.snap.title };
      const limit = e instanceof DesignLimitError;
      const conflict = e instanceof DesignConflictError || e instanceof DesignGoneError;
      // A failed UPDATE that was not a plain refusal may still have been applied: remember it and check before the next try.
      if (wrote && !limit && !conflict && q.mode === 'save' && q.snap.designId !== null && q.snap.revision !== null) {
        this.unsure = { id: q.snap.designId, revision: q.snap.revision, title: q.snap.title.trim(), spec: q.snap.spec };
      }
      if (this.env.mounted()) {
        this.setStatus({ kind: 'error', message: e instanceof Error ? e.message : 'Could not save your design.', conflict, limit });
      }
    } finally {
      this.busy = false;
      const next = this.queued;
      this.queued = null;
      if (next && result) {
        if (next.mode === 'copy') void this.run(next);
        else if (next.snap.designId === result.id || (next.snap.designId === null && q.snap.designId === null)) {
          void this.run({ ...next, snap: { ...next.snap, designId: result.id, revision: result.revision } });
        }
      }
    }
  }
}
