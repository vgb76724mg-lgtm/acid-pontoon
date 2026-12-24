import { createRoot } from "react-dom/client";
import "./styles.css";
import { studioRagtime } from "./additions/studioRagtime";
import { parodyVoices } from "./additions/parodyVoices";
void studioRagtime; void parodyVoices; // additions layers (24 Dec 2026): start their listeners
import PlayApp from "./routes/PlayApp";
import TvApp from "./routes/TvApp";
import HandApp from "./routes/HandApp";

const path = window.location.pathname.replace(/\/+$/, "") || "/";
const App = path === "/tv" ? TvApp : path === "/hand" ? HandApp : PlayApp;
createRoot(document.getElementById("root")!).render(<App />);
