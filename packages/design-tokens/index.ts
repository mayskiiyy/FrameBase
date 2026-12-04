export const colorTokens = {
  light: {
    background: "#F8F7F5",
    surface: "#FFFFFF",
    surfaceContainer: "#F0EFEC",
    elevatedSurface: "#E9E7E3",
    primary: "#A94400",
    onPrimary: "#FFFFFF",
    primaryContainer: "#FFDBC2",
    onPrimaryContainer: "#321200",
    textPrimary: "#1B1C1B",
    textSecondary: "#62635F",
    outline: "#797A75",
    error: "#BA1A1A",
    brandAccent: "#FF8A35"
  },
  dark: {
    background: "#101110",
    surface: "#181A18",
    surfaceContainer: "#222422",
    elevatedSurface: "#2B2D2B",
    primary: "#FFB77C",
    onPrimary: "#512500",
    primaryContainer: "#713600",
    onPrimaryContainer: "#FFDBC2",
    textPrimary: "#E5E5E1",
    textSecondary: "#A6A7A2",
    outline: "#8D8E87",
    error: "#FFB4AB",
    brandAccent: "#FF8A35"
  }
} as const;

export const radiusTokens = {
  card: "16px",
  modal: "24px",
  button: "12px",
  pill: "9999px"
} as const;

export const spacingTokens = {
  gridBase: 4,
  galleryGap: 16,
  sidebarExpanded: 240,
  sidebarCollapsed: 72
} as const;
