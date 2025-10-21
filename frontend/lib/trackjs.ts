import { TrackJS } from "trackjs";

type TrackJSUser = {
  id?: string | null;
  email?: string | null;
};

const addMetadataIfPresent = (key: string, value?: string | null) => {
  if (!TrackJS.isInstalled()) {
    return;
  }

  if (value && value.length > 0) {
    TrackJS.addMetadata(key, value);
  } else {
    TrackJS.removeMetadata(key);
  }
};

export const ensureTrackJS = (): boolean => {
  if (typeof window === "undefined") {
    return false;
  }

  const token = process.env.NEXT_PUBLIC_TRACKJS_TOKEN;

  if (!token) {
    return false;
  }

  if (!TrackJS.isInstalled()) {
    TrackJS.install({
      token,
      application:
        process.env.NEXT_PUBLIC_TRACKJS_APPLICATION ?? "benchbot-frontend",
      version: process.env.NEXT_PUBLIC_APP_VERSION,
    });

    addMetadataIfPresent(
      "environment",
      process.env.NEXT_PUBLIC_ENVIRONMENT ?? process.env.NODE_ENV
    );
    addMetadataIfPresent("buildTime", process.env.NEXT_PUBLIC_BUILD_TIME);
  }

  return TrackJS.isInstalled();
};

export const syncTrackJSUser = (user?: TrackJSUser) => {
  if (!ensureTrackJS()) {
    return;
  }

  TrackJS.configure({
    userId: user?.id ?? undefined,
  });

  addMetadataIfPresent("userEmail", user?.email ?? undefined);
};

export const trackClientError = (error: Error | string) => {
  if (!ensureTrackJS()) {
    return;
  }

  TrackJS.track(error);
};
