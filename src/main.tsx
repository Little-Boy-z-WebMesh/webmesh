import { createRoot } from "react-dom/client";
import "@fontsource-variable/dm-sans";
import "@fontsource/ibm-plex-mono/latin-400.css";
import "./style.css";
import "./journey.css";
import { Header, Footer, Assistant } from "./shared";
import { Hub } from "./hub";
import { ProviderPage } from "./tools";
import { sites, role } from "./runtime";
window.waymeshHub = sites.hub;
createRoot(document.getElementById("root")!).render(
  <>
    <Header />
    <main className="wrap">
      {role === "hub" ? <Hub /> : <ProviderPage />}
      <Assistant />
      <Footer />
    </main>
  </>,
);
