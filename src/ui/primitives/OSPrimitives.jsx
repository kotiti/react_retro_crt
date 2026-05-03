import * as Dialog from '@radix-ui/react-dialog';
import { Children } from 'react';
import { Rnd } from 'react-rnd';
import { Panel, Group as PanelGroup, Separator as PanelResizeHandle } from 'react-resizable-panels';
import { Maximize, Monitor, Music, X } from 'lucide-react';
import { useOsStore, appCatalog } from '../../state/osStore.js';

export function AsciiFrame({ title, right, children, className = '' }) {
  return (
    <section className={`ascii-frame ${className}`}>
      {(title || right) && <div className="ascii-frame__head"><span>{title}</span><span>{right}</span></div>}
      <div className="ascii-frame__body">{children}</div>
    </section>
  );
}

export function AsciiDivider() { return <div className="ascii-divider">{'-'.repeat(42)}</div>; }

export function SplitPane({ children, direction = 'horizontal' }) {
  const panes = Children.toArray(children);
  return (
    <PanelGroup direction={direction} className="split-pane">
      {panes.map((child, index) => (
        <Panel key={index} minSize={18} defaultSize={100 / panes.length}>
          {child}
          {index < panes.length - 1 && <PanelResizeHandle className="split-handle" data-testid="split-resize-handle" />}
        </Panel>
      ))}
    </PanelGroup>
  );
}

function WindowChrome({ id, title, win, children }) {
  const { closeWindow, maximizeWindow, minimizeWindow } = useOsStore();
  return (
    <div className="os-window__inner">
      <div
        className="os-window__titlebar"
        data-testid={`titlebar-${id}`}
        data-source-control
        data-source-kind="titlebar"
        data-window-id={id}
        data-source-label={`${title} titlebar`}
      >
        <span className="os-window__icon">[]</span>
        <span className="os-window__title">{title}</span>
        <div className="os-window__controls">
          <button data-source-control data-source-kind="button" data-testid={`minimize-${id}`} onClick={(e) => { e.stopPropagation(); minimizeWindow(id); }} title="minimize">_</button>
          <button data-source-control data-source-kind="button" data-testid={`maximize-${id}`} onClick={(e) => { e.stopPropagation(); maximizeWindow(id); }} title={win.maximized ? 'restore' : 'maximize'}>{win.maximized ? '❐' : '□'}</button>
          <button data-source-control data-source-kind="button" data-testid={`close-${id}`} onClick={(e) => { e.stopPropagation(); closeWindow(id); }} title="close"><X size={14} /></button>
        </div>
      </div>
      <div className="os-window__content">{children}</div>
      {!win.maximized && (
        <div
          className="os-window__resize-corner"
          data-source-control
          data-source-kind="resize"
          data-testid={`resize-${id}`}
          data-window-id={id}
          data-source-label={`${title} resize handle`}
          aria-hidden="true"
        />
      )}
    </div>
  );
}

export function OSWindow({ id, title, children, modal = false }) {
  const { windows, activeId, focusWindow, updateWindow } = useOsStore();
  const win = windows[id];
  if (!win?.open || win.minimized) return null;
  const active = activeId === id;
  const className = `os-window ${active ? 'is-active' : ''} ${win.maximized ? 'is-maximized' : ''} ${modal ? 'is-modal' : ''}`;

  return (
    <Rnd
      className={className}
      data-testid={`window-${id}`}
      data-source-control
      data-source-kind="window"
      data-window-id={id}
      data-source-label={title}
      size={{ width: win.w, height: win.h }}
      position={{ x: win.x, y: win.y }}
      minWidth={320}
      minHeight={220}
      bounds="parent"
      disableDragging={win.maximized || modal}
      enableResizing={!win.maximized && !modal}
      dragHandleClassName="os-window__titlebar"
      onMouseDown={() => focusWindow(id)}
      onDragStop={(e, d) => updateWindow(id, { x: d.x, y: d.y })}
      onResizeStop={(e, direction, ref, delta, position) => updateWindow(id, {
        w: parseInt(ref.style.width, 10), h: parseInt(ref.style.height, 10), x: position.x, y: position.y,
      })}
    >
      <WindowChrome id={id} title={title} win={win}>{children}</WindowChrome>
    </Rnd>
  );
}

