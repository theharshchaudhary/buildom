/** Photo, or initials when there is none. Photos come through the panel's own media route. */
export function Avatar({ name, url, className = 'size-9 text-[14px]' }: { name: string; url: string | null; className?: string }) {
  if (url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={`/admin${url}`} alt="" className={`shrink-0 rounded-full object-cover ${className}`} />;
  }
  const initials = name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full bg-navy-100 font-semibold text-navy-700 ${className}`}>
      {initials}
    </span>
  );
}
