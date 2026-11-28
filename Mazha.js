// Variables used by Scriptable.
// These must be at the very top of the file. Do not edit.
// icon-color: teal; icon-glyph: cloud-moon;
// MAZHA 7 — Cloud Edition — Kerala themed live weather widget creator - Athul Peter
const MAZHA_VERSION = "7.2.0";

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
try {
  const req = new Request(BASE + 'config.json');
  req.timeoutInterval = 8;
  const remote = await req.loadJSON();
  if (typeof remote.city === 'string' && Number.isFinite(remote.latitude) && Math.abs(remote.latitude) <= 90 && Number.isFinite(remote.longitude) && Math.abs(remote.longitude) <= 180 && typeof remote.timezone === 'string') {
    Object.assign(SETTINGS, {city: remote.city, latitude: remote.latitude, longitude: remote.longitude, timezone: remote.timezone});
  }
  if (Number.isFinite(remote.refreshMinutes)) SETTINGS.refreshMinutes = Math.max(15, remote.refreshMinutes);
} catch (_) {}
const family = config.runsInWidget ? config.widgetFamily : SETTINGS.preview;
const small = family === 'small';
const large = family === 'large';
const widget = new ListWidget();
widget.setPadding(small ? 12 : 18, small ? 12 : 20, small ? 12 : 18, small ? 12 : 20);
widget.backgroundColor = new Color('#0B2A47');

function label(parent, value, size, options = {}) {
  const t = parent.addText(String(value));
  t.font = options.font || Font.boldSystemFont(size);
  t.textColor = new Color(options.color || '#FFFFFF');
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
      const req = new Request(BASE + encodeURIComponent(filename));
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

// All layout is native Scriptable stacks, avoiding the canvas text clipping issue.
const heading = widget.addStack();
heading.layoutHorizontally();
heading.centerAlignContent();
label(heading, '⌖ ' + SETTINGS.city, small ? 13 : 18, { font: Font.mediumSystemFont(small ? 13 : 18) });
widget.addSpacer(small ? 5 : 10);
if (data) {
  const current = data.current;
  const tempRow = widget.addStack();
  tempRow.layoutHorizontally();
  label(tempRow, rounded(current.temperature_2m) + '°', small ? 46 : large ? 84 : 72);
  const chanceRow = widget.addStack();
  chanceRow.layoutHorizontally();
  label(chanceRow, '☂ ' + rainChance(data) + '%', small ? 14 : 21);
} else {
  label(widget, '—°', small ? 46 : 72);
  label(widget, 'Weather unavailable', small ? 11 : 16);
}

// Preserve the paintings' embedded Malayalam titles and scenic details.
widget.addSpacer();
const panel = widget.addStack();
panel.layoutVertically();
panel.backgroundColor = new Color('#061D32', 0.62);
panel.cornerRadius = 12;
panel.setPadding(small ? 8 : 12, small ? 9 : 14, small ? 8 : 12, small ? 9 : 14);
const infoRow = panel.addStack();
infoRow.layoutHorizontally();
infoRow.centerAlignContent();
if (data) {
  label(infoRow, 'H ' + rounded(data.daily.temperature_2m_max[0]) + '°', small ? 12 : 18);
  infoRow.addSpacer(9);
  label(infoRow, 'L ' + rounded(data.daily.temperature_2m_min[0]) + '°', small ? 12 : 18);
} else {
  label(infoRow, 'Check connection', small ? 11 : 16);
}
infoRow.addSpacer();
label(infoRow, 'Mazha', small ? 12 : 18, { font: Font.italicSystemFont(small ? 12 : 18) });
if (large && data) {
  panel.addSpacer(5);
  label(panel, 'Feels like ' + rounded(data.current.apparent_temperature) + '°  ·  Rain ' + rainChance(data) + '%', 14, { font: Font.mediumSystemFont(14) });
}
if (forecast.cached) {
  panel.addSpacer(4);
  label(panel, 'Saved forecast · offline', small ? 9 : 12, { font: Font.mediumSystemFont(small ? 9 : 12) });
}
widget.refreshAfterDate = new Date(Date.now() + (forecast.cached ? 15 : SETTINGS.refreshMinutes) * 60000);
Script.setWidget(widget);
if (config.runsInApp) {
  if (family === 'medium') await widget.presentMedium();
  else if (family === 'large') await widget.presentLarge();
  else await widget.presentSmall();
}
Script.complete();
