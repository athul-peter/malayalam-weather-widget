// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: cloud-moon;
// MAZHA 8 — Cloud Edition — Kerala themed live weather widget creator - Athul Peter


const MAZHA_VERSION = "8.0.0";
const BASE = "https://raw.githubusercontent.com/athul-peter/malayalam-weather-widget/main/";
const SETTINGS = {
  city: 'Swansea',
  latitude: 51.66133,
  longitude: -3.9436,
  timezone: 'Europe/London',
  refreshMinutes: 30,
  preview: 'small', // 'small', 'medium', or 'large' when run in the app
  debug: false      // true: show artwork filename in Scriptable's log
};

const ART = {
  sun: 'Mazha_Sun.jpg',
  cloud: 'Mazha_Cloud.jpg',
  rain: 'Mazha_Rain.jpg',
  snow: 'Mazha_Snow.jpg',
  moon: 'Mazha_Moon_Night.png',
  cloudNight: 'Mazha_Cloudy_Night.jpg',
  rainNight: 'Mazha_Rainy_Night.jpg',
  snowNight: 'Mazha_Snowy_Night.jpg'
};

const iCloud = FileManager.iCloud();
const onDevice = FileManager.local();
const cacheDir = onDevice.joinPath(onDevice.documentsDirectory(), 'MazhaCache');
if (!onDevice.fileExists(cacheDir)) onDevice.createDirectory(cacheDir, true);
const defaults = {theme:'default', greeting:'', announcement:'', artworkRevision:'1', color:'#FFFFFF', panelColor:'#061D32', panelOpacity:0.62, temperatureSize:46, headingSize:13, rainSize:14, footerSize:12, padding:12, topGap:5, alignment:'left', temperaturePosition:'top', showRain:true, showHighLow:true, showFeelsLike:false, showCity:true};
const design = {...defaults};
const configPath = onDevice.joinPath(cacheDir, 'design-v8.json');
let remote = {};
try {
  const req = new Request(BASE + 'config.json?t=' + Date.now());
  req.timeoutInterval = 8;
  remote = await req.loadJSON();
  if (!remote || typeof remote !== 'object' || Array.isArray(remote)) throw new Error('Invalid config');
  onDevice.writeString(configPath, JSON.stringify(remote));
} catch (_) { try { remote = JSON.parse(onDevice.readString(configPath)); } catch (_) { remote = {}; } }
if (!remote || typeof remote !== 'object') remote = {};
if (typeof remote.city === 'string' && Number.isFinite(remote.latitude) && Math.abs(remote.latitude)<=90 && Number.isFinite(remote.longitude) && Math.abs(remote.longitude)<=180 && typeof remote.timezone==='string') Object.assign(SETTINGS,{city:remote.city.slice(0,40),latitude:remote.latitude,longitude:remote.longitude,timezone:remote.timezone});
if (Number.isFinite(remote.refreshMinutes)) SETTINGS.refreshMinutes=Math.max(15,Math.min(180,remote.refreshMinutes));
const themes = remote.themes || {};
const theme = typeof remote.theme==='string' && Object.prototype.hasOwnProperty.call(themes,remote.theme) ? themes[remote.theme] : {};
const options = {...remote.design,...theme?.design};
for (const k of ['color','panelColor']) if (/^#[0-9a-f]{6}$/i.test(options[k])) design[k]=options[k];
for (const [k,min,max] of [['temperatureSize',20,65],['headingSize',9,24],['rainSize',9,24],['footerSize',8,20],['padding',4,22],['topGap',0,25],['panelOpacity',0,1]]) if(Number.isFinite(options[k])) design[k]=Math.max(min,Math.min(max,options[k]));
for(const k of ['showRain','showHighLow','showFeelsLike','showCity']) if(typeof options[k]==='boolean') design[k]=options[k];
for(const k of ['greeting','announcement']) if(typeof options[k]==='string') design[k]=options[k].slice(0,100);
if(['left','center','right'].includes(options.alignment)) design.alignment=options.alignment;
if(['top','bottom'].includes(options.temperaturePosition)) design.temperaturePosition=options.temperaturePosition;
if(typeof remote.artworkRevision==='string') design.artworkRevision=remote.artworkRevision.slice(0,40);
const artOptions={...remote.artwork,...theme?.artwork};
for(const k of Object.keys(ART)) if(typeof artOptions[k]==='string' && /^[A-Za-z0-9_-]+\.(jpg|jpeg|png)$/i.test(artOptions[k])) ART[k]=artOptions[k];
const family = config.runsInWidget ? config.widgetFamily : SETTINGS.preview;
const small = family === 'small';
const large = family === 'large';
const widget = new ListWidget();
widget.setPadding(design.padding, design.padding, design.padding, design.padding);
widget.backgroundColor = new Color('#0B2A47');

function label(parent, value, size, options = {}) {
  const t = parent.addText(String(value));
  t.font = options.font || Font.boldSystemFont(size);
  t.textColor = new Color(options.color || design.color);
  t.minimumScaleFactor = 0.55;
  t.lineLimit = options.lines || 1;
  t.shadowColor = new Color('#07182D', 0.88);
  t.shadowRadius = 3;
  t.shadowOffset = new Point(0, 1);
  return t;
}
function rounded(v) {
  return Number.isFinite(Number(v)) ? String(Math.round(Number(v))) : '—';
}
function sceneFor(code, isDay) {
  const snow = (code >= 71 && code <= 77) || (code >= 85 && code <= 86);
  const rain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82) || code >= 95;
  if (snow) return isDay ? 'snow' : 'snowNight';
  if (rain) return isDay ? 'rain' : 'rainNight';
  if (!isDay) return code <= 1 ? 'moon' : 'cloudNight';
  return code <= 1 ? 'sun' : 'cloud';
}
function candidates(key) {
  const fallback = {
    moon: ['moon', 'cloudNight', 'cloud'],
    cloudNight: ['cloudNight', 'cloud', 'moon'],
    rainNight: ['rainNight', 'rain', 'cloudNight'],
    snowNight: ['snowNight', 'snow', 'cloudNight'],
    sun: ['sun', 'cloud'], cloud: ['cloud', 'sun'],
    rain: ['rain', 'cloud'], snow: ['snow', 'cloud']
  };
  return fallback[key] || [key];
}
async function artwork(key) {
  for (const candidate of candidates(key)) {
    const filename = ART[candidate];
    const cloudPath = iCloud.joinPath(iCloud.documentsDirectory(), filename);
    const localPath = onDevice.joinPath(onDevice.documentsDirectory(), filename);
    const cachePath = onDevice.joinPath(cacheDir, filename);
    try {
      const req = new Request(BASE + encodeURIComponent(filename) + "?rev=" + encodeURIComponent(design.artworkRevision));
      req.timeoutInterval = 8;
      const image = await req.loadImage();
      if (image) {
        try { onDevice.writeImage(cachePath, image); } catch (_) {}
        return { image, filename };
      }
    } catch (_) {}
    try { if (onDevice.fileExists(cachePath)) return { image: onDevice.readImage(cachePath), filename }; } catch (_) {}
    // Try the original working package's iCloud path first.
    try {
      if (iCloud.fileExists(cloudPath)) {
        if (iCloud.isFileStoredIniCloud(cloudPath) && !iCloud.isFileDownloaded(cloudPath)) {
          await iCloud.downloadFileFromiCloud(cloudPath);
        }
        const image = iCloud.readImage(cloudPath);
        if (image) {
          try { onDevice.writeImage(cachePath, image); } catch (_) {}
          return { image, filename };
        }
      }
    } catch (e) { if (SETTINGS.debug) console.log('iCloud ' + filename + ': ' + e); }
    // Also support Scriptable's on-device folder and last successfully loaded art.
    for (const path of [localPath, cachePath]) {
      try { if (onDevice.fileExists(path)) return { image: onDevice.readImage(path), filename }; }
      catch (e) { if (SETTINGS.debug) console.log('Local ' + filename + ': ' + e); }
    }
  }
  return null;
}
function rainChance(data) {
  const currentHour = String(data.current.time).slice(0, 13);
  const times = data.hourly && data.hourly.time || [];
  const values = data.hourly && data.hourly.precipitation_probability || [];
  const index = times.findIndex(t => String(t).slice(0, 13) === currentHour);
  if (index >= 0 && values[index] != null) return rounded(values[index]);
  return rounded(data.daily.precipitation_probability_max[0]);
}
async function getWeather() {
  const weatherCache = onDevice.joinPath(cacheDir, 'weather-' + SETTINGS.latitude + '-' + SETTINGS.longitude + '.json');
  try {
    const url = 'https://api.open-meteo.com/v1/forecast' +
      '?latitude=' + SETTINGS.latitude + '&longitude=' + SETTINGS.longitude +
      '&current=temperature_2m,apparent_temperature,weather_code,is_day' +
      '&hourly=precipitation_probability' +
      '&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
      '&forecast_days=1&timezone=' + encodeURIComponent(SETTINGS.timezone);
    const req = new Request(url);
    req.timeoutInterval = 20;
    const data = await req.loadJSON();
    if (data.error || !data.current || !data.daily) throw new Error(data.reason || 'Invalid forecast');
    onDevice.writeString(weatherCache, JSON.stringify(data));
    return { data, cached: false };
  } catch (error) {
    if (SETTINGS.debug) console.log('Weather: ' + error);
    if (onDevice.fileExists(weatherCache)) {
      try { return { data: JSON.parse(onDevice.readString(weatherCache)), cached: true }; }
      catch (_) {}
    }
    return { data: null, cached: false };
  }
}

