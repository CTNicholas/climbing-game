type Point = [x: number, y: number]
type Stance = { x: number; y: number; holds: [Point, Point, Point, Point] }

const upperLeft: Stance = {
  x: -0.938,
  y: 3.172,
  holds: [
    [-1.09, 3.755],
    [-0.63, 4.031],
    [-1.18, 2.542],
    [-0.58, 2.827],
  ],
}
const upperRight: Stance = {
  x: 0.244,
  y: 3.064,
  holds: [
    [0.12, 3.83],
    [0.396, 3.767],
    [0.002, 2.555],
    [0.596, 2.641],
  ],
}
const middleLeft: Stance = {
  x: -1.051,
  y: 2.406,
  holds: [
    [-1.268, 3.332],
    [-0.85, 3.37],
    [-1.398, 1.778],
    [-0.74, 1.87],
  ],
}
const middleRight: Stance = {
  x: 0.129,
  y: 1.95,
  holds: [
    [-0.048, 2.67],
    [0.59, 2.66],
    [-0.306, 1.4],
    [0.498, 1.578],
  ],
}
const lowerLeft: Stance = {
  x: -1.08,
  y: 0.91,
  holds: [
    [-1.138, 1.784],
    [-0.901, 1.746],
    [-1.406, 0.266],
    [-0.72, 0.404],
  ],
}
const lowerRight: Stance = {
  x: -0.065,
  y: 0.715,
  holds: [
    [0.225, 1.594],
    [0.56, 1.461],
    [-0.556, -0.105],
    [0.286, 0.274],
  ],
}

const pairs = {
  'upper-left': [upperLeft, upperRight],
  'upper-right': [upperRight, upperLeft],
  'middle-left': [middleLeft, middleRight],
  'middle-right': [middleRight, middleLeft],
  'lower-left': [lowerLeft, lowerRight],
  'lower-right': [lowerRight, lowerLeft],
}

export type Start = keyof typeof pairs
export const starts = Object.keys(pairs) as Start[]

export function startingStance(start: Start, guest: boolean) {
  return pairs[start][guest ? 1 : 0]
}
