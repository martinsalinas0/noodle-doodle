import { Canvas } from "./components/Canvas";
import { Toolbar } from "./components/Toolbar";
import { useShortcuts } from "./components/useShortcuts";

export function App() {
  useShortcuts();
  return (
    <>
      <Canvas />
      <Toolbar />
    </>
  );
}
