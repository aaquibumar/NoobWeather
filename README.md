# NoobWeather

A responsive glassmorphism weather dashboard built with HTML, CSS and vanilla JavaScript.

## Features

- Current conditions and feels-like temperature
- Search for cities worldwide using Open-Meteo geocoding
- Browser geolocation (permission-based)
- 24-hour hourly forecast and 7-day forecast
- Humidity, wind, precipitation, UV index
- Sunrise, sunset and daylight duration
- Air quality (European AQI, PM2.5, PM10 and ozone)
- Celsius/Fahrenheit toggle
- Responsive desktop and mobile layout
- Interactive OpenStreetMap view centered on the selected city
- Optional recent precipitation radar layer from RainViewer
- Installable PWA shell and basic offline caching

## Data and attribution

Weather, geocoding and air-quality data are provided by [Open-Meteo](https://open-meteo.com/). The map uses [OpenStreetMap](https://www.openstreetmap.org/copyright) tiles; optional precipitation radar imagery is provided by [RainViewer](https://www.rainviewer.com/). Review its [terms](https://open-meteo.com/en/terms) before using this project commercially. No API key is needed for eligible non-commercial use.

Air quality is presented on the European AQI scale. This is not a substitute for official local monitoring. The app does not currently provide verified government severe-weather alerts.

## Run locally

Because the app uses browser APIs and a service worker, run it from a local web server rather than opening `index.html` directly.

With Python 3 installed:

```bash
cd NoobWeather
python3 -m http.server 8000
```

Open http://localhost:8000

Or use the VS Code Live Server extension.

## Publish with GitHub Pages

1. Create a public repository named `noobweather` on GitHub.
2. Keep the repository initialized without a README if you already have this project locally.
3. In Terminal, from this project folder:

```bash
git init
git add .
git commit -m "Build NoobWeather weather dashboard"
git branch -M main
git remote add origin https://github.com/YOUR-GITHUB-USERNAME/noobweather.git
git push -u origin main
```

4. On GitHub, open the repository → Settings → Pages.
5. Under Build and deployment, choose **Deploy from a branch**.
6. Select branch `main`, folder `/ (root)`, then Save.
7. Wait for the deployment and open the Pages URL shown there.

## Notes

- Location access requires HTTPS or localhost and user permission.
- API calls require an internet connection.
- Offline caching stores the app shell; live weather data cannot refresh offline.
- The service worker cache version can be incremented in `sw.js` when releasing updates.
