/** Port between the app host and a canvas renderer. */
export interface Stage {
  /** Resolves once canvas, textures and frame loop are gone. */
  close(): Promise<void>;
}

/** `onFrame` receives a monotonic timestamp in ms. The stage owns the only frame loop. */
export type OpenStage = (
  parent: HTMLElementLike,
  onFrame: (nowMs: number) => void,
) => Promise<Stage>;

/** Structural stand-in, because core compiles without DOM types. */
export interface HTMLElementLike {
  readonly clientWidth: number;
  readonly clientHeight: number;
}
