const $ = (id) => document.getElementById(id);
const state = { lat: 17.385, lon: 78.4867, city: "Hyderabad", region: "Telangana", country: "India", timezone: "Asia/Kolkata", unit: "C", weather: null, air: null };

let weatherMap = null, cityMarker = null, radarLayer = null, radarEnabled = false;
let coverageLayer = null, coverageEnabled = false;
let radarFrames = [], radarFrameIndex = 0, radarPlayback = null;
let baseLayer = null;
let radarOpacity = 0.65;
let weatherOverlayLayer = null;
let activeWeatherOverlay = null;

const weatherOverlayTypes = {
  temperature: "tmp2m",
  precipitation: "precip",
  wind: "wind",
  pressure: "pressure"
};

function weatherOverlayUrl(type) {
  const now = new Date();
  const date = now.getUTCFullYear()
    + String(now.getUTCMonth() + 1).padStart(2, "0")
    + String(now.getUTCDate()).padStart(2, "0");
  const hour = String(now.getUTCHours()).padStart(2, "0");
  return `https://weathermaps.weatherapi.com/${type}/tiles/${date}${hour}/{z}/{x}/{y}.png`;
}

function updateWeatherOverlayButtons() {
  Object.keys(weatherOverlayTypes).forEach(name => {
    const button = $("map-" + name);
    if (button) button.classList.toggle("active", activeWeatherOverlay === name);
  });
}

function toggleWeatherOverlay(name) {
  if (!weatherMap) return;

  if (activeWeatherOverlay === name) {
    if (weatherOverlayLayer) weatherMap.removeLayer(weatherOverlayLayer);
    weatherOverlayLayer = null;
    activeWeatherOverlay = null;
    updateWeatherOverlayButtons();
    return;
  }

  if (weatherOverlayLayer) weatherMap.removeLayer(weatherOverlayLayer);

  const type = weatherOverlayTypes[name];
  weatherOverlayLayer = L.tileLayer(weatherOverlayUrl(type), {
    opacity: 0.65,
    minZoom: 3,
    maxNativeZoom: 6,
    maxZoom: 6,
    attribution: 'Weather maps &copy; <a href="https://www.weatherapi.com/docs/weather-maps/" target="_blank" rel="noreferrer">WeatherAPI.com</a>'
  }).addTo(weatherMap);

  activeWeatherOverlay = name;
  updateWeatherOverlayButtons();

  weatherOverlayLayer.on("tileerror", () => {
    showNotice("This weather layer is temporarily unavailable. Try another layer or refresh later.");
  });
}


let windFlowCanvas = null;
let windFlowContext = null;
let windFlowParticles = [];
let windFlowAnimation = null;
let windFlowEnabled = false;

function initWindFlow(){
  if(!weatherMap || windFlowCanvas) return;

  windFlowCanvas = document.createElement("canvas");
  windFlowCanvas.className = "wind-flow-canvas";
  windFlowCanvas.setAttribute("aria-hidden","true");

  windFlowContext = windFlowCanvas.getContext("2d");

  weatherMap.getContainer().appendChild(windFlowCanvas);

  resizeWindFlow();

  weatherMap.on("move zoom resize",resizeWindFlow);

  const button = $("map-wind-flow");
  if(button){
    button.addEventListener("click",toggleWindFlow);
  }
}

function resizeWindFlow(){
  if(!weatherMap || !windFlowCanvas) return;

  const size = weatherMap.getSize();
  const dpr = Math.min(window.devicePixelRatio || 1,2);

  windFlowCanvas.width = size.x * dpr;
  windFlowCanvas.height = size.y * dpr;
  windFlowCanvas.style.width = size.x + "px";
  windFlowCanvas.style.height = size.y + "px";

  windFlowContext.setTransform(dpr,0,0,dpr,0,0);
  windFlowContext.clearRect(0,0,size.x,size.y);

  if(windFlowEnabled) createWindParticles();
}

function createWindParticles(){
  if(!weatherMap || !windFlowCanvas) return;

  const size = weatherMap.getSize();

  windFlowParticles = Array.from({length:350},()=>({
    x:Math.random()*size.x,
    y:Math.random()*size.y,
    age:Math.random()*90
  }));
}

