import { createRoot } from "react-dom/client";
import "../styles.css";
import { PhoneApp } from "./PhoneApp.js";

createRoot(document.getElementById("root")!).render(<PhoneApp />);
