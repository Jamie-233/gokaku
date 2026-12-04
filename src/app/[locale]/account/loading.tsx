export default function AccountLoading() {
  return (
    <div className="mx-auto flex max-w-md animate-pulse flex-col gap-6" aria-busy="true">
      <section className="card flex flex-col items-center gap-4 p-6">
        <div className="size-20 rounded-full bg-ink-100 dark:bg-white/5" />
        <div className="h-7 w-40 rounded-lg bg-ink-100 dark:bg-white/5" />
        <div className="h-4 w-56 rounded-lg bg-ink-100 dark:bg-white/5" />
        <div className="h-12 w-full rounded-2xl bg-ink-100 dark:bg-white/5" />
        <div className="h-12 w-full rounded-2xl bg-ink-100 dark:bg-white/5" />
      </section>
      <section className="card h-28" />
    </div>
  );
}
