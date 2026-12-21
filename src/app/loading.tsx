export default function HomeLoading() {
  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col items-center pt-14 md:pt-18 px-6 animate-pulse">
      <div className="h-8 w-56 rounded-full bg-sage-soft/30 mb-6" />
      <div className="h-14 md:h-20 w-full max-w-2xl rounded-2xl bg-sage-soft/20 mb-4" />
      <div className="h-14 md:h-20 w-72 md:w-96 rounded-2xl bg-sage/20 mb-6" />
      <div className="h-5 w-full max-w-lg rounded-full bg-sage-soft/20 mb-8" />
      <div className="h-12 w-48 rounded-full bg-foreground/15 mb-16" />

      <div className="w-full max-w-5xl grid grid-cols-2 md:grid-cols-4 gap-4 mt-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-44 rounded-2xl bg-sage-soft/15 border border-sage/10"
          />
        ))}
      </div>
    </div>
  );
}
