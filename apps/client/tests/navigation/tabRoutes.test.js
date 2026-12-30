const fs = require('fs')
const { getRoutes } = require('expo-router/build/getRoutes')
const { getReactNavigationConfig } = require('expo-router/build/getReactNavigationConfig')
const { getStateFromPath } = require('expo-router/build/fork/getStateFromPath')

const context = () => ({ default: () => null })
context.keys = () =>
  fs
    .readdirSync(require('path').join(__dirname, '../../app'), { recursive: true })
    .filter((key) => key.endsWith('.tsx'))
    .map((key) => './' + key)
const config = getReactNavigationConfig(getRoutes(context, { platform: 'ios' }), true)

test.each([
  ['/', 'index'],
  ['/(tabs)', 'index'],
  ['/exercises', 'exercises'],
  ['/(tabs)/(history)', '(history)'],
  ['/(tabs)/(workouts)', '(workouts)'],
  ['/routines', '(workouts)'],
  ['/record/123', '(history)'],
])('%s opens the %s tab', (path, tab) => {
  expect(getStateFromPath(path, config).routes[0].state.routes[0].name).toBe(tab)
})
