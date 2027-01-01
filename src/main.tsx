import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./assets/fonts/patrick-hand.css";
import "./index.css";
import { loadTextFont } from "./render/textLayout";
import { loadSavedBoard, startAutosave } from "./store/autosave";
import { startPreferences } from "./store/preferences";
import { startThemeSync } from "./store/themeSync";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

loadTextFont();
loadSavedBoard();
startAutosave();
startThemeSync();
startPreferences();

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
