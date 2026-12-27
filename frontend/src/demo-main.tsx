import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import DemoApp from "./DemoApp";
import "./style.css";
import "./demo.css";

const root = document.getElementById("root");
if (!root) throw new Error("BloodProbe demo root element is missing.");
createRoot(root).render(<StrictMode><DemoApp /></StrictMode>);
