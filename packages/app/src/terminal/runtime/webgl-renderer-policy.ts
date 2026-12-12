/**
 * xterm's WebGL renderer can leave the terminal canvas blank at fractional
 * device pixel ratios (xtermjs/xterm.js#4728). The DOM renderer paints
 * correctly there, so only opt into WebGL at whole-number ratios.
 */
export function shouldUseWebglRenderer(devicePixelRatio: number): boolean {
  return Number.isInteger(devicePixelRatio);
}
