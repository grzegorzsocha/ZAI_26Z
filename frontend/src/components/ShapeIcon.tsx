import type { ReactNode } from "react";
import { pointStyleOf, type PointStyleName } from "../shapes";

interface ShapeIconProps {
  icon?: string | null;
  color: string;
  size?: number;
}

const SHAPES: Record<PointStyleName, ReactNode> = {
  circle: <circle cx="8" cy="8" r="5.2" />,
  triangle: <polygon points="8,1.8 14.4,14.2 1.6,14.2" />,
  rect: <rect x="2.6" y="2.6" width="10.8" height="10.8" rx="1.2" />,
  star: <polygon points="8,1.2 10.1,5.8 15,6.2 11.3,9.5 12.4,14.4 8,11.8 3.6,14.4 4.7,9.5 1,6.2 5.9,5.8" />,
  rectRot: <polygon points="8,1.4 14.6,8 8,14.6 1.4,8" />,
};

export function ShapeIcon({ icon, color, size = 16 }: ShapeIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 16 16"
      aria-hidden="true"
      focusable="false"
      style={{ display: "block", flex: "0 0 auto" }}
    >
      <g fill={color} stroke="#0f172a" strokeWidth="1.15" strokeLinejoin="round">
        {SHAPES[pointStyleOf(icon)]}
      </g>
    </svg>
  );
}
