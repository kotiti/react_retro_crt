export const FRAMEWORK_DEBT = Object.freeze([
  {
    file: 'src/framework/interaction/domPrimitiveGestures.js',
    branch: 'temporary DOM gesture bridge',
    owner: 'crt-framework-primitive-architecture',
    reason: 'DOM renderer delegates drag/drop/context-menu gestures to this controller until gesture descriptors are fully represented as declarative SceneNode actions.',
    removalAcceptance: 'DOM and CRT input both route all gesture semantics through descriptor-driven scene actions with no store-specific gesture branches.',
  },
  {
    file: 'src/input/SourceInputLayer.jsx',
    branch: 'temporary drag/input imperative bridge',
    owner: 'crt-framework-primitive-architecture',
    reason: 'Pointer coordinate mapping still performs move/resize/icon-drag gesture state; click activation and app behavior are routed through scene actions in this pass.',
    removalAcceptance: 'Promote gesture descriptors to scene action controller with no id-specific drag/drop branches.',
  },
]);