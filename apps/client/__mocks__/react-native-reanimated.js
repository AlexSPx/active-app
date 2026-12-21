const React = require('react')
const { View, Text, Pressable, ScrollView } = require('react-native')

const createLayoutAnimation = () => {
  const anim = {
    duration: () => anim,
    delay: () => anim,
    springify: () => anim,
    damping: () => anim,
    stiffness: () => anim,
    mass: () => anim,
    easing: () => anim,
    withInitialValues: () => anim,
    withCallback: () => anim,
  }
  return anim
}

const createAnimatedComponent = (Component) => {
  const AnimatedComponent = React.forwardRef((props, ref) =>
    React.createElement(Component, { ...props, ref })
  )
  AnimatedComponent.displayName = `Animated(${Component.displayName || Component.name || 'Component'})`
  return AnimatedComponent
}

const Animated = {
  View,
  Text,
  ScrollView,
  Pressable,
  createAnimatedComponent,
}

module.exports = {
  __esModule: true,
  default: Animated,
  View,
  Text,
  ScrollView,
  createAnimatedComponent,
  useSharedValue: (initial) => ({ value: initial }),
  useAnimatedStyle: (fn) => {
    try {
      return fn()
    } catch {
      return {}
    }
  },
  useDerivedValue: (fn) => ({
    get value() {
      return fn()
    },
  }),
  useReducedMotion: () => false,
  withTiming: (value, _config, cb) => {
    if (typeof cb === 'function') cb(true)
    return value
  },
  withSpring: (value, _config, cb) => {
    if (typeof cb === 'function') cb(true)
    return value
  },
  withDelay: (_delay, value) => value,
  withSequence: (...values) => values[values.length - 1],
  withRepeat: (value) => value,
  cancelAnimation: () => {},
  runOnJS: (fn) => fn,
  runOnUI: (fn) => fn,
  interpolate: (value, input, output) => {
    if (!input?.length || !output?.length) return value
    if (value <= input[0]) return output[0]
    if (value >= input[input.length - 1]) return output[output.length - 1]
    const ratio = (value - input[0]) / (input[input.length - 1] - input[0] || 1)
    return output[0] + ratio * (output[output.length - 1] - output[0])
  },
  Extrapolation: { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' },
  Easing: {
    linear: (x) => x,
    ease: (x) => x,
    cubic: (x) => x,
    quad: (x) => x,
    out: (fn) => fn,
    in: (fn) => fn,
    inOut: (fn) => fn,
    bezier: () => (x) => x,
  },
  FadeIn: createLayoutAnimation(),
  FadeOut: createLayoutAnimation(),
  FadeInDown: createLayoutAnimation(),
  FadeOutDown: createLayoutAnimation(),
  FadeInUp: createLayoutAnimation(),
  FadeOutUp: createLayoutAnimation(),
  LinearTransition: createLayoutAnimation(),
  Layout: createLayoutAnimation(),
}
