import { Canvas } from "./components/Canvas";
import { HistoryControls } from "./components/HistoryControls";
import { SelectionActions } from "./components/SelectionActions";
import { StylePanel } from "./components/StylePanel";
import { Toolbar } from "./components/Toolbar";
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
    </>
  );
}
