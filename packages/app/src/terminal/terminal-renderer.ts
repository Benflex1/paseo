/**
 * Which xterm renderer draws a web terminal. `dom` paints text through the browser's own text
 * engine. `webgl` draws a canvas on the GPU. The default is `dom`: a WebGL surface can stay blank
 * while the PTY, the stream and the xterm buffer are healthy, and the page cannot detect that.
 * See docs/terminal-rendering.md.
 */
export type TerminalRenderer = "dom" | "webgl";

export const DEFAULT_TERMINAL_RENDERER: TerminalRenderer = "dom";

export const TERMINAL_RENDERERS: readonly TerminalRenderer[] = ["dom", "webgl"];
