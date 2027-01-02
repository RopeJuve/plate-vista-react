import { useEffect, useRef, useState } from "react";
import { fetchPublicProfile } from "../profileApi";
import type { PublicProfile } from "../types";
import { useOpenNow } from "./useOpenNow";

export type PublicProfileState =
  | { status: "loading"; profile: null }
  | { status: "ready"; profile: PublicProfile }
  | { status: "failed"; profile: null };

/**
 * What guests see about the restaurant. A failure only hides the logo and footer: ordering goes on.
 * Read again when it opens or closes by these hours, as the owner may have changed them since.
 */
export const usePublicProfile = (slug: string): PublicProfileState => {
  const [state, setState] = useState<PublicProfileState>({ status: "loading", profile: null });

  useEffect(() => {
    if (!slug) {
      setState({ status: "failed", profile: null });
      return;
    }
    const controller = new AbortController();
    setState({ status: "loading", profile: null });
    fetchPublicProfile(slug, controller.signal)
      .then((profile) => setState({ status: "ready", profile }))
      .catch(() => {
        if (!controller.signal.aborted) {
          setState({ status: "failed", profile: null });
        }
      });
    return () => controller.abort();
  }, [slug]);

  const open = useOpenNow(state.profile);
  const lastOpen = useRef<boolean | null>(null);

  useEffect(() => {
    const turned = open !== null && lastOpen.current !== null && open !== lastOpen.current;
    lastOpen.current = open;
    if (!turned) {
      return;
    }
    let current = true;
    fetchPublicProfile(slug)
      .then((profile) => {
        if (current) {
          setState({ status: "ready", profile });
        }
      })
      // The hours already known still hold.
      .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [open, slug]);

  return state;
};
