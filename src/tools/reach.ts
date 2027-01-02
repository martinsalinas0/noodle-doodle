// All in screen pixels, so they feel the same at any zoom.

/** How close the end of an arrow has to be to an outline to attach to it. */
export const ATTACH_REACH = 12;
/** How close things have to be to snap into line. */
export const SNAP_REACH = 6;
/** How far off a click may be and still count. */
export const HIT_TOLERANCE = { fine: 6, coarse: 12 };
/** How much the chosen size of the eraser grows. Fingers hide what is under them. */
export const ERASER_SCALE = { fine: 1, coarse: 1.5 };
