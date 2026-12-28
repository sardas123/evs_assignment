// CleanSpot: front-end prototype. Data is kept in this browser (localStorage).
const KEY = 'cleanspot.reports.v1';
const STATUS = ['Received', 'Assigned', 'Cleared'];
const TYPE_LABEL = {household:'Household waste', construction:'Construction debris', ewaste:'E-waste', hazardous:'Hazardous waste', medical:'Medical waste'};
const SITE_LABEL = {none:'No sensitive site nearby', road:'Busy roadside', drain:'Near a drain or canal', water:'Near a lake or river', school:'Near a school or hospital'};

// Priority scoring. In the full system an AI model would classify the photo and
// GIS data would supply the "nearby" information; here the citizen chooses them.
const TYPE_PTS = {household:1, construction:2, ewaste:3, hazardous:3, medical:3};
const SITE_PTS = {none:0, road:1, drain:3, water:3, school:3};
const SIZE_PTS = {small:1, medium:2, large:3};

const $ = s => document.querySelector(s);
let reports = load();
let photoData = '';
let coords = null;

function seed() {
  const now = Date.now(), h = 3600000;
  return [
    {id:1, type:'construction', size:'large', site:'water', desc:'Rubble near the lake edge', photo:'', lat:12.9385, lng:77.7410, status:0, created:now-5*h},
    {id:2, type:'household', size:'medium', site:'school', desc:'Garbage outside school gate', photo:'', lat:12.9716, lng:77.5946, status:0, created:now-9*h},
    {id:3, type:'ewaste', size:'small', site:'road', desc:'Old monitors on the service road', photo:'', lat:12.9352, lng:77.6245, status:1, created:now-20*h},
    {id:4, type:'household', size:'small', site:'none', desc:'Bags at the park corner', photo:'', lat:12.9988, lng:77.5530, status:0, created:now-40*h}
  ];
}
function load() {
  try { const r = JSON.parse(localStorage.getItem(KEY)); if (Array.isArray(r)) return r; } catch (e) {}
  return seed();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(reports)); }
  catch (e) { toast('Browser storage is full, so changes are not saved'); }
}

function score(r) { return TYPE_PTS[r.type] + SITE_PTS[r.site] + SIZE_PTS[r.size]; }
function level(r) { const s = score(r); return s >= 7 ? 'High' : s >= 5 ? 'Medium' : 'Low'; }
function reason(r) {
  const bits = [TYPE_LABEL[r.type], r.size + ' size'];
  if (r.site !== 'none') bits.push(SITE_LABEL[r.site].toLowerCase());
  return bits.join(', ');
}

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
}

// Tabs
document.querySelectorAll('nav button').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('nav button').forEach(x => x.setAttribute('aria-selected', x === b));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('on', v.id === b.dataset.view));
  if (b.dataset.view === 'dash') render();
}));

// Photo: resized so it fits in browser storage
$('#photo').addEventListener('change', e => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, 480 / img.width);
      const c = document.createElement('canvas');
      c.width = img.width * scale; c.height = img.height * scale;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      photoData = c.toDataURL('image/jpeg', 0.7);
      const p = $('#preview'); p.src = photoData; p.hidden = false;
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
});

// Location
$('#locBtn').addEventListener('click', () => {
  if (!navigator.geolocation) { $('#locText').textContent = 'Location is not supported on this device'; return; }
  $('#locText').textContent = 'Finding location...';
  navigator.geolocation.getCurrentPosition(pos => {
    coords = {lat: pos.coords.latitude, lng: pos.coords.longitude};
    $('#locText').textContent = coords.lat.toFixed(4) + ', ' + coords.lng.toFixed(4);
  }, () => { $('#locText').textContent = 'Could not get location. Allow access and try again.'; });
});

