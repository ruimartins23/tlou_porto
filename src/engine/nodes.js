export * from 'three/tsl';
import { vec3 } from 'three/tsl';
import { skySeen } from './materials.js';
export const skySeenAt = (p) => skySeen(p, vec3(0, 1, 0));
