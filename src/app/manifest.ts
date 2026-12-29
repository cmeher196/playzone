import type { MetadataRoute } from "next";
import { appConfig } from "@/lib/config";

/** Lets phones and laptops install the web app: it opens in its own window without the browser bar. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: appConfig.appName,
    short_name: appConfig.appName,
    description: `Score matches, run tournaments and player auctions for ${appConfig.leagueName}.`,
    start_url: "/matches",
    scope: "/",
    display: "standalone",
    orientation: "any",
    background_color: "#050d09",
    theme_color: "#050d09",
    categories: ["sports"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Watch live auction", short_name: "Live auction", url: "/auctions/live", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Matches", short_name: "Matches", url: "/matches", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
