import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { EngineProvider } from "./engine/EngineContext";
import { EngineStore } from "./engine/EngineStore";
import { GxClient, engineUrl } from "./rpc/GxClient";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root element");

const store = new EngineStore(new GxClient(engineUrl(window.location)));

createRoot(root).render(
  <StrictMode>
    <EngineProvider store={store}>
      <App />
    </EngineProvider>
  </StrictMode>,
);
