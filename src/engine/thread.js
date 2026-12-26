// CINZA engine — which picture of the set is being drawn. Whatever is thinner than a pixel is
// there in some of them and not in others, and the smoothing puts them back together.
import { uniform, renderGroup } from 'three/tsl';
export const thread = uniform(0).setGroup(renderGroup);
// How far a frayed edge is scattered: only the smoothing over many frames turns the scatter into
// softness, so without it (low quality) an edge is cut clean instead of being left in dots.
export const fray = uniform(0).setGroup(renderGroup);
// 1 while the view rests, 0 while it moves: things thinner than a point of the picture are only drawn at rest
export const calm = uniform(1).setGroup(renderGroup);
