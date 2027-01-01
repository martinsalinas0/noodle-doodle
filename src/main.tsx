import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./assets/fonts/patrick-hand.css";
import "./index.css";
import { loadTextFont } from "./render/textLayout";

const root = document.getElementById("root");
if (!root) throw new Error("Missing #root element");

loadTextFont();

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
