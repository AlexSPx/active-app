const React = require('react')
const { act, create } = require('react-test-renderer')
const { WorkoutBannerArt } = require('../../features/workouts/components/WorkoutBannerArt')
const { Svg, LinearGradient, RadialGradient } = require('react-native-svg')

// Use the real native JS extractor, not the web SVG adapter. Leading-dot
// strings such as ".42" are valid on web but collapse to 0 in native stops.
test.each(['plates', 'kettlebell'])(
  '%s artwork has distinct gradients and finite native transforms',
  (banner) => {
    let tree
    act(() => {
      tree = create(
        <>
          <WorkoutBannerArt banner={banner} />
          <WorkoutBannerArt banner={banner} thumbnail />
        </>
      )
    })
    expect(tree.root.findAllByType(Svg)).toHaveLength(2)
    const ids = tree.root
      .findAll((n) => n.type === LinearGradient || n.type === RadialGradient)
      .map((n) => n.props.id)
    expect(ids.length).toBeGreaterThan(2)
    expect(new Set(ids).size).toBe(ids.length)
    const gradients = tree.root
      .findAll((n) => Array.isArray(n.props?.gradient))
      .map((n) => n.props.gradient)
    expect(gradients.length).toBeGreaterThan(0)
    for (const gradient of gradients) {
      const offsets = gradient.filter((_, index) => index % 2 === 0)
      expect(offsets[0]).toBe(0)
      expect(offsets.at(-1)).toBe(1)
      expect(new Set(offsets).size).toBe(offsets.length)
    }
    const matrices = tree.root
      .findAll((n) => Array.isArray(n.props?.matrix))
      .map((n) => n.props.matrix)
    expect(matrices.length).toBeGreaterThan(0)
    for (const m of matrices) expect(m.every(Number.isFinite)).toBe(true)
    act(() => tree.unmount())
  }
)
