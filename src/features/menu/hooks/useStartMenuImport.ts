import { isAxiosError } from "axios";
import { useState } from "react";
import { apiMessage } from "../../../utils/notify";
import { menuSourceProblem, type ImportDraft } from "../importDraft";
import { fetchMenuSourceSignature, startMenuImport, uploadMenuSource } from "../menuImportApi";

const FALLBACK = "The menu import could not be started";

/** The API's own reason, or the upload's, so the owner knows what to change. */
const startMessage = (error: unknown) => {
  if (isAxiosError(error)) {
    return apiMessage(error, FALLBACK);
  }
  return error instanceof Error && error.message ? error.message : FALLBACK;
};

/**
 * Checks the chosen photos, uploads them with the signed upload and starts
 * the import. Hands the new `reading` draft to `onStarted`; on a problem it
 * keeps the reason in `error` and starts nothing.
 */
export const useStartMenuImport = (onStarted: (draft: ImportDraft) => void) => {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  const start = async (files: File[]) => {
    if (files.length === 0) {
      return;
    }
    setError("");
    setUploading(true);
    try {
      const signature = await fetchMenuSourceSignature();
      const problem = files.map((file) => menuSourceProblem(file, signature.maxBytes)).find(Boolean);
      if (problem) {
        setError(problem);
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

  return { uploading, error, start };
};

export type StartMenuImport = ReturnType<typeof useStartMenuImport>;
