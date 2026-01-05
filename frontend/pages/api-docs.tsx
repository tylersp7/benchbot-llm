import { useEffect } from "react";
import { useRouter } from "next/router";

const ApiDocs = () => {
  const router = useRouter();

  useEffect(() => {
    router.replace("/api-docs-protected");
  }, [router]);

  return null;
};

export default ApiDocs;
