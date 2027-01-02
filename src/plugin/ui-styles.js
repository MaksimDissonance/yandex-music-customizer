import { ONEST_FONT_CSS } from './fonts.js';

// Visual language is taken from the "Соберёмся" app (clean-blue theme):
// #f7f8fa canvas, white 24px cards, #2563eb accent, pill controls, Onest font,
// soft cool shadows. Dissonance keeps the same system with its own "D" mark.
export const SHADOW_CSS = `${ONEST_FONT_CSS}
:host {
  all: initial;
  position: fixed;
  inset: 0;
  z-index: 2147483000;
  pointer-events: none;
  --u-bg: #f7f8fa;
  --u-surface: #ffffff;
  --u-surface-2: #f1f3f6;
  --u-ink: #101114;
  --u-muted: #667085;
  --u-border: #e4e7ec;
  --u-accent: #2563eb;
  --u-accent-hover: #1d4ed8;
  --u-accent-ink: #ffffff;
  --u-accent-soft: #eaf1ff;
  --u-accent-soft-ink: #1d4ed8;
  --u-accent-gradient: linear-gradient(135deg, #2563eb, #60a5fa);
  --u-hero-bg: linear-gradient(135deg, #edf4ff 0%, #ffffff 55%, #f0f7ff 100%);
  --u-success-bg: #ecfdf3;
  --u-success-ink: #067647;
  --u-danger: #b42318;
  --u-danger-bg: #fef3f2;
  --u-warning-bg: #fff6e5;
  --u-warning-ink: #9a5b00;
  --u-bg-image: none;
  --u-radius-panel: 28px;
  --u-radius-card: 24px;
  --u-radius-tile: 20px;
  --u-radius-control: 16px;
  --u-radius-small: 14px;
  --u-shadow-card: 0 18px 46px rgba(16, 17, 20, 0.10);
  --u-shadow-soft: 0 4px 16px rgba(16, 17, 20, 0.05);
  --u-shadow-panel: 0 28px 70px rgba(16, 17, 20, 0.26), 0 4px 16px rgba(16, 17, 20, 0.08);
  --u-accent-shadow: 0 8px 22px rgba(37, 99, 235, 0.28);
  --u-accent-shadow-lg: 0 10px 26px rgba(37, 99, 235, 0.30);
  --u-accent-shadow-lg-hover: 0 14px 34px rgba(37, 99, 235, 0.38);
  --u-ring: 0 0 0 3px rgba(37, 99, 235, 0.14);
  --u-ring-strong: 0 0 0 4px rgba(37, 99, 235, 0.14);
  --u-switch-off: #d0d5dd;
  --u-drop-border: #cbd5e1;
  --u-glow-opacity: 0.13;
  --u-backdrop: none;
  --u-px: 18px;
  --u-py: 16px;
  --u-py-bottom: 22px;
  --u-section-gap: 20px;
  --u-head-y: 15px;
  --u-tabs-top: 14px;
  --u-foot-y: 12px;
  --u-foot-bottom: 14px;
  font-family: "Onest", ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--u-ink);
  color-scheme: light;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
  text-rendering: optimizeLegibility;
}
*, *::before, *::after { box-sizing: border-box; }
button, input { font-family: inherit; }
button { -webkit-tap-highlight-color: transparent; }
button:focus-visible, input:focus-visible, [tabindex]:focus-visible {
  outline: 3px solid var(--u-accent);
  outline-offset: 2px;
}
svg { display: block; flex: none; }
::selection { background: var(--u-accent); color: var(--u-accent-ink); }

/* ---------- Dissonance trigger mark ---------- */

.trigger {
  position: fixed;
  left: 0;
  top: var(--u-trigger-top, 50%);
  transform: translateY(-50%);
  width: 44px;
  height: 54px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 1px;
  padding: 0 0 1px 0;
  border: 1px solid var(--u-border);
  border-left: 0;
  border-radius: 0 var(--u-radius-control) var(--u-radius-control) 0;
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: "Onest", ui-sans-serif, system-ui, sans-serif;
  box-shadow: 0 10px 26px rgba(16, 17, 20, 0.18);
  backdrop-filter: var(--u-backdrop);
  -webkit-backdrop-filter: var(--u-backdrop);
  cursor: pointer;
  pointer-events: auto;
  transition: transform 0.18s ease, color 0.18s ease, box-shadow 0.18s ease, width 0.18s ease;
}
.trigger-letter {
  font-size: 23px;
  font-weight: 800;
  letter-spacing: -0.05em;
  line-height: 1;
  display: inline-block;
  transform: translateX(-1px);
}
.trigger-dot {
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--u-accent);
  align-self: flex-end;
  margin-bottom: 16px;
  margin-left: 1px;
  flex: none;
}
.trigger:hover {
  transform: translate(3px, -50%);
  width: 48px;
  color: var(--u-accent-soft-ink);
  box-shadow: var(--u-shadow-card);
}
.trigger:active { transform: translate(1px, -50%) scale(0.97); }

/* ---------- Panel card ---------- */

.drawer {
  position: fixed;
  top: 10px;
  right: 10px;
  bottom: 10px;
  width: 408px;
  max-width: calc(100vw - 20px);
  display: flex;
  flex-direction: column;
  background-color: var(--u-bg);
  background-image: var(--u-bg-image);
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-panel);
  box-shadow: var(--u-shadow-panel);
  color: var(--u-ink);
  pointer-events: none;
  visibility: hidden;
  overflow: hidden;
  backdrop-filter: var(--u-backdrop);
  -webkit-backdrop-filter: var(--u-backdrop);
  transform: translateX(calc(100% + 28px));
  transition: transform 0.3s cubic-bezier(0.2, 0.8, 0.2, 1), visibility 0.3s;
}
.drawer::before {
  content: "";
  position: absolute;
  right: -70px;
  top: -90px;
  width: 240px;
  height: 240px;
  border-radius: 999px;
  background: var(--u-accent-gradient);
  opacity: var(--u-glow-opacity);
  filter: blur(46px);
  pointer-events: none;
}
.drawer.is-open {
  transform: translateX(0);
  visibility: visible;
  pointer-events: auto;
}

.head {
  position: relative;
  z-index: 2;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: var(--u-head-y) var(--u-px);
  background: color-mix(in srgb, var(--u-bg) 88%, transparent);
  border-bottom: 1px solid color-mix(in srgb, var(--u-border) 80%, transparent);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.brand { display: flex; align-items: center; gap: 10px; min-width: 0; }
.brand-mark {
  width: 38px;
  height: 38px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: var(--u-ink);
  color: var(--u-brand-inverse, #ffffff);
  font-family: "Onest", ui-sans-serif, system-ui, sans-serif;
  font-size: 21px;
  font-weight: 800;
  letter-spacing: -0.05em;
  line-height: 1;
  box-shadow: 0 6px 14px rgba(16, 17, 20, 0.18);
}
.brand-text { min-width: 0; }
.brand-title {
  display: flex;
  align-items: baseline;
  font-family: "Onest", ui-sans-serif, system-ui, sans-serif;
  font-size: 19px;
  font-weight: 800;
  letter-spacing: -0.04em;
  line-height: 1.05;
  color: var(--u-ink);
  white-space: nowrap;
}
.brand-dot { color: var(--u-accent); }
.brand-sub {
  margin-top: 3px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--u-muted);
  letter-spacing: 0.005em;
  white-space: nowrap;
}
.icon-btn {
  width: 40px;
  height: 40px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: var(--u-surface);
  color: var(--u-ink);
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
}
.icon-btn:hover { background: var(--u-surface-2); border-color: var(--u-ink); }
.icon-btn:active { transform: scale(0.96); }

/* ---------- Tabs (segmented pill) ---------- */

.tabs {
  position: relative;
  z-index: 1;
  flex: none;
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 3px;
  margin: var(--u-tabs-top) var(--u-px) 0;
  padding: 4px;
  border-radius: 999px;
  background: var(--u-surface-2);
  border: 1px solid var(--u-border);
}
.tab {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 38px;
  padding: 6px 2px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--u-muted);
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
  white-space: nowrap;
}
.tab:hover { color: var(--u-ink); }
.tab.is-active {
  background: var(--u-surface);
  color: var(--u-ink);
  box-shadow: var(--u-shadow-soft);
}
.tab.is-active svg { color: var(--u-accent-soft-ink); }

/* ---------- Content and sections ---------- */

.content {
  position: relative;
  z-index: 1;
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  padding: var(--u-py) var(--u-px) var(--u-py-bottom);
  scrollbar-width: thin;
  scrollbar-color: var(--u-switch-off) transparent;
}
.content::-webkit-scrollbar { width: 8px; }
.content::-webkit-scrollbar-thumb {
  background: var(--u-switch-off);
  border-radius: 999px;
  border: 2px solid transparent;
  background-clip: padding-box;
}

.section { margin-bottom: var(--u-section-gap); }
.section:last-child { margin-bottom: 4px; }
.section-title {
  margin: 0 0 10px 2px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--u-muted);
}
.section-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin: 0 2px 10px;
}
.section-head .section-title { margin: 0; }
.hint { margin: 0 2px; font-size: 12.5px; line-height: 1.5; color: var(--u-muted); }
.hint + .hint { margin-top: 6px; }
.kbd {
  display: inline-block;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--u-border);
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: "Onest", ui-sans-serif, system-ui, sans-serif;
  font-size: 11px;
  font-weight: 700;
  line-height: 1.25;
  box-shadow: var(--u-shadow-soft);
}

/* ---------- Notices (Соберёмся banners) ---------- */

.notice {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  margin-bottom: 14px;
  padding: 11px 13px;
  border-radius: 14px;
  background: var(--u-accent-soft);
  color: var(--u-accent-soft-ink);
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  overflow-wrap: anywhere;
}
.notice svg { margin-top: 1px; }
.notice.error { background: var(--u-danger-bg); color: var(--u-danger); }
.notice.success { background: var(--u-success-bg); color: var(--u-success-ink); }

/* ---------- Theme presets ---------- */

.presets { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; }
.preset {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-width: 0;
  padding: 9px 9px 8px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-tile);
  background: var(--u-surface);
  color: var(--u-ink);
  text-align: left;
  cursor: pointer;
  box-shadow: var(--u-shadow-soft);
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}
.preset:hover {
  transform: translateY(-2px);
  box-shadow: var(--u-shadow-card);
  border-color: color-mix(in srgb, var(--u-accent) 35%, var(--u-border));
}
.preset.is-active {
  border-color: var(--u-accent);
  box-shadow: var(--u-ring), var(--u-shadow-soft);
}
.preset-preview {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 72px;
  border-radius: var(--u-radius-small);
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--u-border) 70%, transparent);
}
.preset-mini {
  width: 76%;
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 7px 8px 8px;
  border-radius: 10px;
  border: 1px solid rgba(255, 255, 255, 0.09);
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.16);
}
.preset-mini-head { display: flex; align-items: center; justify-content: space-between; gap: 4px; }
.preset-mini-title {
  font-family: "Onest", ui-sans-serif, system-ui, sans-serif;
  font-size: 7px;
  font-weight: 800;
  letter-spacing: -0.03em;
  line-height: 1;
}
.preset-mini-dot { width: 5px; height: 5px; border-radius: 999px; flex: none; }
.preset-mini-bar { display: block; height: 4px; width: 82%; border-radius: 999px; }
.preset-mini-bar.short { width: 54%; opacity: 0.55; }
.preset-mini-pill { display: block; width: 36%; height: 8px; margin-top: 2px; border-radius: 999px; }
.preset-name {
  padding: 0 3px 2px;
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: -0.015em;
  color: var(--u-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.preset-check {
  position: absolute;
  top: 15px;
  right: 15px;
  width: 20px;
  height: 20px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  border: 2px solid var(--u-surface);
  background: var(--u-accent);
  color: var(--u-accent-ink);
  box-shadow: 0 2px 6px rgba(16, 17, 20, 0.2);
}
.preset-check[hidden] { display: none; }

/* ---------- Custom theme controls ---------- */

.panel-card {
  padding: 12px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-card);
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
}
.color-row {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 8px 8px 8px 12px;
  margin-bottom: 8px;
  border: 1px solid color-mix(in srgb, var(--u-border) 55%, transparent);
  border-radius: var(--u-radius-control);
  background: var(--u-bg);
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}
.color-row:last-child { margin-bottom: 0; }
.color-row:focus-within {
  border-color: var(--u-accent);
  background: var(--u-surface);
  box-shadow: var(--u-ring-strong);
}
.color-name { flex: 1 1 auto; min-width: 0; font-size: 13.5px; font-weight: 600; color: var(--u-ink); }
.color-picker {
  position: relative;
  width: 34px;
  height: 34px;
  flex: none;
  border-radius: 10px;
  overflow: hidden;
  border: 1px solid color-mix(in srgb, var(--u-border) 80%, var(--u-ink));
  box-shadow: inset 0 0 0 2px var(--u-surface);
  background: transparent;
}
.color-picker input[type="color"] {
  position: absolute;
  inset: -6px;
  width: 46px;
  height: 46px;
  padding: 0;
  border: 0;
  background: none;
  cursor: pointer;
}
.color-picker input[type="color"]::-webkit-color-swatch-wrapper { padding: 0; }
.color-picker input[type="color"]::-webkit-color-swatch { border: 0; border-radius: 0; }
.hex-input {
  width: 88px;
  min-height: 36px;
  flex: none;
  padding: 7px 9px;
  border: 1px solid var(--u-border);
  border-radius: 10px;
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  text-transform: lowercase;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.hex-input:focus {
  outline: none;
  border-color: var(--u-accent);
  box-shadow: var(--u-ring);
}

/* ---------- Buttons ---------- */

.btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 42px;
  padding: 0.65rem 1.15rem;
  border: 1px solid transparent;
  border-radius: 999px;
  background: var(--u-surface);
  color: var(--u-ink);
  font-size: 0.92rem;
  font-weight: 650;
  line-height: 1.1;
  white-space: nowrap;
  cursor: pointer;
  transition: transform 0.16s ease, background-color 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease, color 0.16s ease;
}
.btn:hover { transform: translateY(-1px); }
.btn:active { transform: translateY(0) scale(0.98); }
.btn-primary {
  background: var(--u-accent);
  color: var(--u-accent-ink);
  box-shadow: var(--u-accent-shadow);
}
.btn-primary:hover { background: var(--u-accent-hover); }
.btn-outline { background: var(--u-surface); color: var(--u-ink); border-color: var(--u-border); }
.btn-outline:hover { border-color: var(--u-ink); }
.btn-ghost { background: transparent; color: var(--u-ink); }
.btn-ghost:hover { background: var(--u-surface-2); }
.btn-danger {
  background: var(--u-danger-bg);
  color: var(--u-danger);
  border-color: color-mix(in srgb, var(--u-danger) 22%, transparent);
}
.btn-danger:hover { background: var(--u-danger); color: #ffffff; border-color: transparent; }
.btn-sm { min-height: 38px; padding: 0.45rem 0.9rem; font-size: 0.85rem; }
.btn-block { width: 100%; }
.btn-row { display: flex; gap: 8px; margin-top: 10px; }
.btn-row .btn { flex: 1 1 0; }
.link-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--u-accent-soft-ink);
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
}
.link-btn:hover { text-decoration: underline; text-underline-offset: 3px; }
.link-btn.danger { color: var(--u-danger); }

/* ---------- Toggle rows ---------- */

.toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 11px 13px;
  margin-bottom: 8px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-tile);
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.toggle-row:last-child { margin-bottom: 0; }
.toggle-row:hover {
  border-color: color-mix(in srgb, var(--u-accent) 28%, var(--u-border));
  box-shadow: var(--u-shadow-card);
}
.toggle-text { min-width: 0; }
.toggle-label { display: block; font-size: 13.5px; font-weight: 700; letter-spacing: -0.01em; color: var(--u-ink); }
.toggle-sub { display: block; margin-top: 2px; font-size: 11.5px; line-height: 1.35; color: var(--u-muted); }
.switch { position: relative; width: 42px; height: 26px; flex: none; display: inline-block; }
.switch input { position: absolute; inset: 0; z-index: 1; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
.switch span {
  position: absolute;
  inset: 0;
  border-radius: 999px;
  background: var(--u-switch-off);
  transition: background-color 0.16s ease;
}
.switch span::after {
  content: "";
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 999px;
  background: #ffffff;
  box-shadow: 0 2px 5px rgba(16, 17, 20, 0.22);
  transition: transform 0.16s ease;
}
.switch input:checked + span { background: var(--u-accent); }
.switch input:checked + span::after { transform: translateX(16px); background: var(--u-accent-ink); }
.switch input:focus-visible + span { outline: 3px solid var(--u-accent); outline-offset: 2px; }

/* ---------- Segmented + sliders ---------- */

.segmented {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 4px;
  padding: 4px;
  border-radius: 999px;
  background: var(--u-surface-2);
  border: 1px solid var(--u-border);
}
.segmented.two { grid-template-columns: repeat(2, minmax(0, 1fr)); }
.seg {
  min-height: 38px;
  padding: 8px 4px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--u-muted);
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}
.seg:hover { color: var(--u-ink); }
.seg.is-active { background: var(--u-surface); color: var(--u-ink); box-shadow: var(--u-shadow-soft); }

.range-row {
  padding: 12px 14px 11px;
  margin-bottom: 8px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-tile);
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
}
.range-row:last-child { margin-bottom: 0; }
.range-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.range-label { font-size: 13.5px; font-weight: 650; color: var(--u-ink); }
.range-value {
  min-width: 52px;
  padding: 3px 8px;
  border-radius: 999px;
  background: var(--u-accent-soft);
  color: var(--u-accent-soft-ink);
  font-size: 12px;
  font-weight: 700;
  text-align: center;
  font-variant-numeric: tabular-nums;
}
.range-row input[type="range"] {
  width: 100%;
  height: 20px;
  margin: 10px 0 0;
  accent-color: var(--u-accent);
  cursor: pointer;
}
.range-row input[type="range"]:focus-visible { outline-offset: 4px; }

/* ---------- Background dropzone ---------- */

.dropzone {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  width: 100%;
  min-height: 164px;
  padding: 20px;
  border: 1.5px dashed var(--u-drop-border);
  border-radius: var(--u-radius-card);
  background: var(--u-surface);
  color: var(--u-muted);
  text-align: center;
  cursor: pointer;
  overflow: hidden;
  box-shadow: var(--u-shadow-soft);
  transition: border-color 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}
.dropzone:hover, .dropzone.is-dragover {
  border-color: var(--u-accent);
  background: var(--u-hero-bg);
  box-shadow: var(--u-shadow-card);
}
.dropzone.has-image {
  padding: 0;
  min-height: 0;
  aspect-ratio: 16 / 10;
  border-style: solid;
  border-color: var(--u-border);
  background: var(--u-surface-2);
}
.dropzone.has-image:hover {
  border-color: color-mix(in srgb, var(--u-accent) 50%, var(--u-border));
  background: var(--u-surface-2);
}
.dropzone-icon {
  width: 46px;
  height: 46px;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--u-accent-soft);
  color: var(--u-accent-soft-ink);
}
.dropzone-title { font-size: 14px; font-weight: 750; letter-spacing: -0.01em; color: var(--u-ink); }
.dropzone-sub { font-size: 12px; line-height: 1.45; color: var(--u-muted); }
.bg-preview {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 8px;
  object-fit: contain;
  background: var(--u-surface-2);
  pointer-events: none;
}
.dropzone-badge {
  position: absolute;
  left: 12px;
  bottom: 12px;
  max-width: calc(100% - 24px);
  padding: 5px 11px;
  border-radius: 999px;
  border: 1px solid color-mix(in srgb, var(--u-border) 90%, transparent);
  background: color-mix(in srgb, var(--u-surface) 92%, transparent);
  color: var(--u-ink);
  font-size: 11px;
  font-weight: 650;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-shadow: var(--u-shadow-soft);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  pointer-events: none;
}
.file-input { display: none !important; }

.now-playing {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 12px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-tile);
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
}
.np-cover {
  width: 48px;
  height: 48px;
  flex: none;
  border-radius: var(--u-radius-small);
  object-fit: cover;
  background: var(--u-surface-2);
  border: 1px solid color-mix(in srgb, var(--u-border) 70%, transparent);
}
.np-cover-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--u-muted);
}
.np-info { min-width: 0; flex: 1 1 auto; }
.np-label {
  display: block;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--u-accent-soft-ink);
}
.np-title {
  margin-top: 2px;
  font-size: 14px;
  font-weight: 750;
  letter-spacing: -0.015em;
  color: var(--u-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.np-artist {
  margin-top: 1px;
  font-size: 11.5px;
  color: var(--u-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.now-playing.is-empty .np-label { color: var(--u-muted); }

.track-thumb {
  width: 38px;
  height: 38px;
  flex: none;
  border-radius: calc(var(--u-radius-small) - 2px);
  object-fit: cover;
  background: var(--u-surface-2);
  border: 1px solid color-mix(in srgb, var(--u-border) 70%, transparent);
}
.track-thumb-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--u-muted);
}
.count-chip {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 22px;
  height: 22px;
  padding: 0 7px;
  border-radius: 999px;
  background: var(--u-accent-soft);
  color: var(--u-accent-soft-ink);
  font-size: 11px;
  font-weight: 700;
}

/* ---------- Buttons (hide) tab ---------- */

.pick-cta {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  min-height: 64px;
  padding: 11px 16px 11px 12px;
  margin-bottom: 12px;
  border: 0;
  border-radius: 999px;
  background: var(--u-accent);
  color: var(--u-accent-ink);
  text-align: left;
  cursor: pointer;
  box-shadow: var(--u-accent-shadow-lg);
  transition: transform 0.16s ease, background-color 0.16s ease, box-shadow 0.16s ease;
}
.pick-cta:hover {
  background: var(--u-accent-hover);
  transform: translateY(-1px);
  box-shadow: var(--u-accent-shadow-lg-hover);
}
.pick-cta:active { transform: translateY(0) scale(0.985); }
.pick-cta-icon {
  width: 40px;
  height: 40px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: color-mix(in srgb, var(--u-accent-ink) 16%, transparent);
  color: var(--u-accent-ink);
}
.pick-cta-text { display: flex; flex-direction: column; gap: 1px; min-width: 0; }
.pick-cta-title { font-size: 14.5px; font-weight: 750; letter-spacing: -0.015em; line-height: 1.25; }
.pick-cta-sub { font-size: 11.5px; font-weight: 500; line-height: 1.3; opacity: 0.82; }

.empty {
  padding: 22px 16px;
  border: 1.5px dashed var(--u-drop-border);
  border-radius: var(--u-radius-tile);
  background: color-mix(in srgb, var(--u-surface) 55%, transparent);
  text-align: center;
  color: var(--u-muted);
  font-size: 12.5px;
  font-weight: 500;
  line-height: 1.55;
}
.entries { margin-top: 2px; }
.entry {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 10px 10px 10px 13px;
  margin-bottom: 8px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-tile);
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
  transition: border-color 0.16s ease, box-shadow 0.16s ease;
}
.entry:hover {
  border-color: color-mix(in srgb, var(--u-accent) 28%, var(--u-border));
  box-shadow: var(--u-shadow-card);
}
.entry-info { flex: 1 1 auto; min-width: 0; }
.entry-label {
  font-size: 13px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--u-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.entry-selector {
  margin-top: 2px;
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 10.5px;
  color: var(--u-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.entry.is-disabled .entry-info { opacity: 0.45; }
.entry-btn {
  width: 34px;
  height: 34px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: var(--u-surface);
  color: var(--u-ink);
  cursor: pointer;
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
}
.entry-btn:hover { background: var(--u-surface-2); border-color: var(--u-ink); }
.entry-btn:active { transform: scale(0.95); }
.entry-btn.danger:hover { background: var(--u-danger-bg); border-color: transparent; color: var(--u-danger); }

/* ---------- Picker overlays ---------- */

.pick-hint {
  position: fixed;
  top: 18px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 9px;
  max-width: calc(100vw - 32px);
  padding: 10px 12px 10px 14px;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: color-mix(in srgb, var(--u-surface) 95%, transparent);
  color: var(--u-ink);
  font-size: 13px;
  font-weight: 650;
  box-shadow: var(--u-shadow-card);
  pointer-events: none;
  z-index: 2147483002;
  white-space: nowrap;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
}
.pick-hint svg { color: var(--u-accent-soft-ink); }
.pick-hint .kbd { flex: none; background: var(--u-surface-2); box-shadow: none; }
.pick-box {
  position: fixed;
  display: none;
  left: 0;
  top: 0;
  width: 0;
  height: 0;
  border: 2px solid var(--u-accent);
  border-radius: 12px;
  background: color-mix(in srgb, var(--u-accent) 12%, transparent);
  box-shadow: var(--u-ring-strong), var(--u-shadow-card);
  pointer-events: none;
  z-index: 2147483001;
}

/* ---------- Surface backgrounds editor ---------- */

.chips { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 10px; }
.chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-height: 30px;
  padding: 0 11px;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: inherit;
  font-size: 12px;
  font-weight: 650;
  letter-spacing: -0.01em;
  cursor: pointer;
  box-shadow: var(--u-shadow-soft);
  transition: background-color 0.16s ease, border-color 0.16s ease, color 0.16s ease, transform 0.16s ease;
}
.chip:hover { border-color: var(--u-ink); transform: translateY(-1px); }
.chip:active { transform: scale(0.97); }
.chip svg { color: var(--u-accent-soft-ink); flex: none; }
.chip.is-added { background: var(--u-accent-soft); border-color: transparent; color: var(--u-accent-soft-ink); }

.pick-cta-compact { min-height: 52px; padding: 8px 14px 8px 10px; margin-bottom: 10px; }
.pick-cta-compact .pick-cta-icon { width: 34px; height: 34px; }
.pick-cta-compact .pick-cta-title { font-size: 13.5px; }
.pick-cta-alt { background: var(--u-surface); color: var(--u-ink); border: 1px solid var(--u-border); box-shadow: var(--u-shadow-soft); }
.pick-cta-alt:hover { background: var(--u-surface-2); box-shadow: var(--u-shadow-card); }
.pick-cta-alt .pick-cta-icon { background: var(--u-accent-soft); color: var(--u-accent-soft-ink); }
.pick-cta-alt .pick-cta-sub { color: var(--u-muted); opacity: 1; }

.surface-entry { padding: 8px 8px 8px 10px; }
.surface-entry.is-active { border-color: var(--u-accent); box-shadow: 0 0 0 3px var(--u-accent-soft); }
.surface-thumb {
  width: 40px;
  height: 40px;
  flex: none;
  border-radius: calc(var(--u-radius-small) - 2px);
  object-fit: cover;
  background-size: cover;
  background-position: center;
  border: 1px solid color-mix(in srgb, var(--u-border) 70%, transparent);
}
.surface-swatch { display: block; }
.surface-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 0;
  padding: 4px 6px;
  border: 0;
  border-radius: 10px;
  background: transparent;
  font-family: inherit;
  text-align: left;
  cursor: pointer;
}
.surface-main:hover .entry-label { color: var(--u-accent-soft-ink); }
.surface-main .entry-selector { max-width: 100%; }

.surface-editor {
  margin-top: 10px;
  padding: 12px;
  border: 1px solid color-mix(in srgb, var(--u-accent) 32%, var(--u-border));
  border-radius: var(--u-radius-tile);
  background: var(--u-surface);
  box-shadow: var(--u-shadow-card);
}
.surface-editor-head { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
.surface-name-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 36px;
  padding: 0 11px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-input, 12px);
  background: var(--u-surface-2);
  color: var(--u-ink);
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 700;
  outline: none;
}
.surface-name-input:focus { border-color: var(--u-accent); box-shadow: 0 0 0 3px var(--u-accent-soft); }
.surface-editor-selector { margin: 2px 2px 10px; }
.surface-dropzone { min-height: 104px; padding: 14px 12px; }
.surface-editor .color-row { margin-top: 10px; }
.surface-editor .range-row { margin-top: 10px; }
.surface-editor .segmented { margin-bottom: 2px; }
.surface-editor-label { margin: 12px 2px 6px; font-size: 12px; font-weight: 700; color: var(--u-muted); }

/* ---------- Surface backgrounds overview & editor screen ---------- */

.my-surfaces { display: flex; flex-direction: column; gap: 8px; margin-bottom: 12px; }
.my-surface {
  display: flex;
  align-items: center;
  gap: 10px;
  width: 100%;
  padding: 8px 10px 8px 10px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-tile);
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.16s ease, box-shadow 0.16s ease, transform 0.16s ease;
}
.my-surface:hover { border-color: color-mix(in srgb, var(--u-accent) 40%, var(--u-border)); box-shadow: var(--u-shadow-card); }
.my-surface:active { transform: scale(0.99); }
.my-surface-info { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.my-surface-name { font-size: 13.5px; font-weight: 700; letter-spacing: -0.01em; color: var(--u-ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.my-surface-sub { font-size: 11.5px; color: var(--u-muted); }
.my-surface-arrow { flex: none; display: inline-flex; color: var(--u-muted); }

.surface-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-bottom: 10px; }
.surface-card {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 8px 10px;
  border: 1px solid var(--u-border);
  border-radius: 16px;
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 650;
  letter-spacing: -0.01em;
  line-height: 1.25;
  text-align: left;
  cursor: pointer;
  box-shadow: var(--u-shadow-soft);
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
}
.surface-card:hover { border-color: var(--u-ink); transform: translateY(-1px); }
.surface-card:active { transform: scale(0.98); }
.surface-card-plus {
  width: 24px;
  height: 24px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--u-accent-soft);
  color: var(--u-accent-soft-ink);
}
.surface-card.is-added { background: var(--u-accent-soft); border-color: transparent; color: var(--u-accent-soft-ink); }
.surface-card.is-added .surface-card-plus { background: color-mix(in srgb, var(--u-accent-soft-ink) 14%, transparent); color: var(--u-accent-soft-ink); }

.back-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  margin-bottom: 12px;
  min-height: 34px;
  padding: 0 13px 0 9px;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  box-shadow: var(--u-shadow-soft);
  transition: background-color 0.16s ease, border-color 0.16s ease;
}
.back-btn:hover { background: var(--u-surface-2); border-color: var(--u-ink); }
.surface-editor-screen > .surface-name-input { width: 100%; height: 42px; font-size: 15px; }
.editor-block {
  margin-top: 12px;
  padding: 12px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-tile);
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
}
.editor-step { display: flex; align-items: center; gap: 8px; margin-bottom: 9px; }
.step-num {
  width: 22px;
  height: 22px;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: var(--u-accent-soft);
  color: var(--u-accent-soft-ink);
  font-size: 11px;
  font-weight: 750;
}
.step-title { font-size: 13.5px; font-weight: 750; letter-spacing: -0.01em; color: var(--u-ink); }
.editor-block .color-row { margin-top: 2px; }
.editor-block .range-row { margin-top: 10px; }
.swatches { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 10px; }
.swatch {
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 999px;
  cursor: pointer;
  box-shadow: inset 0 0 0 1px rgba(0, 0, 0, 0.14), 0 2px 6px rgba(0, 0, 0, 0.12);
  transition: transform 0.16s ease, outline-color 0.16s ease;
  outline: 2px solid transparent;
  outline-offset: 2px;
}
.swatch:hover { transform: translateY(-1px) scale(1.06); }
.swatch.is-active { outline-color: var(--u-accent); }
.editor-foot { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 12px; }

.section-subhead { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin: 18px 0 8px; }
.section-subhead .section-title { margin: 0; }

.mode-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 4px;
  padding: 4px;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: var(--u-surface-2);
}
.mode-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 7px;
  height: 40px;
  border: 0;
  border-radius: 999px;
  background: transparent;
  color: var(--u-muted);
  font-family: inherit;
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: -0.01em;
  cursor: pointer;
  transition: background-color 0.16s ease, color 0.16s ease, box-shadow 0.16s ease;
}
.mode-btn:hover { color: var(--u-ink); }
.mode-btn.is-active { background: var(--u-surface); color: var(--u-ink); box-shadow: var(--u-shadow-soft); }
.steps { margin: 10px 2px 0; padding-left: 18px; font-size: 12.5px; line-height: 1.55; color: var(--u-muted); }
.steps li { margin-bottom: 3px; }
.steps li::marker { color: var(--u-accent-soft-ink); font-weight: 700; }

/* ---------- Gradients, patterns and grain pickers ---------- */

.editor-top { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-bottom: 10px; }
.editor-top .back-btn { margin-bottom: 0; }
.decor-block { margin-top: 14px; padding-top: 12px; border-top: 1px dashed var(--u-border); }
.decor-sub { margin-top: 10px; }
.decor-sub .range-row, .decor-block .range-row { margin-top: 10px; }

.grad-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.grad-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 4px 4px 6px;
  border: 1px solid var(--u-border);
  border-radius: 14px;
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: inherit;
  font-size: 11px;
  font-weight: 650;
  line-height: 1.2;
  text-align: center;
  cursor: pointer;
  box-shadow: var(--u-shadow-soft);
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}
.grad-card:hover { border-color: var(--u-ink); transform: translateY(-1px); }
.grad-card:active { transform: scale(0.98); }
.grad-card.is-active { border-color: var(--u-accent); box-shadow: 0 0 0 3px var(--u-accent-soft); }
.grad-swatch {
  display: block;
  width: 100%;
  height: 46px;
  border-radius: 10px;
  background-size: cover;
  background-position: center;
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.07);
}
.grad-swatch-none {
  display: flex;
  align-items: center;
  justify-content: center;
  background: repeating-linear-gradient(135deg, var(--u-surface-2) 0 6px, transparent 6px 12px);
  color: var(--u-muted);
}
.grad-name { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; padding: 0 2px; }

.pattern-grid { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; }
.pattern-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 4px 2px 5px;
  border: 1px solid var(--u-border);
  border-radius: 12px;
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: inherit;
  font-size: 10px;
  font-weight: 650;
  line-height: 1.15;
  text-align: center;
  cursor: pointer;
  box-shadow: var(--u-shadow-soft);
  transition: transform 0.16s ease, border-color 0.16s ease, box-shadow 0.16s ease;
}
.pattern-card:hover { border-color: var(--u-ink); transform: translateY(-1px); }
.pattern-card:active { transform: scale(0.97); }
.pattern-card.is-active { border-color: var(--u-accent); box-shadow: 0 0 0 3px var(--u-accent-soft); }
.pattern-swatch {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 34px;
  border-radius: 8px;
  background-color: #0f172a;
  background-size: auto;
  color: var(--u-muted);
  box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.08);
}
.pattern-name { display: block; }

.decor-color-row { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; margin: 10px 0 2px; }
.decor-color-label { font-size: 11.5px; font-weight: 650; color: var(--u-muted); margin-right: 1px; }
.swatches-inline { display: inline-flex; flex-wrap: wrap; gap: 6px; margin: 0; }
.swatch-sm { width: 22px; height: 22px; }
.danger-zone { margin-top: 13px; padding-top: 12px; border-top: 1px dashed var(--u-border); }

/* ---------- Move elements ---------- */

.move-coords {
  flex: none;
  padding: 3px 7px;
  border-radius: 999px;
  background: var(--u-surface-2);
  color: var(--u-muted);
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 10.5px;
  font-weight: 650;
  white-space: nowrap;
}
.move-bar {
  position: fixed;
  left: 50%;
  bottom: 22px;
  transform: translateX(-50%);
  display: flex;
  align-items: center;
  gap: 8px;
  max-width: calc(100vw - 32px);
  padding: 8px 10px 8px 13px;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: color-mix(in srgb, var(--u-surface) 96%, transparent);
  color: var(--u-ink);
  box-shadow: var(--u-shadow-card);
  z-index: 2147483003;
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  pointer-events: auto;
}
.move-bar-icon { display: inline-flex; color: var(--u-accent-soft-ink); flex: none; }
.move-bar-text { display: flex; align-items: baseline; gap: 8px; min-width: 0; }
.move-bar-label {
  max-width: 220px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  font-weight: 700;
}
.move-bar-readout {
  flex: none;
  padding: 3px 7px;
  border-radius: 999px;
  background: var(--u-surface-2);
  color: var(--u-muted);
  font-family: ui-monospace, "Cascadia Mono", Consolas, monospace;
  font-size: 11px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
.move-bar-btn {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 34px;
  padding: 0 12px;
  border: 1px solid var(--u-border);
  border-radius: 999px;
  background: var(--u-surface);
  color: var(--u-ink);
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 650;
  cursor: pointer;
  white-space: nowrap;
  transition: background-color 0.16s ease, border-color 0.16s ease, transform 0.16s ease;
}
.move-bar-btn:hover { background: var(--u-surface-2); border-color: var(--u-ink); }
.move-bar-btn:active { transform: scale(0.96); }
.move-bar-btn.primary { background: var(--u-accent); border-color: transparent; color: var(--u-accent-ink); }
.move-bar-btn.primary:hover { background: var(--u-accent-hover); }

/* ---------- Footer ---------- */

.foot {
  position: relative;
  z-index: 2;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: var(--u-foot-y) var(--u-px) var(--u-foot-bottom);
  border-top: 1px solid color-mix(in srgb, var(--u-border) 80%, transparent);
  background: color-mix(in srgb, var(--u-surface) 90%, transparent);
  backdrop-filter: blur(16px);
  -webkit-backdrop-filter: blur(16px);
}
.foot-version {
  display: inline-flex;
  align-items: center;
  padding: 5px 10px;
  border-radius: 999px;
  background: var(--u-surface-2);
  color: var(--u-muted);
  font-size: 11px;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}

/* ---------- Video studio ---------- */

.video-studio-screen .editor-top { margin-bottom: 14px; }
.video-dropzone { min-height: 132px; }
.video-dropzone.is-disabled { opacity: 0.5; pointer-events: none; }
.video-url-row { display: flex; gap: 8px; align-items: stretch; }
.video-url-input {
  flex: 1;
  min-width: 0;
  padding: 9px 11px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-small);
  background: var(--u-surface-2);
  color: var(--u-ink);
  font-size: 12px;
  outline: none;
}
.video-url-input:focus { border-color: var(--u-accent); box-shadow: var(--u-ring); }
.video-url-input:disabled { opacity: 0.55; }
.video-status-card {
  padding: 12px;
  border: 1px solid var(--u-border);
  border-radius: var(--u-radius-tile);
  background: var(--u-surface);
  box-shadow: var(--u-shadow-soft);
}
.video-status-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
.video-status-title { font-size: 13px; font-weight: 750; color: var(--u-ink); }
.video-status-pct { font-size: 12px; font-weight: 700; color: var(--u-muted); font-variant-numeric: tabular-nums; }
.video-progress { position: relative; height: 6px; margin-top: 9px; border-radius: 999px; background: var(--u-surface-2); overflow: hidden; }
.video-progress[hidden] { display: none; }
.video-progress-bar { height: 100%; width: 0; border-radius: 999px; background: var(--u-accent); transition: width 0.25s ease; }
.video-progress.is-indeterminate .video-progress-bar {
  width: 35% !important;
  animation: ymc-video-indeterminate 1.15s ease-in-out infinite;
}
@keyframes ymc-video-indeterminate {
  0% { transform: translateX(-110%); }
  100% { transform: translateX(320%); }
}
.video-status-message { margin: 9px 0 0; font-size: 12px; line-height: 1.45; color: var(--u-muted); word-break: break-word; }
.video-status-message:empty { display: none; }
.video-status-message.is-error { color: var(--u-danger); }
.video-result { margin-top: 10px; padding-top: 10px; border-top: 1px solid var(--u-border); }
.video-result-folder { font-size: 11px; color: var(--u-muted); }
.video-result-name { margin-top: 3px; font-size: 13px; font-weight: 750; color: var(--u-ink); word-break: break-word; }
.video-result-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.video-result-actions .btn { flex: 1 1 150px; justify-content: center; }

@media (max-width: 460px) {
  .drawer {
    top: 6px;
    right: 6px;
    bottom: 6px;
    width: calc(100vw - 12px);
    max-width: none;
    border-radius: var(--u-radius-panel);
  }
}
@media (prefers-reduced-motion: reduce) {
  .drawer, .trigger, .preset, .btn, .seg, .tab, .toggle-row, .entry, .pick-cta { transition: none !important; }
}
`;
