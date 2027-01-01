import { useEffect, useState } from "react";
import {
  createBoard,
  deleteBoard,
  openBoard,
  refreshBoardList,
  renameBoard,
} from "../store/autosave";
import { useBoardStore, type BoardInfo } from "../store/store";
import { Dialog } from "./Dialog";

type Pending = { action: "rename" | "delete"; id: string };

/** Lists the boards in this browser. Renaming and deleting happen in place, one at a time. */
export function BoardsDialog({ onClose }: { onClose: () => void }) {
  const boards = useBoardStore((state) => state.boards);
  const boardId = useBoardStore((state) => state.boardId);
  const [pending, setPending] = useState<Pending | null>(null);
  useEffect(refreshBoardList, []);

  const row = (board: BoardInfo) => {
    const { id, name } = board;
    if (pending?.id === id && pending.action === "rename") {
      return <RenameForm board={board} onDone={() => setPending(null)} />;
    }
    if (pending?.id === id) {
      return (
        <>
          <span className="board-question">Delete “{name}” for good?</span>
          <button
            type="button"
            className="text-button danger"
            onClick={() => {
              deleteBoard(id);
              setPending(null);
            }}
          >
            Delete
          </button>
          {/* Where the first Delete button was, so that a double-click doesn't confirm. The key
              makes it a new button, which is what moves the focus here. */}
          <button
            key="keep"
            type="button"
            className="text-button"
            autoFocus
            onClick={() => setPending(null)}
          >
            Keep
          </button>
        </>
      );
    }
    return (
      <>
        <button
          type="button"
          className="text-button board-name"
          aria-current={id === boardId}
          onClick={() => {
            openBoard(id);
            onClose();
          }}
        >
          {name}
        </button>
        <button
          type="button"
          className="text-button"
          aria-label={`Rename ${name}`}
          onClick={() => setPending({ action: "rename", id })}
        >
          Rename
        </button>
        <button
          type="button"
          className="text-button danger"
          aria-label={`Delete ${name}`}
          disabled={boards.length < 2}
          onClick={() => setPending({ action: "delete", id })}
        >
          Delete
        </button>
      </>
    );
  };

  return (
    <Dialog title="Your boards" onClose={onClose}>
      <p>Saved in this browser only. Switching boards clears what you can undo.</p>
      <ul className="board-list">
        {boards.map((board) => (
          <li key={board.id}>{row(board)}</li>
        ))}
      </ul>
      <div className="dialog-buttons">
        <button
          type="button"
          className="text-button"
          onClick={() => {
            createBoard();
            onClose();
          }}
        >
          New board
        </button>
        <button type="button" className="text-button" onClick={onClose}>
          Close
        </button>
      </div>
    </Dialog>
  );
}

function RenameForm({ board, onDone }: { board: BoardInfo; onDone: () => void }) {
  const [name, setName] = useState(board.name);
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        renameBoard(board.id, name);
        onDone();
      }}
    >
      <input
        type="text"
        aria-label="Board name"
        maxLength={60}
        autoFocus
        value={name}
        onFocus={(event) => event.target.select()}
        onChange={(event) => setName(event.target.value)}
      />
      <button type="submit" className="text-button">
        Save
      </button>
      <button type="button" className="text-button" onClick={onDone}>
        Cancel
      </button>
    </form>
  );
}
