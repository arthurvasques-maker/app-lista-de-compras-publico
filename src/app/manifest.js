export default function manifest() {
  const token = process.env.NEXT_PUBLIC_LIST_TOKEN;
  const startUrl = token ? `/?list=${token}` : "/";

  return {
    name: "Lista de Compras",
    short_name: "Lista de Compras",
    start_url: startUrl,
    display: "standalone",
    background_color: "#FBF4E4",
    theme_color: "#2F8F3B",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any maskable" }
    ]
  };
}
