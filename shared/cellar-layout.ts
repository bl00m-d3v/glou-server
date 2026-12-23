// #1008: the shape of a rack. Import only from shared/.

export const LABEL_MAX_LENGTH = 12;
export const MAX_DEPTH = 2;

/** A cell as `disabledSlots` names it. */
export const cellName = (column: number, row: number) => `${column}:${row}`;

export interface RackLayout {
  columns?: number | null;
  rows?: number | null;
  depth?: number | null;
  disabledSlots?: readonly string[] | null;
}

/** Whether the rack has this place: inside the grid and its depth, on a cell that exists. */
export function hasPlace(rack: RackLayout | null | undefined, at: { column: number; row: number; depth?: number | null }): boolean {
  return rack != null && rack.columns != null && rack.rows != null
    && at.column <= rack.columns && at.row <= rack.rows
    && (at.depth ?? 1) <= (rack.depth ?? 1)
    && !(rack.disabledSlots ?? []).includes(cellName(at.column, at.row));
}

/** Places a bottle can take. */
export function placeCount(rack: RackLayout): number {
  if (rack.columns == null || rack.rows == null) return 0;
  const off = (rack.disabledSlots ?? []).filter((name) => {
    const [column, row] = name.split(':').map(Number);
    return column <= rack.columns! && row <= rack.rows!;
  }).length;
  return (rack.columns * rack.rows - off) * (rack.depth ?? 1);
}
