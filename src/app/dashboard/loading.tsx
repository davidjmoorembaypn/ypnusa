/** Same light page and shapes as the dashboard, so opening it doesn't flash dark first. */
export default function Loading() {
  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 sm:px-6 sm:py-10" aria-busy="true">
      <div className="mx-auto max-w-3xl motion-safe:animate-pulse" data-cwv-shell>
        <div className="h-44 rounded-3xl bg-slate-200" />
        <div className="mt-5 h-64 rounded-3xl bg-slate-200/70" />
        <div className="mt-5 h-28 rounded-2xl bg-slate-200/50" />
      </div>
    </main>
  );
}
