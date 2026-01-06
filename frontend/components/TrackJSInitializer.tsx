import { useEffect, useRef } from "react";
import { useUser } from "@clerk/nextjs";
import { useClerkAvailable } from "@/components/SafeClerkProvider";

type TrackJSImport = typeof import("@/lib/trackjs");

const TrackJSInitializer = () => {
  const { user } = useUser();
  const clerkAvailable = useClerkAvailable();
  const trackjsRef = useRef<TrackJSImport | null>(null);

  const loadTrackJS = async () => {
    if (trackjsRef.current) return trackjsRef.current;
    const mod = await import("@/lib/trackjs");
    trackjsRef.current = mod;
    return mod;
  };

  useEffect(() => {
    let active = true;
    if (typeof window === "undefined") return undefined;

    loadTrackJS()
      .then(mod => {
        if (!active) return;
        mod.ensureTrackJS();
        if (clerkAvailable) {
          mod.syncTrackJSUser({
            id: user?.id ?? null,
            email: user?.primaryEmailAddress?.emailAddress ?? null,
          });
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
      if (trackjsRef.current) {
        trackjsRef.current.syncTrackJSUser(undefined);
      }
    };
  }, [clerkAvailable, user?.id, user?.primaryEmailAddress?.emailAddress]);

  return null;
};

export default TrackJSInitializer;
