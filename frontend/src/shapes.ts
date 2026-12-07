export const POINT_STYLES = ["circle", "triangle", "rect", "star", "rectRot"] as const;
export type PointStyleName = (typeof POINT_STYLES)[number];

const SYMBOLS: Record<PointStyleName, string> = {
  circle: "●",
  triangle: "▲",
  rect: "■",
  star: "★",
  rectRot: "◆",
};

export const BORDER_DASH: number[][] = [[], [6, 3], [2, 2], [8, 4, 2, 4], [12, 4]];

export function pointStyleOf(icon?: string | null): PointStyleName {
  if (icon && (POINT_STYLES as readonly string[]).includes(icon)) {
    return icon as PointStyleName;
  }
  return "circle";
}

export function shapeSymbol(icon?: string | null): string {
  return SYMBOLS[pointStyleOf(icon)];
}

export function shapeLabel(icon?: string | null): string {
  const style = pointStyleOf(icon);
  const labels: Record<PointStyleName, string> = {
    circle: "koło",
    triangle: "trójkąt",
    rect: "kwadrat",
    star: "gwiazda",
    rectRot: "romb",
  };
  return labels[style];
}
