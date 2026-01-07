import { useEffect, useMemo, useState } from "react";
import { useOrganizationList, useUser } from "@clerk/nextjs";
import { logErrorIfUnexpected } from "@/lib/errors";

interface OrgProfileResponse {
  ok: boolean;
  orgId?: string;
  planTier?: string | null;
  userTier?: string | null;
}

export interface BatchToolsAccess {
  eligible: boolean;
  loading: boolean;
  orgCount: number;
  userTier: string | null;
}

export function useBatchToolsAccess(): BatchToolsAccess {
  const { isSignedIn } = useUser();
  const { userMemberships, isLoaded: membershipsLoaded } = useOrganizationList({
    userMemberships: { infinite: true },
  });
  const [userTier, setUserTier] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    if (!isSignedIn) {
      setLoading(false);
      setUserTier(null);
      return;
    }

    const fetchProfile = async () => {
      try {
        const res = await fetch("/api/org/profile");
        if (!res.ok) {
          throw new Error("Failed to fetch org profile");
        }
        const data: OrgProfileResponse = await res.json();
        setUserTier(data.userTier ?? null);
      } catch (err) {
        // Suppress expected errors during new user sign-in (no org yet)
        logErrorIfUnexpected("[useBatchToolsAccess] Error:", err);
        setUserTier(null);
      } finally {
        setLoading(false);
      }
    };

    fetchProfile();
  }, [isSignedIn]);

  const orgCount = userMemberships?.count ?? 0;
  const eligible = useMemo(() => {
    if (!membershipsLoaded) return false;
    return userTier === "agency" || orgCount > 1;
  }, [membershipsLoaded, userTier, orgCount]);

  return {
    eligible,
    loading: loading || !membershipsLoaded,
    orgCount,
    userTier,
  };
}

export default useBatchToolsAccess;
