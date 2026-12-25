# TravelApp | 足迹

[Open the live app](https://journey-atlas-rw.2059816490.workers.dev/)

TravelApp is a personal travel map with a Simplified Chinese interface. Mark the cities you have visited, see which regions light up, and explore your travel history without creating an account. Your visits stay in your browser.

## Record a trip

Choose **中国** (China) or **世界** (World), then use the tabs at the bottom of the screen:

| Tab | What you can do |
| --- | --- |
| 地图 · Map | Select a region once to see its name. Select it again to open it or toggle a visit. Zoom in to explore smaller regions. |
| 列表 · List | Expand a province or browse by continent and country. Search for cities, toggle individual visits, or select **已点亮** to see only visited places. |
| 我的 · Profile | See your country, city, continent, and time zone totals. Explore your northernmost, southernmost, easternmost, and westernmost visits. Set a hometown to see your most distant visit. |

In China, visiting a city lights up its province. In the world view, visiting a city lights up its region and country. For example, Hakodate and Otaru count as two cities in the list but light up just one region on the map: Hokkaido.

Distances are approximate straight-line distances based on city coordinates or regional centers. Time zone totals use current UTC offsets, not the offsets on the dates of your trips.

## Save a map card

In **我的** (Profile), select **生成地图卡片**. Choose China or the world, then pick **松绿** (forest green) or **暖白** (warm white). Select **保存图片** to download a 1080 x 1350 PNG.

The image is generated on your device. It shows highlighted provinces or countries, summary counts, and the local date. On the China map, use the pushpin button next to zoom to show or hide visited city locations on both the map and the exported card. Pins are on by default, and the browser remembers your choice. The world map and world card never show pins. Neither card identifies your hometown.

## Offline use

Open the app online first. It caches the main interface and overview maps, then downloads detailed maps in the background. Double-click or double-tap **足迹** in the header to check the status. When it reads **离线就绪 · 全部地图已缓存**, you can reopen the app, browse maps, and record visits offline.

The offline cache is not a backup. Your browser can evict cached resources, and clearing site data can remove your visits.

## Back up and restore

Visits and your hometown are stored in `localStorage` for the current browser profile and site. They do not sync automatically between devices or between a local development server and the live app.

1. Double-click or double-tap **足迹** in the header.
2. Choose **本地备份** to save `我的足迹数据.json`. The file contains a format version and visit IDs in plain text. It does not include your hometown or any credentials.
3. On the destination device, open the same panel, choose **导入备份**, and select the file.
4. Review the visit count before confirming. **Restoring replaces existing visits; it does not merge them.** Export a copy of the current visits first if you need to keep them.

Keep the file private: anyone with access to it can read your travel records.

## Run locally

Use Node.js 22 and npm. From the repository root, run:

```sh
npm ci
npm run build
npm run dev
```

Open [http://127.0.0.1:5187](http://127.0.0.1:5187). The development server rebuilds the JavaScript bundle as you edit. If a service worker serves an older build, enable **Bypass for network** in the browser's service worker developer tools while developing.

The repository includes the generated map and city data. You do not need to regenerate it to run the app. `npm run build` bundles the frontend and regenerates the offline asset manifest and compressed map archive.

## Preview and deploy

The app runs on Cloudflare Workers with static assets served from [public/](public/). It does not require a database. To deploy your own copy, choose a unique Worker `name` in [wrangler.jsonc](wrangler.jsonc) and sign in to your Cloudflare account.

```sh
npx wrangler login
npm run build
npm run preview
```

After checking the preview, stop it with `Ctrl+C` and publish:

```sh
npm run deploy
```

Run the build before each deployment so the offline cache version matches the published files.

## Project structure

| Path | Purpose |
| --- | --- |
| [app.js](app.js) | Map interaction, city lists, visit storage, backups, and travel statistics |
| [public/index.html](public/index.html) and [public/style.css](public/style.css) | Page structure and responsive layout |
| [maps.js](maps.js) and [public/maps/](public/maps/) | Geographic data preparation and generated region boundaries |
| [world-cities.js](world-cities.js) and [profile-points.js](profile-points.js) | City names, search aliases, coordinates, and time zones |
| [offline-build.js](offline-build.js) and [public/sw.js](public/sw.js) | Offline packaging, caching, and updates |

Edit the root `app.js`, not the generated `public/app.js`. Install dependencies with npm rather than committing `node_modules` or a local Node.js runtime.

## Data credits

- [GeoNames](https://www.geonames.org/) provides city coordinates, population data, and alternative names under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Natural Earth](https://www.naturalearthdata.com/) provides public-domain geographic data and multilingual place names.

TravelApp matches cities to map regions, converts selected names to Simplified Chinese, and applies manual corrections. See [data credits](public/credits.txt) for the in-app attribution.