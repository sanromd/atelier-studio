import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./i18n";
import "./app/styles.css";
import { App } from "./app/App";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// ML selection at start (plan section 10.5): read the device setting; with the setting off, delete any model cache
// left. Loaded after the first render, outside the first-load budget; it requests no model file.
void import("./vision/ml").then((m) => m.initVision());
