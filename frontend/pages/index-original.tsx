import Link from "next/link";

export default function Home() {
  return (
    <main className="p-8">
      <h1 className="text-2xl font-bold">FunnelLIFT AI</h1>
      <p className="mt-2">
        Go to{" "}
        <Link className="text-blue-600 underline" href="/upload">
          /upload
        </Link>{" "}
        to generate a report.
      </p>
    </main>
  );
}
