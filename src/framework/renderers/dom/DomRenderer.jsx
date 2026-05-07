import React from 'react';
import { DoomCanvasSlot } from '../../../runtime/DoomCanvasSlot.jsx';
import { useDomPrimitiveInteraction } from '../../interaction/domPrimitiveGestures.js';

export const DOM_RENDERED_NODE_TYPES = Object.freeze([
  'CrtDesktop',
  'CrtWallpaper',
  'CrtWindow',
  'CrtTitlebar',
  'CrtPanel',
  'CrtFrame',
  'CrtButton',
  'CrtText',
  'CrtTextInput',
  'CrtIcon',
  'CrtMenu',
  'CrtMenuItem',
  'CrtTaskbar',
  'CrtTaskButton',
  'CrtList',
  'CrtListItem',
  'CrtImage',
  'CrtCanvasSlot',
  'CrtRect',
  'CrtDivider',
  'CrtDialog',
]);

const BUTTON_TYPES = new Set(['CrtButton', 'CrtMenuItem', 'CrtTaskButton', 'CrtListItem']);

function shouldFocusWindowOnPointerDown(node) {
  if (BUTTON_TYPES.has(node.type) || node.type === 'CrtTextInput') return false;
  return !!(node.windowId || node.action?.payload?.windowId);
}

function px(value) {
  return typeof value === 'number' ? `${value}px` : value;
}

const TONE_COLOR = {
  amber: 'var(--color-amber)',
  cyan: 'var(--color-cyan)',
  green: 'var(--color-green)',
  dim: 'var(--color-phosphor-dim)',
  text: 'var(--color-phosphor)',
  black: '#07100d',
  meter: '#bde7cb',
  panel: '#09120f',
  panel2: '#111a16',
  border: '#c3cbbf',
  borderDim: '#7f8b82',
  task: '#aeb8ae',
};

