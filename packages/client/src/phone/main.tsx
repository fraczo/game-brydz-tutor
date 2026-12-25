import { createRoot } from "react-dom/client";
import "../styles.css";
import { initTheme } from "../lib/theme.js";
import { PhoneApp } from "./PhoneApp.js";

initTheme();
createRoot(document.getElementById("root")!).render(<PhoneApp />);
