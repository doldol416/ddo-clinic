import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "DDO Healthcare Clinic",
    short_name: "DDO Clinic",
    description: "DDO Healthcare Clinic System — Ivisan, Capiz",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#127D78",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