function resolveTone(value, field, nodeId) {
  if (value == null || value === '') return undefined;
  if (TONE_COLOR[value]) return TONE_COLOR[value];
  if (/^(#|rgb\(|rgba\(|hsl\(|hsla\(|var\()/.test(String(value))) return value;
  throw new Error(`Unknown DOM renderer ${field} token "${value}" on ${nodeId}`);
}

function styleFor(node, parentBounds = null) {
  if (!node.bounds) throw new Error(`DOM renderer requires bounds for ${node.id || node.type}`);
  const b = node.bounds;
  const parentX = parentBounds ? parentBounds.x : 0;
  const parentY = parentBounds ? parentBounds.y : 0;
  const style = {
    position: 'absolute',
    left: px(b.x - parentX),
    top: px(b.y - parentY),
    width: px(b.w),
    height: px(b.h),
    zIndex: node.zIndex,
    '--node-font-size': node.size ? `${node.size}px` : undefined,
    '--node-font-weight': node.weight || undefined,
    fontFamily: node.family || undefined,
    textAlign: node.align || undefined,
    fontWeight: node.weight || undefined,
    color: resolveTone(node.color, 'color', node.id),
  };
  if (node.type === 'CrtRect') {
    style.background = resolveTone(node.fill, 'fill', node.id);
    style.borderColor = resolveTone(node.stroke, 'stroke', node.id);
    style.borderWidth = node.strokeWidth != null ? px(node.strokeWidth) : undefined;
  }
  if (node.type === 'CrtTextInput') {
    style.background = resolveTone(node.fill, 'fill', node.id);
    style.borderColor = resolveTone(node.stroke, 'stroke', node.id);
    style.color = resolveTone(node.color, 'color', node.id) || style.color;
  }
  return style;
}

function classFor(node, extra = '') {
  return `crt-node crt-node-${node.type} ${node.active ? 'is-active' : ''} ${node.hovered ? 'is-hovered' : ''} ${node.selected ? 'is-selected' : ''} ${node.color ? `tone-${node.color}` : ''} ${extra}`.trim();
}

export function DomRenderer({ scene, dispatchAction, geometry, className = 'crt-dom-renderer' }) {
  const interaction = useDomPrimitiveInteraction(geometry);

  const dispatch = (node, event, override = node.action) => {
    if (!override) throw new Error(`Scene action missing for interactive node ${node.id}`);
    dispatchAction?.(override, event, node);
  };

  const renderChildren = (node) => (node.children || []).map((child) => render(child, node.bounds));

  function commonProps(node, parentBounds = null) {
    return {
      'data-crt-node': node.type,
      'data-testid': node.id,
      'data-source-control': node.action ? true : undefined,
      'data-source-kind': node.kind || (node.type === 'CrtTitlebar' ? 'titlebar' : BUTTON_TYPES.has(node.type) ? 'button' : undefined),
      'data-window-id': node.windowId || node.action?.payload?.windowId,
      'data-app-id': node.appId || node.action?.payload?.appId,
      'data-file-id': node.fileId || node.action?.payload?.fileId,
      'data-folder-id': node.folderId || node.action?.payload?.folderId,
      style: styleFor(node, parentBounds),
      className: classFor(node),
      onPointerDown: (event) => {
        if (BUTTON_TYPES.has(node.type) || node.type === 'CrtTextInput') {
          event.stopPropagation();
          return;
        }
        if (interaction.beginDrag(event, node)) {
          event.preventDefault();
          event.stopPropagation();
          return;
        }
        if (shouldFocusWindowOnPointerDown(node)) interaction.focusWindow(node);
      },
      onPointerEnter: () => dispatch(node, null, { actionId: 'hover.set', payload: { targetId: node.id } }),
      onPointerLeave: () => dispatch(node, null, { actionId: 'hover.clear', payload: { targetId: node.id } }),
      onPointerMove: (event) => interaction.moveDrag(event),
      onPointerUp: (event) => {
        const result = interaction.endDrag(event);
        if (result.moved) {
          event.preventDefault();
          event.stopPropagation();
        }
      },
      onContextMenu: (event) => {
        if (node.type !== 'CrtIcon' && node.kind !== 'folder-drop') return;
        interaction.showContextMenu(event, node);
      },
    };
  }

  function render(node, parentBounds = null) {
    if (!node || node.hidden) return null;
    const props = commonProps(node, parentBounds);
    const keyed = (element) => React.cloneElement(element, { key: node.id });

    if (node.type === 'CrtDesktop') {
      return keyed(<div {...props} className={classFor(node, 'crt-dom-desktop')}>{renderChildren(node)}</div>);
    }
    if (node.type === 'CrtWallpaper') {
      return keyed(<div {...props} className={classFor(node, 'crt-dom-wallpaper')} style={{ ...props.style, backgroundImage: `linear-gradient(rgba(5,12,10,.34), rgba(5,12,10,.48)), url(${node.src})` }} />);
    }
    if (node.type === 'CrtIcon') {
      return keyed(
        <button
          {...props}
          type="button"
          className={classFor(node, 'crt-dom-icon')}
          onClick={(event) => {
            event.stopPropagation();
            if (node.kind === 'folder-item') dispatch(node, event);
            else dispatch(node, event, node.selectAction);
          }}
          onDoubleClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            dispatch(node, event);
          }}
        >
          <span className="crt-dom-icon__glyph">{node.iconSrc ? <img src={node.iconSrc} alt="" draggable="false" /> : node.icon}</span>
          <span className="crt-dom-icon__label">{node.label}</span>
        </button>
      );
    }
    if (node.type === 'CrtWindow') {
      return keyed(<section {...props} className={classFor(node, 'crt-dom-window')}>{renderChildren(node)}</section>);
    }
    if (node.type === 'CrtTitlebar') {
      return keyed(<div {...props} className={classFor(node, 'crt-dom-titlebar')}><span>[]</span><b>{node.title}</b>{renderChildren(node)}</div>);
    }
    if (node.type === 'CrtFrame') {
      return keyed(<section {...props} className={classFor(node, 'crt-dom-frame')}><div className="crt-dom-frame__head"><span>{node.title}</span><span>{node.right}</span></div>{renderChildren(node)}</section>);
    }
    if (node.type === 'CrtText') {
      return keyed(<span {...props} className={classFor(node, 'crt-dom-text')}>{node.text}</span>);
    }
    if (node.type === 'CrtTextInput') {
      const Input = node.multiline ? 'textarea' : 'input';
      return keyed(
        <Input
          {...props}
          className={classFor(node, node.multiline ? 'crt-dom-textarea' : 'crt-dom-input')}
          value={node.value}
          placeholder={node.placeholder}
          spellCheck={false}
          onFocus={(event) => dispatch(node, event)}
          onChange={(event) => dispatch(node, event, { ...node.changeAction, payload: { ...(node.changeAction?.payload || {}), value: event.target.value } })}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.shiftKey || !node.submitAction) return;
            event.preventDefault();
            dispatch(node, event, node.submitAction);
          }}
        />
      );
    }
    if (node.type === 'CrtImage') {
      return keyed(<img {...props} className={classFor(node, 'crt-dom-image')} src={node.src} alt={node.label} draggable={false} />);
    }
    if (node.type === 'CrtCanvasSlot') {
      if (node.slot === 'doom-frame') {
        return keyed(
          <div {...props} className={classFor(node, 'crt-dom-canvas-slot crt-dom-doom-slot')}>
            <DoomCanvasSlot className="crt-dom-doom-runtime" canvasClassName="crt-dom-doom-canvas" statusClassName="crt-dom-doom-status" />
          </div>
        );
      }
      return keyed(<div {...props} className={classFor(node, `crt-dom-canvas-slot slot-${node.slot}`)} />);
    }
    if (BUTTON_TYPES.has(node.type)) {
      return keyed(
        <button {...props} type="button" className={classFor(node, 'crt-dom-button')} onClick={(event) => { event.stopPropagation(); dispatch(node, event); }}>
          {node.label}
        </button>
      );
    }
    if (node.type === 'CrtMenu' || node.type === 'CrtTaskbar' || node.type === 'CrtPanel' || node.type === 'CrtDialog') {
      return keyed(<div {...props}>{renderChildren(node)}</div>);
    }
    if (node.type === 'CrtRect' || node.type === 'CrtDivider') {
      return keyed(<div {...props} />);
    }
    throw new Error(`DOM renderer has no renderer for ${node.type}`);
  }

  return (
    <div
      className={className}
      data-testid="crt-dom-renderer"
      onContextMenu={(event) => {
        interaction.showDesktopContextMenu(event);
      }}
    >
      {render(scene)}
    </div>
  );
}