// Submit
$('#form').addEventListener('submit', e => {
  e.preventDefault();
  const err = $('#error');
  if (!photoData) { err.textContent = 'Please add a photo of the waste.'; err.hidden = false; return; }
  err.hidden = true;
  const r = {
    id: Date.now(), type: $('#type').value, size: $('#size').value, site: $('#site').value,
    desc: $('#desc').value.trim(), photo: photoData,
    lat: coords ? coords.lat : null, lng: coords ? coords.lng : null,
    status: 0, created: Date.now()
  };
  reports.push(r); save();
  const res = $('#result');
  res.hidden = false;
  res.innerHTML = '<h2>Report received</h2><p><span class="tag ' + level(r) + '">' + level(r) + ' priority</span></p>' +
    '<p class="note">Based on: ' + esc(reason(r)) + '. It is now in the authority queue.</p>';
  $('#form').reset(); photoData = ''; coords = null;
  $('#preview').hidden = true; $('#locText').textContent = 'Location not set';
  toast('Report submitted');
});

// Dashboard
function esc(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function ago(t) { const h = Math.round((Date.now() - t) / 3600000); return h < 1 ? 'just now' : h < 24 ? h + ' h ago' : Math.round(h / 24) + ' d ago'; }

function render() {
  const open = reports.filter(r => r.status < 2);
  $('#sOpen').textContent = open.length;
  $('#sHigh').textContent = open.filter(r => level(r) === 'High').length;
  $('#sDone').textContent = reports.length - open.length;

  const f = $('#filter').value;
  const rows = reports.filter(r => f === 'all' || r.status === +f)
    .sort((a, b) => (a.status === 2) - (b.status === 2) || score(b) - score(a) || b.created - a.created);

  $('#list').innerHTML = rows.length ? rows.map(r =>
    '<div class="item">' + (r.photo ? '<img src="' + r.photo + '" alt="Photo of reported waste">' : '<div class="ph" aria-hidden="true"></div>') +
    '<div class="body"><span class="tag ' + level(r) + '">' + level(r) + '</span> <b>' + esc(TYPE_LABEL[r.type]) + '</b>' +
    '<small>' + esc(reason(r)) + ' · ' + ago(r.created) + '</small>' +
    (r.desc ? '<p>' + esc(r.desc) + '</p>' : '') +
    '<small>Status: ' + STATUS[r.status] + '</small>' +
    (r.status < 2 ? '<button class="btn alt small" data-id="' + r.id + '">' + (r.status === 0 ? 'Assign to crew' : 'Mark as cleared') + '</button>' : '') +
    '</div></div>').join('') : '<p class="note">No reports here.</p>';

  drawMap();
}

function drawMap() {
  const pts = reports.filter(r => r.lat !== null && r.lng !== null);
  const svg = $('#map');
  if (!pts.length) { svg.innerHTML = '<text x="20" y="110" fill="currentColor" font-size="12">No located reports yet</text>'; return; }
  const lats = pts.map(r => r.lat), lngs = pts.map(r => r.lng);
  const minLat = Math.min(...lats), maxLat = Math.max(...lats), minLng = Math.min(...lngs), maxLng = Math.max(...lngs);
  const dLat = (maxLat - minLat) || 1, dLng = (maxLng - minLng) || 1;
  const col = {High:'#C8402B', Medium:'#F2B705', Low:'#2E7D4F'};
  svg.innerHTML = pts.map(r => {
    const x = 20 + (pts.length > 1 ? (r.lng - minLng) / dLng : .5) * 260;
    const y = 20 + (pts.length > 1 ? (maxLat - r.lat) / dLat : .5) * 180;
    const op = r.status === 2 ? .3 : 1, rad = 5 + SIZE_PTS[r.size] * 2;
    return '<circle cx="' + x + '" cy="' + y + '" r="' + (rad + 8) + '" fill="' + col[level(r)] + '" opacity="' + op * .2 + '"/>' +
      '<circle cx="' + x + '" cy="' + y + '" r="' + rad + '" fill="' + col[level(r)] + '" opacity="' + op + '"><title>' + esc(TYPE_LABEL[r.type]) + '</title></circle>';
  }).join('');
}

$('#list').addEventListener('click', e => {
  const b = e.target.closest('button[data-id]');
  if (!b) return;
  const r = reports.find(x => x.id === +b.dataset.id);
  if (r && r.status < 2) { r.status++; save(); render(); toast('Status: ' + STATUS[r.status]); }
});
$('#filter').addEventListener('change', render);
$('#reset').addEventListener('click', () => { reports = seed(); save(); render(); toast('Sample data restored'); });

render();
