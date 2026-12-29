import { createRoot } from "react-dom/client";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { initialize } from "./database/database";
const root = createRoot(document.getElementById("root")!);
let disposed = false;
if (import.meta.hot)
  import.meta.hot.dispose(() => {
    disposed = true;
    root.unmount();
  });
initialize()
  .then(() => !disposed && root.render(<App />))
  .catch(
    () =>
      !disposed &&
      root.render(<p>Storage unavailable. Enable site data and reload.</p>),
  );
window.addEventListener("unhandledrejection", (e) =>
  alert("Bloom: " + String(e.reason)),
);
const update = registerSW({
  onNeedRefresh() {
    if (confirm("Bloom update ready. Reload now?")) update(true);
  },
});
