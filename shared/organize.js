// Sorting shortcuts into category cells.
export const CELL_COLORS = ['#5d8dfb', '#4fbf87', '#ef6b6b', '#e0a33e', '#b07cf5', '#3fc1c9', '#ef7fb3', '#9a9aa4'];
// Offered after those when choosing a color. New cells keep cycling through the first eight.
export const MORE_COLORS = ['#2f5fe0', '#1f9d55', '#c8323a', '#f2c230', '#7a4fe0', '#8fd14f', '#d4af37', '#f4f4f6'];

// First match wins, so the specific hosts come before the broad ones.
export const CELLS = [
  { name: 'AI', color: '#b07cf5', match: /gemini\.google|deepseek\.com|claude\.ai|huggingface\.co|chatgpt\.com|openai\.com|perplexity\.ai|copilot\.microsoft|mistral\.ai|midjourney/ },
  { name: 'Learn', color: '#3fc1c9', match: /\.edu([./:]|$)|\.ac\.[a-z]{2}([/:]|$)|wikipedia\.org|khanacademy|duolingo|coursera|udemy|udacity|edx\.org|freecodecamp|codecademy|exercism|roadmap\.sh|ted\.com|brilliant\.org|quizlet/ },
  { name: 'Code', color: '#4fbf87', match: /github\.(com|io)|gitlab\.com|bitbucket\.org|stackoverflow|developer\.mozilla|codepen|npmjs|vercel|netlify|replit|firebase\.google|aws\.amazon|portal\.azure|console\.cloud\.google|docker\.com/ },
  { name: 'Work & mail', color: '#5d8dfb', match: /mail\.|outlook|proton\.me|tuta(nota)?\.com|(drive|docs|calendar|keep|meet)\.google|office\.com|notion|slack\.com|trello|asana|zoom\.us|teams\.microsoft|dropbox|nextcloud|figma|canva\.com|linkedin/ },
  { name: 'Science', color: '#ef6b6b', match: /nasa\.gov|nationalgeographic|britannica|[/.]nature\.com|wolframalpha|sciencedirect|scientificamerican|newscientist|arxiv\.org/ },
  { name: 'Everyday', color: '#e0a33e', match: /./ },
];
// The shorter version folds related cells together.
export const CELL_SETS = {
  6: { cells: CELLS.map(({ name, color }) => ({ name, color })), fold: {} },
  4: {
    cells: [{ name: 'Work & AI', color: '#5d8dfb' }, { name: 'Code & learn', color: '#4fbf87' }, { name: 'Science', color: '#ef6b6b' }, { name: 'Everyday', color: '#e0a33e' }],
    fold: { AI: 'Work & AI', 'Work & mail': 'Work & AI', Code: 'Code & learn', Learn: 'Code & learn' },
  },
};
export function cellFor(url, count = 6) {
  const { name } = CELLS.find((c) => c.match.test(url)) || CELLS.at(-1);
  return CELL_SETS[count].fold[name] || name;
}
