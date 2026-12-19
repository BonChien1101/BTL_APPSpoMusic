import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const mobileDir = path.resolve(__dirname, "..");
const webDir = path.resolve(mobileDir, "..", "server", "web");

const iconSrc = path.join(mobileDir, "assets", "icon.png");
if (fs.existsSync(iconSrc)) {
  fs.copyFileSync(iconSrc, path.join(webDir, "icon.png"));
}

const manifest = {
  name: "SpoMusic",
  short_name: "SpoMusic",
  description: "Ứng dụng nghe nhạc trực tuyến & lời Karaoke đồng bộ SpoMusic",
  start_url: "/app",
  scope: "/",
  display: "standalone",
  orientation: "portrait",
  background_color: "#161114",
  theme_color: "#161114",
  icons: [
    { src: "/icon.png", sizes: "192x192", type: "image/png", purpose: "any maskable" },
    { src: "/icon.png", sizes: "512x512", type: "image/png", purpose: "any maskable" },
  ],
};
fs.writeFileSync(path.join(webDir, "manifest.json"), JSON.stringify(manifest, null, 2), "utf8");

const indexPath = path.join(webDir, "index.html");
if (fs.existsSync(indexPath)) {
  let html = fs.readFileSync(indexPath, "utf8");
  html = html.replace(
    /<meta name="viewport"[^>]*>/i,
    '<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover" />'
  );

  const pwaHead = `
    <meta name="theme-color" content="#161114" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
    <meta name="apple-mobile-web-app-title" content="SpoMusic" />
    <link rel="manifest" href="/manifest.json" />
    <link rel="apple-touch-icon" href="/apple-touch-icon.png" />
    <link rel="icon" type="image/png" href="/icon.png" />
    <style>
      html, body, #root { height: 100%; height: 100dvh; background-color: #0c090b; margin: 0; padding: 0; overflow: hidden; }
      input, textarea { outline: none; }
    </style>`;

  if (!html.includes("apple-mobile-web-app-capable")) {
    html = html.replace("</head>", `${pwaHead}\n  </head>`);
  }
  html = html.replace(/<title>.*?<\/title>/i, "<title>SpoMusic</title>");
  fs.writeFileSync(indexPath, html, "utf8");
}

console.log("Prepared SpoMusic Web PWA in", webDir);

