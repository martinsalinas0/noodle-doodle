import { Canvas } from "./components/Canvas";
import { SelectionActions } from "./components/SelectionActions";
import { Toolbar } from "./components/Toolbar";
import { useShortcuts } from "./components/useShortcuts";

export function App() {
  useShortcuts();
  return (
    <>
      <Canvas />
      <Toolbar />
      <SelectionActions />
    </>
  );
}
