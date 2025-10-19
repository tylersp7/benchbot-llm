import Head from "next/head";
import dynamic from "next/dynamic";

const AdminJobsCard = dynamic(() => import("../../components/admin/AdminJobsCard"), {
  ssr: false,
});

const AdminDashboardPage = () => (
  <>
    <Head>
      <title>BenchBot Admin</title>
    </Head>
    <main className="mx-auto max-w-5xl space-y-6 p-6">
      <header>
        <h1 className="text-2xl font-bold text-gray-900">Operations Console</h1>
        <p className="text-sm text-gray-600">
          Monitor recent jobs and retry failures. Admin or owner access required.
        </p>
      </header>
      <AdminJobsCard />
    </main>
  </>
);

export default AdminDashboardPage;