function toggleWindFlow(){
  if(!weatherMap || !windFlowCanvas) return;

  windFlowEnabled = !windFlowEnabled;

  const button = $("map-wind-flow");
  button.classList.toggle("active",windFlowEnabled);

  if(windFlowEnabled){
    createWindParticles();
    drawWindFlow();
  }else{
    cancelAnimationFrame(windFlowAnimation);
    windFlowAnimation = null;
    windFlowContext.clearRect(
      0,0,windFlowCanvas.width,windFlowCanvas.height
    );
  }
}

function drawWindFlow(){
  if(!windFlowEnabled || !weatherMap || !windFlowContext) return;

  const size = weatherMap.getSize();
  const current = state.weather?.current;

  const rawSpeed = Number(current?.wind_speed_10m);
  const speedKmh = Number.isFinite(rawSpeed)
    ? Math.max(0, rawSpeed)
    : 10;

  const direction = Number(current?.wind_direction_10m) || 0;
  const radians = (direction + 180) * Math.PI / 180;
  const velocity = Math.max(0.15, Math.min(speedKmh / 35, 2.5));

  let particleColor;

  if(speedKmh < 10){
    particleColor = "rgba(76,155,255,0.9)";
  }else if(speedKmh < 25){
    particleColor = "rgba(53,220,230,0.9)";
  }else if(speedKmh < 40){
    particleColor = "rgba(255,210,65,0.95)";
  }else{
    particleColor = "rgba(255,105,70,0.98)";
  }

  windFlowContext.globalCompositeOperation = "destination-in";
  windFlowContext.fillStyle = "rgba(0,0,0,0.90)";
  windFlowContext.fillRect(0,0,size.x,size.y);

  windFlowContext.globalCompositeOperation = "source-over";
  windFlowContext.lineWidth = 1.5;
  windFlowContext.strokeStyle = particleColor;

  windFlowParticles.forEach(particle=>{
    const oldX = particle.x;
    const oldY = particle.y;

    particle.x += Math.sin(radians) * velocity;
    particle.y -= Math.cos(radians) * velocity;
    particle.age++;

    if(
      particle.age > 100 ||
      particle.x < 0 || particle.x > size.x ||
      particle.y < 0 || particle.y > size.y
    ){
      particle.x = Math.random()*size.x;
      particle.y = Math.random()*size.y;
      particle.age = 0;
      return;
    }

    windFlowContext.beginPath();
    windFlowContext.moveTo(oldX,oldY);
    windFlowContext.lineTo(particle.x,particle.y);
    windFlowContext.stroke();
  });

  windFlowAnimation = requestAnimationFrame(drawWindFlow);
}

