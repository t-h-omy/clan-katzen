/**
 * Two fingers can enlarge a menu, but not the game, where each of them steers or presses
 * something. Whoever came in enlarged would see only a part of it and never get out again. The
 * browser goes back to the usual size as soon as it may not show more. Returns the way to stop.
 */
export function holdZoom(): () => void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) return () => undefined;
  const { content } = meta;
  meta.content = `${content}, maximum-scale=1`;
  return () => {
    meta.content = content;
  };
}
