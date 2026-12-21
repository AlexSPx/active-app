const React = require('react')
const { View } = require('react-native')

const createGesture = () => {
  const gesture = {
    enabled: () => gesture,
    activeOffsetX: () => gesture,
    activeOffsetY: () => gesture,
    failOffsetX: () => gesture,
    failOffsetY: () => gesture,
    minDistance: () => gesture,
    onBegin: () => gesture,
    onStart: () => gesture,
    onUpdate: () => gesture,
    onEnd: () => gesture,
    onFinalize: () => gesture,
    runOnJS: () => gesture,
  }
  return gesture
}

module.exports = {
  __esModule: true,
  GestureHandlerRootView: ({ children, ...props }) => React.createElement(View, props, children),
  GestureDetector: ({ children }) => children,
  Gesture: {
    Pan: createGesture,
    Tap: createGesture,
    LongPress: createGesture,
    Simultaneous: (...gestures) => gestures[0] || createGesture(),
    Race: (...gestures) => gestures[0] || createGesture(),
  },
}