function initWeatherMap(){
  if(!window.L || weatherMap) return;
  
  weatherMap = L.map("weather-map",{scrollWheelZoom:false}).setView([state.lat,state.lon],8);
  baseLayer = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{
    maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>'
  }).addTo(weatherMap);
  initWindFlow();
  cityMarker = L.marker([state.lat,state.lon]).addTo(weatherMap);
  updateMapMarker();
  $("map-base").addEventListener("click",()=>{
    stopRadarPlayback();
    if(radarLayer) weatherMap.removeLayer(radarLayer);
    if(coverageLayer) weatherMap.removeLayer(coverageLayer);
    radarLayer=null;
    coverageLayer=null;
    radarEnabled=false;
    coverageEnabled=false;
    if(weatherOverlayLayer)weatherMap.removeLayer(weatherOverlayLayer);
    weatherOverlayLayer=null;
    activeWeatherOverlay=null;
    updateWeatherOverlayButtons();
    setMapButtonState();
  });
  $("map-radar").addEventListener("click",toggleRadar);
  $("radar-slider").addEventListener("input",event=>showRadarFrame(Number(event.target.value)));
  $("radar-prev").addEventListener("click",()=>showRadarFrame(radarFrameIndex-1));
  $("radar-next").addEventListener("click",()=>showRadarFrame(radarFrameIndex+1));
  $("radar-play").addEventListener("click",toggleRadarPlayback);
  $("radar-refresh").addEventListener("click",refreshRadarFrames);
  $("map-coverage").addEventListener("click",toggleCoverage);
  $("map-temperature").addEventListener("click",()=>toggleWeatherOverlay("temperature"));
  $("map-precipitation").addEventListener("click",()=>toggleWeatherOverlay("precipitation"));
  $("map-wind").addEventListener("click",()=>toggleWeatherOverlay("wind"));
  $("map-pressure").addEventListener("click",()=>toggleWeatherOverlay("pressure"));
  $("map-locate").addEventListener("click",()=>weatherMap.setView([state.lat,state.lon],9,{animate:true}));
  $("radar-opacity").addEventListener("input",event=>{
    radarOpacity=Number(event.target.value)/100;
    $("radar-opacity-value").textContent=event.target.value+"%";
    if(radarLayer)radarLayer.setOpacity(radarOpacity);
  });
  $("map-fullscreen").addEventListener("click",()=>{
    const expanded=$("map-fullscreen").textContent==="Exit full screen";
    $("map-card").classList.toggle("map-expanded",!expanded);
    $("map-fullscreen").textContent=expanded?"Full screen":"Exit full screen";
    setTimeout(()=>weatherMap.invalidateSize(),250);
  });
  setTimeout(()=>weatherMap.invalidateSize(),250);
}
function updateMapMarker(){
  if(!weatherMap || !cityMarker)return;
  cityMarker.setLatLng([state.lat,state.lon]);
  const current=state.weather?.current;
  const info=current?`${temp(current.temperature_2m)} · ${weatherInfo(current.weather_code)[0]}`:"Weather loading…";
  cityMarker.bindPopup(`<strong>${state.city}</strong><br>${[state.region,state.country].filter(Boolean).join(", ")}<br>${info}`);
  $("map-place-label").textContent=[state.city,state.region].filter(Boolean).join(", ");
}
function setMapButtonState(){
  $("map-base").classList.toggle("active",!radarEnabled && !coverageEnabled);
  $("map-radar").classList.toggle("active",radarEnabled);
  $("map-coverage").classList.toggle("active",coverageEnabled);
  updateWeatherOverlayButtons();
}

async function toggleRadar(){
  if(!weatherMap)return;

  if(radarEnabled){
    stopRadarPlayback();
    if(radarLayer)weatherMap.removeLayer(radarLayer);
    radarLayer=null;
    radarEnabled=false;
    setMapButtonState();
    $("radar-play").textContent="Play";
    return;
  }

  $("map-radar").textContent="Loading…";

  try{
    await refreshRadarFrames();
    if(!radarFrames.length)throw new Error("No radar frames available");

    radarEnabled=true;
    await showRadarFrame(radarFrames.length-1);
    setMapButtonState();
  }catch(error){
    stopRadarPlayback();
    radarEnabled=false;
    showNotice("Rain radar frames could not be loaded. Please try again later.");
  }finally{
    $("map-radar").textContent="Rain radar";
  }
}

async function refreshRadarFrames(){
  const button=$("radar-refresh");
  button.textContent="Refreshing…";

  try{
    const response=await fetch("https://api.rainviewer.com/public/weather-maps.json");
    if(!response.ok)throw new Error("Radar service unavailable");

    const data=await response.json();
    const frames=data.radar?.past||[];

    if(!frames.length)throw new Error("No historical frames available");

    radarFrames=frames.filter(frame=>frame.path && frame.time);
    if(!radarFrames.length)throw new Error("No usable radar frames");

    const slider=$("radar-slider");
    slider.max=radarFrames.length-1;
    slider.disabled=false;

    for(const id of ["radar-prev","radar-next","radar-play"]){
      $(id).disabled=radarFrames.length<2;
    }

    if(radarEnabled){
      radarFrameIndex=Math.min(radarFrameIndex,radarFrames.length-1);
      await showRadarFrame(radarFrameIndex);
    }else{
      radarFrameIndex=radarFrames.length-1;
      slider.value=radarFrameIndex;
      updateRadarTimeLabel();
    }

    return radarFrames;
  }finally{
    button.textContent="Refresh frames";
  }
}

