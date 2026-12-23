export default function Loading() {
  return (
    <div role="status" aria-label="Loading" className="animate-pulse motion-reduce:animate-none">
      <div className="h-8 w-52 rounded-md bg-concrete-deep" />
      <div className="mt-3 h-4 w-80 max-w-full rounded-md bg-concrete-deep" />
      <div className="mt-8 grid grid-cols-2 gap-4 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-32 rounded-xl bg-concrete-deep" />
        ))}
      </div>
      <div className="mt-4 h-72 rounded-xl bg-concrete-deep" />
    </div>
  );
}
