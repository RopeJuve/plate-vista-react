import { RefreshCw } from "lucide-react";
import { useStaffBoard } from "../../features/staff-board/StaffBoardProvider";

/** Warns that the board could not be loaded, so what is on screen may be out of date. */
const BoardLoadFailed = () => {
  const { snapshotFailed, reload } = useStaffBoard();
  if (!snapshotFailed) {
    return null;
  }
  return (
    <div
      className="mx-3 mt-3 flex flex-wrap items-center gap-3 rounded-lg bg-amber px-4 py-2.5 text-sm font-semibold text-ink sm:mx-5"
      role="alert"
    >
      <span>Could not load the board. Orders may be missing — retrying…</span>
      <button
        type="button"
        className="ml-auto inline-flex h-9 items-center gap-2 rounded-md bg-ink px-3 text-paper"
        onClick={() => void reload()}
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        Retry now
      </button>
    </div>
  );
};

export default BoardLoadFailed;