function updateRadarTimeLabel(){
  const frame=radarFrames[radarFrameIndex];
  if(!frame)return;

  const date=new Date(frame.time*1000);
  $("radar-time-label").textContent=date.toLocaleString([],{
    day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"
  });
}

async function showRadarFrame(index){
  if(!radarFrames.length || !weatherMap)return;

  index=Math.max(0,Math.min(index,radarFrames.length-1));
  radarFrameIndex=index;

  const frame=radarFrames[index];
  const host="https://tilecache.rainviewer.com";

  if(radarLayer)weatherMap.removeLayer(radarLayer);

  radarLayer=L.tileLayer(
    `${host}${frame.path}/256/{z}/{x}/{y}/2/1_1.png`,
    {
      opacity:radarOpacity,
      maxNativeZoom:7,
      maxZoom:12,
      attribution:'Radar &copy; <a href="https://www.rainviewer.com/" target="_blank" rel="noreferrer">RainViewer</a>'
    }
  ).addTo(weatherMap);

  $("radar-slider").value=index;
  updateRadarTimeLabel();
  $("radar-prev").disabled=index===0;
  $("radar-next").disabled=index===radarFrames.length-1;
}

function toggleRadarPlayback(){
  if(radarPlayback){
    stopRadarPlayback();
    return;
  }

  if(radarFrames.length<2)return;

  if(radarFrameIndex>=radarFrames.length-1){
    showRadarFrame(0);
  }

  $("radar-play").textContent="Pause";

  radarPlayback=setInterval(()=>{
    if(radarFrameIndex>=radarFrames.length-1){
      stopRadarPlayback();
      return;
    }
    showRadarFrame(radarFrameIndex+1);
  },1000);
}

function stopRadarPlayback(){
  if(radarPlayback){
    clearInterval(radarPlayback);
    radarPlayback=null;
  }

  const playButton=$("radar-play");
  if(playButton)playButton.textContent="Play";
}

async function toggleCoverage(){
  if(!weatherMap)return;

  if(coverageEnabled){
    if(coverageLayer)weatherMap.removeLayer(coverageLayer);
    coverageLayer=null;
    coverageEnabled=false;
    setMapButtonState();
    return;
  }

  $("map-coverage").textContent="Loading…";

  try{
    coverageLayer=L.tileLayer(
      "https://tilecache.rainviewer.com/v2/coverage/0/256/{z}/{x}/{y}/0/0_0.png",
      {
        opacity:.55,
        maxNativeZoom:7,
        maxZoom:12,
        attribution:""
      }
    ).addTo(weatherMap);

    coverageEnabled=true;
    setMapButtonState();
  }catch(error){
    if(coverageLayer)weatherMap.removeLayer(coverageLayer);
    coverageLayer=null;
    coverageEnabled=false;
    showNotice("Radar coverage could not be loaded right now.");
  }finally{
    $("map-coverage").textContent="Radar coverage";
  }
}