export function Desktop() {
  const { desktopIcons, openWindow, selectDesktopIcon, updateDesktopIcon } = useOsStore();
  return (
    <div className="desktop-layer" data-testid="desktop-layer">
      {Object.values(desktopIcons).map((icon) => (
        <Rnd
          key={icon.id}
          className={`desktop-icon ${icon.selected ? 'is-selected' : ''}`}
          data-testid={`desktop-icon-${icon.id}`}
          data-source-control
          data-source-kind="desktop-icon"
          data-app-id={icon.appId}
          data-source-label={icon.label}
          size={{ width: 96, height: 86 }}
          position={{ x: icon.x, y: icon.y }}
          bounds="parent"
          enableResizing={false}
          onMouseDown={() => selectDesktopIcon(icon.id)}
          onDragStop={(e, d) => updateDesktopIcon(icon.id, { x: d.x, y: d.y })}
          onDoubleClick={(e) => { e.preventDefault(); openWindow(icon.appId); }}
        >
          <button type="button" className="desktop-icon__button" tabIndex={0} aria-label={`Open ${icon.label}`} onClick={() => selectDesktopIcon(icon.id)}>
            <span className="desktop-icon__glyph">{icon.icon}</span>
            <span className="desktop-icon__label">{icon.label}</span>
          </button>
        </Rnd>
      ))}
    </div>
  );
}


export function ModalWindow({ open, onOpenChange, title, children }) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Overlay className="dialog-overlay" />
      <Dialog.Content className="dialog-box" data-testid="dialog-box" aria-modal="true" aria-describedby="system-alert-description">
        <div className="dialog-titlebar"><Dialog.Title>{title}</Dialog.Title><Dialog.Close data-source-control data-source-kind="button" data-testid="dialog-close"><X size={14} /></Dialog.Close></div>
        <div className="dialog-content">{children}</div>
      </Dialog.Content>
    </Dialog.Root>
  );
}

export function AlertBox({ open, onOpenChange }) {
  return (
    <ModalWindow open={open} onOpenChange={onOpenChange} title="SYSTEM ALERT">
      <p id="system-alert-description">Connection to North Gate relay is unstable. Continue current route?</p>
      <div className="dialog-actions"><button data-source-control data-source-kind="button" data-testid="dialog-cancel" onClick={() => onOpenChange(false)}>CANCEL</button><button data-source-control data-source-kind="button" data-testid="dialog-confirm" onClick={() => onOpenChange(false)}>CONFIRM</button></div>
    </ModalWindow>
  );
}

export function StartMenu() {
  const { crtEnabled, toggleCrt, setStartOpen, startOpen, toggleFullscreen } = useOsStore();
  const item = (icon, label, onSelect, testId) => <button type="button" className="start-menu__item" data-source-control data-source-kind="button" data-testid={testId} onClick={() => { onSelect?.(); setStartOpen(false); }}>{icon}<span>{label}</span></button>;
  return (
    <div className="start-root">
      <button className="start-button" data-source-control data-source-kind="button" data-testid="start-button" aria-expanded={startOpen} onClick={() => setStartOpen(!startOpen)}><Monitor size={19} /> START</button>
      {startOpen && <div className="start-menu" data-testid="start-menu">
        <div className="start-menu__brand">RETRO CRT OS</div>
        {item(<Monitor size={16} />, `CRT ${crtEnabled ? 'ON' : 'OFF'}`, () => toggleCrt(), 'menu-crt-toggle')}
        {item(<Maximize size={16} />, 'Full Screen', () => toggleFullscreen(), 'menu-fullscreen')}
      </div>}
    </div>
  );
}

export function TaskBar() {
  const { windows, activeId, toggleWindow, gameTime } = useOsStore();
  const runningApps = appCatalog.filter((app) => windows[app.id]?.open);
  return (
    <footer className="taskbar" data-testid="taskbar">
      <StartMenu />
      <div className="taskbar__apps">
        {runningApps.map((app) => {
          const win = windows[app.id];
          return <button key={app.id} data-source-control data-source-kind="button" data-testid={`task-${app.id}`} className={`task-button ${activeId === app.id ? 'is-active' : ''} ${win?.minimized ? 'is-minimized' : 'is-open'}`} onClick={() => toggleWindow(app.id)}><span>{app.icon}</span>{app.label}</button>;
        })}
      </div>
      <div className="taskbar__tray"><Music size={16} /><span className="tray-clock" data-testid="game-clock">{gameTime}</span></div>
    </footer>
  );
}


