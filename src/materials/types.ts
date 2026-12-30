/** Shader expressions are built at run time, so their exact types add noise without catching mistakes. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Node = any;

/** What every material knows about the pixel it is colouring. */
export interface Surface {
  /** Direction the rounded surface faces. z points at the viewer. */
  normal: Node;
  /** 0 in the middle of the blob, 1 at its edge. */
  edge: Node;
  /** Place on the blob: (0, 0) is the middle, length 1 is the edge of a round blob. */
  local: Node;
  /** 1 in the middle, 0 at the edge. */
  thickness: Node;
  /** Position in the world. */
  at: Node;
  radius: Node;
  /** 1 right after a hard hit, fading to 0. */
  impact: Node;
  /** Random number per blob, 0 to 1. */
  seed: Node;
}

/** Returns the light leaving the surface. Values above 1 are allowed for bright highlights. */
export type Material = (s: Surface) => Node;
