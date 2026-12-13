export function NotFound() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <h1 className="font-display text-4xl">Page not found</h1>
      <p className="mt-4 text-gray-600">
        This address does not exist. <a className="underline" href="/">Go to the start page</a>.
      </p>
    </main>
  );
}
