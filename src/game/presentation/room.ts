export interface Room {
  /** Whole pixels, and nothing at all while the page hides the picture. */
  readonly width: number;
  readonly height: number;
  /** Resolves once there is anything at all to draw on. */
  opened: () => Promise<void>;
  close: () => void;
}

/**
 * Watches how much room there is for the picture. Phaser does so as well, but if a phone is
 * turned at the wrong moment it keeps the old size for good, and without any room it breaks.
 */
export function watchRoom(parent: HTMLElement): Room {
  const room = { width: 0, height: 0 };
  let wake: (() => void) | undefined;
  const measure = ({ width, height }: { width: number; height: number }) => {
    // A narrow gap at the edge would show more than a part of a pixel too much.
    Object.assign(room, { width: Math.ceil(width), height: Math.ceil(height) });
    if (width > 0 && height > 0) wake?.();
  };
  measure(parent.getBoundingClientRect());
  const observer = new ResizeObserver((entries) => {
    const size = entries.at(-1)?.contentRect;
    if (size) measure(size);
  });
  observer.observe(parent);
  return {
    get width() {
      return room.width;
    },
    get height() {
      return room.height;
    },
    opened: () =>
      new Promise((resolve) => {
        wake = resolve;
        if (room.width > 0 && room.height > 0) resolve();
      }),
    close: () => {
      observer.disconnect();
    },
  };
}