const forecast = await getWeather();
const data = forecast.data;
const key = data ? sceneFor(Number(data.current.weather_code), Number(data.current.is_day) === 1) : 'cloud';
const picture = await artwork(key);
if (picture) {
  widget.backgroundImage = picture.image;
  if (SETTINGS.debug) console.log('Mazha artwork: ' + picture.filename);
} else {
  const gradient = new LinearGradient();
  gradient.colors = [new Color('#071B37'), new Color('#155477')];
  gradient.locations = [0, 1];
  widget.backgroundGradient = gradient;
  console.log('Mazha: artwork not found. Expected ' + ART[key] + ' in iCloud Drive/Scriptable.');
}

function row(parent, value, size) {
  const r=parent.addStack(); r.layoutHorizontally();
  if(design.alignment!=='left') r.addSpacer();
  label(r,value,size);
  if(design.alignment!=='right') r.addSpacer();
}
if(design.showCity) row(widget,'⌖ '+SETTINGS.city,design.headingSize);
if(design.greeting) row(widget,design.greeting,design.headingSize);
widget.addSpacer(design.topGap);
function temperature() {
  row(widget,data ? rounded(data.current.temperature_2m)+'°' : '—°',design.temperatureSize);
  if(data && design.showRain) row(widget,'☂ '+rainChance(data)+'%',design.rainSize);
  if(!data) row(widget,'Weather unavailable',11);
}
if(design.temperaturePosition==='top') temperature();
widget.addSpacer();
if(design.temperaturePosition==='bottom') temperature();
const panel=widget.addStack(); panel.layoutVertically();
panel.backgroundColor=new Color(design.panelColor,design.panelOpacity); panel.cornerRadius=12;
panel.setPadding(8,9,8,9);
const info=panel.addStack(); info.layoutHorizontally();
if(data && design.showHighLow) {label(info,'H '+rounded(data.daily.temperature_2m_max[0])+'°',design.footerSize);info.addSpacer(9);label(info,'L '+rounded(data.daily.temperature_2m_min[0])+'°',design.footerSize);}
info.addSpacer();label(info,'Mazha',design.footerSize);
if(data && design.showFeelsLike) row(panel,'Feels like '+rounded(data.current.apparent_temperature)+'°',design.footerSize);
if(design.announcement) {const t=label(panel,design.announcement,design.footerSize,{lines:2});}
if(forecast.cached) label(panel,'Saved forecast · offline',9);
widget.refreshAfterDate = new Date(Date.now() + (forecast.cached ? 15 : SETTINGS.refreshMinutes) * 60000);
Script.setWidget(widget);
if (config.runsInApp) {
  if (family === 'medium') await widget.presentMedium();
  else if (family === 'large') await widget.presentLarge();
  else await widget.presentSmall();
}
Script.complete();