const weatherCodes = {
  0:["Clear sky","☀️"],1:["Mainly clear","🌤️"],2:["Partly cloudy","⛅"],3:["Overcast","☁️"],
  45:["Fog","🌫️"],48:["Rime fog","🌫️"],51:["Light drizzle","🌦️"],53:["Drizzle","🌦️"],55:["Dense drizzle","🌧️"],
  56:["Freezing drizzle","🌧️"],57:["Freezing drizzle","🌧️"],61:["Light rain","🌦️"],63:["Rain","🌧️"],65:["Heavy rain","🌧️"],
  66:["Freezing rain","🌧️"],67:["Heavy freezing rain","🌧️"],71:["Light snow","🌨️"],73:["Snow","❄️"],75:["Heavy snow","❄️"],
  77:["Snow grains","🌨️"],80:["Rain showers","🌦️"],81:["Rain showers","🌧️"],82:["Violent rain showers","⛈️"],
  85:["Snow showers","🌨️"],86:["Heavy snow showers","❄️"],95:["Thunderstorm","⛈️"],96:["Thunderstorm with hail","⛈️"],99:["Severe thunderstorm with hail","⛈️"]
};
const round = n => Math.round(Number(n));
const temp = n => state.unit === "C" ? `${round(n)}°` : `${round(n * 9/5 + 32)}°`;
const speed = n => state.unit === "C" ? `${round(n)} km/h` : `${round(n * .621371)} mph`;
const weatherInfo = code => weatherCodes[code] || ["Conditions unavailable","🌡️"];
const dayName = (date, index) => index === 0 ? "Today" : new Date(`${date}T12:00:00`).toLocaleDateString(undefined,{weekday:"long"});
const localTime = iso => new Date(iso).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",timeZone:state.timezone});
const showNotice = message => { $("notice").textContent = message; $("notice").classList.remove("hidden"); };
const hideNotice = () => $("notice").classList.add("hidden");

