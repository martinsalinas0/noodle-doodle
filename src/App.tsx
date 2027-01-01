import { BoardMenu } from "./components/BoardMenu";
import { Canvas } from "./components/Canvas";
import { FindBar } from "./components/FindBar";
import { HistoryControls } from "./components/HistoryControls";
import { Notice } from "./components/Notice";
import { SelectionActions } from "./components/SelectionActions";
import { StylePanel } from "./components/StylePanel";
import { Toolbar } from "./components/Toolbar";
import { ZoomControls } from "./components/ZoomControls";
import { useShortcuts } from "./components/useShortcuts";

export function App() {
  useShortcuts();
  return (
    <>
      <Canvas />
      <Toolbar />
      <StylePanel />
      <SelectionActions />
      <HistoryControls />
      <ZoomControls />
      <BoardMenu />
      <FindBar />
      <Notice />
    </>
  );
}
