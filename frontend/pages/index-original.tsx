export default function Home() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">BenchBot</h1>
      <p className="mt-2">
        Go to{" "}
        <a className="text-blue-600 underline" href="/upload">
          /upload
        </a>{" "}
        to generate a report.
      </p>
    </main>
  );
}
