import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';

/**
 * The colours of a nineteenth century woodblock print: undyed paper, Prussian blue,
 * ochre and moss, black keylines, and vermilion kept for one thing, the storms nobody warned of.
 */
export const ejiriTheme = defineTheme({
  name: 'ejiri',
  extends: neutralTheme,
  typography: {
    scale: { base: 18, ratio: 1.2 },
    body: { family: 'Alegreya Variable', fallbacks: 'Georgia, serif' },
    heading: { family: 'Alegreya Variable', fallbacks: 'Georgia, serif' },
  },
  tokens: {
    '--color-background-body': '#efe5cd',
    '--color-background-surface': '#f6eeda',
    '--color-background-card': '#f6eeda',
    '--color-background-popover': '#f8f2e2',
    '--color-background-muted': '#e2d5b6',
    '--color-text-primary': '#23262e',
    '--color-text-secondary': '#4d4c49',
    '--color-text-accent': '#1d3f66',
    '--color-accent': '#1d3f66',
    '--color-on-accent': '#f8f2e2',
    '--color-border': '#bfae88',
    '--color-border-emphasized': '#77694c',
    '--radius-inner': '0px',
    '--radius-element': '0px',
    '--radius-container': '0px',
  },
  localTokens: {
    '--key': '#23262e',
    '--paper': '#efe5cd',
    '--sheet': '#fbf6e9',
    '--prussian': '#1d3f66',
    '--water': '#8fb0b4',
    '--ochre': '#d6a645',
    '--moss': '#8a9668',
    '--earth': '#d9c496',
    '--ridge': '#b9c3b1',
    '--vermilion': '#bf3b26',
  },
});
