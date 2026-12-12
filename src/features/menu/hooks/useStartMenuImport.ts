import { isAxiosError } from "axios";
import { useState } from "react";
import { apiMessage } from "../../../utils/notify";
import type { ImportDraft } from "../importDraft";
import { fetchMenuSourceSignature, startMenuImport, uploadMenuSource } from "../menuImportApi";
import { menuSourceProblems } from "../menuSourceFiles";

const FALLBACK = "The menu import could not be started";

/** The API's own reason, or the upload's, so the owner knows what to change. */
const startMessage = (error: unknown) => {
  if (isAxiosError(error)) {
    return apiMessage(error, FALLBACK);
  }
  return error instanceof Error && error.message ? error.message : FALLBACK;
};

/**
 * Checks the chosen files, uploads them with the signed upload and starts
 * the import. Hands the new `reading` draft to `onStarted`. Files it cannot
 * take are listed in `refused`, one reason each, before anything is sent; any
 * other problem keeps its reason in `error`. Either way nothing starts.
 */
export const useStartMenuImport = (onStarted: (draft: ImportDraft) => void) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [refused, setRefused] = useState<string[]>([]);

  const start = async (files: File[]) => {
    if (files.length === 0) {
      return;
    }
    setError("");
    const refusedNow = menuSourceProblems(files);
    setRefused(refusedNow);
    if (refusedNow.length > 0) {
      return;
    }
    setUploading(true);
    try {
      const signature = await fetchMenuSourceSignature();
      const problems = menuSourceProblems(files, signature.maxBytes);
      if (problems.length > 0) {
        setRefused(problems);
        return;
      }
      const sources = await Promise.all(files.map((file) => uploadMenuSource(file, signature)));
      onStarted(await startMenuImport(sources));
    } catch (startError) {
      setError(startMessage(startError));
    } finally {
      setUploading(false);
    }
  };

  return { uploading, error, refused, start };
};

export type StartMenuImport = ReturnType<typeof useStartMenuImport>;
