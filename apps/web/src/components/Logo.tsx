/** The logo staff uploaded, or Buildom's own. */
export function Logo({ src, className = 'size-11' }: { src: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={`shrink-0 object-contain ${className}`} />;
}
