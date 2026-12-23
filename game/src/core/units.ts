/** Models are drawn in small units: a person is about 64 units tall. */
export const UNITS_PER_METRE = 36.2;

/** The side of one ground square, in metres. */
export const CELL = 1.25;

/** The width of one bay of a building, in model units. It covers exactly one ground square. */
export const BAY = CELL * UNITS_PER_METRE;
