/**
 * Placeholder lines shown while a post (or its renderer) loads. Shared by
 * PostDetail's inner Suspense boundary and App's route-level boundary, so
 * both loading steps render the same shape and the article does not jump
 * when the second one resolves.
 */
export const ArticleSkeleton = () => (
  <div className="space-y-3" aria-hidden="true">
    {[92, 100, 78, 96, 60, 88, 70, 94].map((width, i) => (
      <div
        key={i}
        className="h-3 animate-pulse rounded bg-border/60"
        style={{ width: `${width}%`, animationDelay: `${i * 60}ms` }}
      />
    ))}
  </div>
);