function updateClock(){
  $("today-label").textContent = new Date().toLocaleDateString(undefined,{weekday:"long",month:"long",day:"numeric",timeZone:state.timezone});
}
function direction(deg){
  return ["N","NE","E","SE","S","SW","W","NW"][Math.round(deg/45)%8];
}
function uvText(value){
  if(value < 3) return "Low exposure";
  if(value < 6) return "Moderate exposure";
  if(value < 8) return "High exposure";
  if(value < 11) return "Very high exposure";
  return "Extreme exposure";
}
function aqiInfo(aqi){
  if(aqi <= 20) return ["Good","Air quality is very good"];
  if(aqi <= 40) return ["Fair","Air quality is generally acceptable"];
  if(aqi <= 60) return ["Moderate","Sensitive people may notice effects"];
  if(aqi <= 80) return ["Poor","Consider reducing prolonged outdoor exertion"];
  if(aqi <= 100) return ["Very poor","Limit prolonged outdoor exertion"];
  return ["Extremely poor","Avoid prolonged outdoor exertion"];
}
async function fetchJSON(url){
  const response = await fetch(url);
  if(!response.ok) throw new Error(`Weather service returned ${response.status}`);
  return response.json();
}
async function loadWeather(){
  hideNotice();
  $("condition-text").textContent = "Refreshing conditions…";
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude:state.lat,longitude:state.lon,timezone:"auto",
    current:"temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m,wind_direction_10m,cloud_cover",
    hourly:"temperature_2m,precipitation_probability,weather_code,uv_index,wind_speed_10m,wind_direction_10m,cloud_cover",
    daily:"weather_code,temperature_2m_max,temperature_2m_min,sunrise,sunset,precipitation_sum,uv_index_max",
    forecast_days:"7"
  });
  try{
    const [weather, air] = await Promise.all([
      fetchJSON(url.toString()),
      fetchJSON(`https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${state.lat}&longitude=${state.lon}&timezone=auto&current=european_aqi,pm2_5,pm10,ozone`)
        .catch(()=>null)
    ]);
    state.weather = weather; state.air = air; state.timezone = weather.timezone || state.timezone;
    renderWeather(); renderAir(); updateClock();
    $("updated-label").textContent = `Updated ${new Date().toLocaleTimeString([],{hour:"2-digit",minute:"2-digit"})}`;
  }catch(error){
    $("condition-text").textContent = "Weather unavailable";
    showNotice("We couldn't load weather data. Check your internet connection and try again. " + error.message);
  }
}
function renderWeather(){
  const w=state.weather,c=w.current,d=w.daily;
  const [label,icon]=weatherInfo(c.weather_code);
  $("place-name").textContent=state.city;
  $("place-meta").textContent=[state.region,state.country].filter(Boolean).join(", ");
  $("condition-icon").textContent=icon;
  $("current-temp").textContent=round(state.unit==="C"?c.temperature_2m:c.temperature_2m*9/5+32);
  $("temp-unit").textContent=state.unit==="C"?"°C":"°F";
  $("condition-text").textContent=label;
  $("feels-like").textContent=temp(c.apparent_temperature);
  $("high-low").textContent=`H: ${temp(d.temperature_2m_max[0])}  L: ${temp(d.temperature_2m_min[0])}`;
  $("humidity").textContent=`${c.relative_humidity_2m}%`;
  $("wind").textContent=speed(c.wind_speed_10m);
  $("wind-direction").textContent=`${direction(c.wind_direction_10m)} direction`;
  $("precip").textContent=`${d.precipitation_sum[0]} mm`;
  $("uv").textContent=d.uv_index_max[0];
  $("uv-label").textContent=uvText(d.uv_index_max[0]);
  $("sunrise").textContent=localTime(d.sunrise[0]);
  $("sunset").textContent=localTime(d.sunset[0]);
  const duration=(new Date(d.sunset[0])-new Date(d.sunrise[0]))/3600000;
  $("day-length").textContent=`Daylight duration: ${Math.floor(duration)}h ${Math.round((duration%1)*60)}m`;
  $("daylight-label").textContent=`☼ ${Math.floor(duration)}h ${Math.round((duration%1)*60)}m daylight`;
  renderHourly(); renderForecastTimeline(); renderDaily();
}
function renderHourly(){
  const h=state.weather.hourly;
  const now=state.weather.current.time;
  let start=h.time.findIndex(t=>t>=now); if(start<0) start=0;
  const items=h.time.slice(start,start+24);
  $("hourly-list").innerHTML=items.map((time,i)=>{
    const idx=start+i,[,icon]=weatherInfo(h.weather_code[idx]);
    const label=i===0?"Now":new Date(time).toLocaleTimeString([],{hour:"numeric",timeZone:state.timezone});
    return `<div class="hour-item"><div class="hour-time">${label}</div><div class="hour-icon">${icon}</div><div class="hour-temp">${temp(h.temperature_2m[idx])}</div><div class="hour-rain">☂ ${h.precipitation_probability[idx] ?? 0}%</div></div>`;
  }).join("");
}
function updateForecastTimeline(){
  const h = state.weather?.hourly;
  if(!h || !h.time?.length) return;

  let start = h.time.findIndex(t => t >= state.weather.current.time);
  if(start < 0) start = 0;

  const slider = $("forecast-map-slider");
  const maxIndex = Math.min(23, h.time.length - start - 1);
  slider.max = Math.max(0, maxIndex);

  const offset = Math.min(Number(slider.value) || 0, maxIndex);
  slider.value = offset;

  const index = start + offset;
  const time = h.time[index];
  const [, icon] = weatherInfo(h.weather_code[index]);
  const label = new Date(time).toLocaleString([], {
    weekday:"short", hour:"numeric", minute:"2-digit", timeZone:state.timezone
  });

  $("forecast-map-time").textContent = label + " " + icon;

  const cloud = h.cloud_cover?.[index];
  const wind = h.wind_speed_10m?.[index];
  const windDir = h.wind_direction_10m?.[index];

  $("forecast-map-details").innerHTML = `
    <span><strong>Temperature</strong>${temp(h.temperature_2m[index])}</span>
    <span><strong>Rain chance</strong>${h.precipitation_probability[index] ?? "—"}%</span>
    <span><strong>Cloud cover</strong>${cloud == null ? "—" : cloud + "%"}</span>
    <span><strong>Wind</strong>${wind == null ? "—" : speed(wind)} ${windDir == null ? "" : direction(windDir)}</span>
  `;
}

function renderForecastTimeline(){
  const slider = $("forecast-map-slider");
  if(!slider) return;
  slider.value = 0;
  updateForecastTimeline();
}

