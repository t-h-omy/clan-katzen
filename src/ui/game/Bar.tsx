/** How much of something there is. It changes all the time, and like this it moves nothing else. */
export const Bar = ({ share }: { share: number }) => (
  <span className="bar" aria-hidden="true">
    <span style={{ transform: `scaleX(${String(Math.min(1, Math.max(0, share)))})` }} />
  </span>
);
