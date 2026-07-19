import React from "react";
import ReactDOM from "react-dom/client";
import { initSentry } from "../../utils/sentry";
import App from "./App";
import "./styles.css";

void initSentry("popup");

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
