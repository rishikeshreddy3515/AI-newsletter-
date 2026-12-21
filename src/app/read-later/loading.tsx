export default function ReadLaterLoading() {
  return (
    <main className="min-h-screen bg-background p-6 md:p-12 lg:p-24 pb-32 text-foreground animate-pulse">
      <div className="max-w-5xl mx-auto mt-6">
        <div className="mb-16 pb-8 border-b border-sage/20">
          <div className="h-4 w-36 rounded-full bg-sage-soft/30 mb-6" />
          <div className="h-6 w-40 rounded-full bg-sage-soft/20 mb-4" />
          <div className="h-14 w-80 max-w-full rounded-2xl bg-sage-soft/25 mb-4" />
          <div className="h-5 w-96 max-w-full rounded-full bg-sage-soft/15" />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-64 rounded-[2rem] bg-sage-soft/10 border border-sage/15 p-8"
            />
          ))}
        </div>
      </div>
    </main>
  );
}