function renderDaily(){
  const d=state.weather.daily;
  $("daily-list").innerHTML=d.time.map((date,i)=>{
    const [label,icon]=weatherInfo(d.weather_code[i]);
    return `<div class="day-row"><div class="day-name">${dayName(date,i)}</div><div class="day-condition"><span class="day-icon">${icon}</span><span>${label}</span></div><div class="day-rain">☂ ${d.precipitation_sum[i]} mm</div><div class="day-temps">${temp(d.temperature_2m_max[i])}<span>${temp(d.temperature_2m_min[i])}</span></div></div>`;
  }).join("");
}
function renderAir(){
  const current=state.air?.current;
  if(!current || current.european_aqi==null){$("aqi-status").textContent="Air quality unavailable";$("aqi-description").textContent="Air quality service did not return data";return;}
  const aqi=round(current.european_aqi),[status,description]=aqiInfo(aqi);
  $("aqi-number").textContent=aqi;$("aqi-status").textContent=status;$("aqi-description").textContent=description;
  $("aqi-bar").style.left=`${Math.min(96,Math.max(1,aqi/100*100))}%`;
  $("pm25").textContent=current.pm2_5 ?? "—";$("pm10").textContent=current.pm10 ?? "—";$("ozone").textContent=current.ozone ?? "—";
}
async function searchCity(query){
  if(!query.trim()) return;
  $("search-results").classList.remove("hidden");
  $("search-results").innerHTML="<button disabled>Searching places…</button>";
  try{
    const data=await fetchJSON(`https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query)}&count=7&language=en&format=json`);
    const results=data.results||[];
    if(!results.length){$("search-results").innerHTML="<button disabled>No matching cities found</button>";return;}
    $("search-results").innerHTML=results.map((p,i)=>`<button data-index="${i}">${p.name}${p.admin1?`, ${p.admin1}`:""}${p.country?`, ${p.country}`:""}</button>`).join("");
    $("search-results").querySelectorAll("button[data-index]").forEach(btn=>btn.addEventListener("click",()=>{
      const p=results[Number(btn.dataset.index)];
      state.lat=p.latitude;state.lon=p.longitude;state.city=p.name;state.region=p.admin1||"";state.country=p.country||"";state.timezone=p.timezone||"auto";
      $("city-search").value="";$("search-results").classList.add("hidden");
loadWeather();
    }));
  }catch(e){$("search-results").innerHTML="<button disabled>Search failed. Try again.</button>";}
}
function useLocation(){
  if(!navigator.geolocation){showNotice("Location is not supported by this browser. Search for a city instead.");return;}
  $("location-button").textContent="…";
  navigator.geolocation.getCurrentPosition(async pos=>{
    state.lat=pos.coords.latitude;state.lon=pos.coords.longitude;
    try{
      const data=await fetchJSON(`https://geocoding-api.open-meteo.com/v1/reverse?latitude=${state.lat}&longitude=${state.lon}&language=en&format=json`);
      const p=data.results?.[0];state.city=p?.name||"Your location";state.region=p?.admin1||"";state.country=p?.country||"";
    }catch{state.city="Your location";state.region="";}
    $("location-button").textContent="◎";loadWeather();
  },err=>{
    $("location-button").textContent="◎";
    showNotice(err.code===1?"Location permission was denied. You can still search for any city.":"Couldn't determine your location. Please search for a city.");
  },{enableHighAccuracy:false,timeout:10000});
}
$("search-button").addEventListener("click",()=>searchCity($("city-search").value));
$("city-search").addEventListener("keydown",e=>{if(e.key==="Enter")searchCity(e.target.value);if(e.key==="Escape")$("search-results").classList.add("hidden");});
$("city-search").addEventListener("input",()=>{if(!$("city-search").value.trim())$("search-results").classList.add("hidden");});
$("location-button").addEventListener("click",useLocation);
$("forecast-map-slider").addEventListener("input", updateForecastTimeline);
$("unit-toggle").addEventListener("click",()=>{
  state.unit=state.unit==="C"?"F":"C";
  $("unit-toggle").innerHTML=state.unit==="C"?'<span class="unit-active">°C</span><span>°F</span>':'<span>°C</span><span class="unit-active">°F</span>';
  if(state.weather)renderWeather();
});
document.addEventListener("click",e=>{if(!e.target.closest(".search-wrap"))$("search-results").classList.add("hidden");});
if("serviceWorker" in navigator && location.protocol.startsWith("http")) window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
initWeatherMap();
loadWeather();
