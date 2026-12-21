export default function ReadLaterLoading() {
  return (
    <main className="min-h-screen bg-background p-6 md:p-12 lg:p-24 pb-32 text-foreground animate-pulse">
      <div className="max-w-5xl mx-auto mt-6">
        <div className="mb-16 pb-8 border-b border-border-subtle">
          <div className="h-4 w-36 rounded-full bg-card mb-6" />
          <div className="h-6 w-40 rounded-full bg-card mb-4" />
          <div className="h-14 w-80 max-w-full rounded-2xl bg-card mb-4" />
          <div className="h-5 w-96 max-w-full rounded-full bg-card" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-64 rounded-[2rem] bg-card border border-border-subtle p-8"
            />
          ))}
        </div>
      </div>
    </main>
  );
}
