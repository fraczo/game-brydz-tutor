import { createRoot } from "react-dom/client";
import "../styles.css";
import { initTheme } from "../lib/theme.js";
import { TableApp } from "./TableApp.js";

initTheme();
createRoot(document.getElementById("root")!).render(<TableApp />);
