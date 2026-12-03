import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "gokaku.me",
    short_name: "gokaku",
    start_url: "/",
    display: "standalone",
    background_color: "#fbf5ea",
    theme_color: "#c0141a",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
