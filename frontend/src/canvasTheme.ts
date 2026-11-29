// Canvas colours per theme. The canvas, its toolbars and the node cards draw with
// inline styles (React Flow's <Background> takes a literal colour, not a CSS
// variable), so the palette lives here and both Canvas.tsx and K9Node.tsx read it.
// Dark keeps the values the canvas always had. Light is a real light canvas:
// paper background, square grid, white cards with the role colour as the border.

export interface CanvasPalette {
  bg: string;            // pane background (also the exported image background)
  grid: string;          // background pattern colour
  gridVariant: 'dots' | 'lines';
  gridGap: number;
  glass: string;         // floating toolbars (layer tabs, Save Image)
  glassBorder: string;
  glassText: string;
  tabIdle: string;       // unselected layer tab text
  nodeBg: string;
  nodeText: string;
  nodeSub: string;       // ABB class line
  handleBorder: string;
  nodeShadow: (roleColor: string) => string;
  systemBg: string;      // dashed "system" nodes (message bus)
  systemBorder: string;
  systemLabel: string;
  systemText: string;
}

export const DARK_CANVAS: CanvasPalette = {
  bg: '#1e1e2e',
  grid: '#2a2a3a',
  gridVariant: 'dots',
  gridGap: 20,
  glass: 'rgba(20,20,32,0.85)',
  glassBorder: '#2a2a35',
  glassText: '#c9cadb',
  tabIdle: '#8892a4',
  nodeBg: '#1e1e2e',
  nodeText: '#e2e2f0',
  nodeSub: '#6b6b8a',
  handleBorder: '#0a0a12',
  nodeShadow: (c) => `0 2px 12px ${c}22`,
  systemBg: '#0d0d1a',
  systemBorder: '#334155',
  systemLabel: '#475569',
  systemText: '#64748b',
};

export const LIGHT_CANVAS: CanvasPalette = {
  bg: '#faf9f6',
  grid: '#e7e4dd',
  gridVariant: 'lines',
  gridGap: 24,
  glass: 'rgba(255,255,255,0.92)',
  glassBorder: '#e2dfd8',
  glassText: '#33373d',
  tabIdle: '#6b6f78',
  nodeBg: '#ffffff',
  nodeText: '#17191c',
  nodeSub: '#7a7f88',
  handleBorder: '#ffffff',
  nodeShadow: () => '0 1px 2px rgba(0,0,0,0.04), 0 4px 14px rgba(23,25,28,0.06)',
  systemBg: '#f3f1ec',
  systemBorder: '#c9c4b9',
  systemLabel: '#8a8f98',
  systemText: '#5f656e',
};

export const canvasPalette = (theme: 'dark' | 'light'): CanvasPalette =>
  theme === 'light' ? LIGHT_CANVAS : DARK_CANVAS;
