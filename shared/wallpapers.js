// Calm wallpapers, drawn here so nothing is downloaded. Each one is a CSS background: [name, css].

const scene = (sky, shapes) => {
  const stops = sky.map((c, i) => `<stop offset="${i / (sky.length - 1)}" stop-color="${c}"/>`).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice"><defs><linearGradient id="s" x2="0" y2="1">${stops}</linearGradient></defs><rect width="1600" height="900" fill="url(#s)"/>${shapes}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}") center bottom / cover no-repeat`;
};
const hill = (fill, d) => `<path fill="${fill}" d="${d}V900H0z"/>`;
// the same scattered stars every time
const scatter = (i, k) => { const x = Math.sin((i + 1) * k) * 43758.5453; return x - Math.floor(x); };
const stars = Array.from({ length: 90 }, (_, i) => `<circle cx="${Math.round(scatter(i, 12.9898) * 1600)}" cy="${Math.round(scatter(i, 78.233) * 560)}" r="${0.6 + (i % 4) * 0.35}" opacity="${0.25 + (i % 5) * 0.13}"/>`).join('');

export const BG_PRESETS = {
  dusk: ['Dusk', 'linear-gradient(160deg, #2b3350 0%, #57486f 48%, #b0657a 100%)'],
  aurora: ['Aurora', 'radial-gradient(900px 600px at 20% 0%, #1f7a6d 0%, transparent 70%), radial-gradient(1000px 700px at 90% 20%, #39468f 0%, transparent 70%), #141c2c'],
  dunes: ['Dunes', 'linear-gradient(170deg, #40344a 0%, #8a5a4c 55%, #c99a62 100%)'],
  forest: ['Forest', 'linear-gradient(165deg, #16241f 0%, #2c4d40 60%, #6b8a5e 100%)'],
  ocean: ['Ocean', 'linear-gradient(180deg, #12233a 0%, #1f4e6b 60%, #3f8795 100%)'],
  graphite: ['Graphite', 'linear-gradient(180deg, #2c2c30 0%, #1b1b1e 100%)'],
  mountains: ['Mountains', scene(['#0d1526', '#24375a', '#5a5f86'],
    hill('#2c3b5e', 'M0 610 190 470 330 560 560 380 760 560 930 450 1130 590 1330 420 1600 600')
    + hill('#1c2945', 'M0 720 240 590 430 690 680 540 900 700 1120 600 1340 710 1600 580')
    + hill('#101a2e', 'M0 810 300 710 620 800 940 700 1260 810 1600 720'))],
  desert: ['Desert night', scene(['#0b1020', '#2a2340', '#6d4450'],
    `<g fill="#fff">${stars}</g><circle cx="1240" cy="190" r="46" fill="#efe2c4"/>`
    + hill('#54343c', 'M0 650C260 560 480 700 800 620S1330 560 1600 660')
    + hill('#3b2530', 'M0 740C330 640 620 790 960 700S1420 680 1600 750')
    + hill('#241722', 'M0 830C300 760 700 860 1040 790S1450 790 1600 830'))],
  lake: ['Still lake', scene(['#13202c', '#2f5061', '#7d8f8d'],
    '<path fill="#213c49" d="M0 520 220 420 420 510 640 390 860 520 1080 430 1320 520 1600 410V560H0z"/><rect y="560" width="1600" height="340" fill="#1b3441"/><path fill="#17303c" d="M0 560H1600V600L1320 610 1080 670 860 605 640 700 420 615 220 670 0 605z"/>'
    + '<g fill="#8fa5a4" opacity=".22"><rect x="300" y="720" width="420" height="3"/><rect x="820" y="770" width="520" height="3"/><rect x="180" y="820" width="360" height="3"/></g>')],
  starry: ['Starry sky', scene(['#05070f', '#0c1328', '#1c2747'], `<g fill="#fff">${stars}</g>${hill('#070b16', 'M0 830C360 770 760 850 1120 800S1480 790 1600 820')}`)],
  mist: ['Misty hills', scene(['#26332f', '#4a5f58', '#7f9089'],
    hill('#566d65', 'M0 560C240 480 460 600 760 520S1300 470 1600 560')
    + hill('#3d534c', 'M0 670C300 590 600 710 900 630S1400 600 1600 680')
    + hill('#273a34', 'M0 790C340 720 700 820 1060 750S1450 740 1600 790'))],
  sand: ['Warm sand', 'linear-gradient(175deg, #2a2320 0%, #5d4a3d 55%, #8f7359 100%)'],
};
