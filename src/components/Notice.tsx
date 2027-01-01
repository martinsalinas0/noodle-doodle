import { useBoardStore } from "../store/store";

export function Notice() {
  const saveFailed = useBoardStore((state) => state.saveFailed);
  const notice = useBoardStore((state) => state.notice);
  const setNotice = useBoardStore((state) => state.setNotice);

  return (
    // Always present, so that screen readers announce what appears inside.
    <div className="notices" role="alert">
      {saveFailed && (
        // Stays until saving works again, because work could be lost.
        <p>
          Your latest changes aren't being saved in this browser. Export the board to a file to
          keep them.
        </p>
      )}
      {notice && (
        <p>
          {notice}
          <button type="button" className="text-button" onClick={() => setNotice(null)}>
            Dismiss
          </button>
        </p>
      )}
    </div>
  );
}
