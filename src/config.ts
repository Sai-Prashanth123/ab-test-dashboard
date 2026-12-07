/**
 * Which data file the dashboard loads on start. Files in ./data/ are served
 * from the site root (vite publicDir = "data").
 *
 * When the real data arrives: put it in ./data/, change `file`, set `isDemo`
 * to false (that removes the DEMO DATA badge).
 */
export const DATA_SOURCE = {
  file: 'demo-data.csv',
  isDemo: true,
};
