import {design} from "../../halo-app";
import {target} from "./target";
const palette=design[target.role];
export type ThemeConfig = {
  brandName: string;
  logoMark: string;
  logoUrl: string;
  primary: string;
  sidebar: string;
  surface: string;
  ink: string;
};
export const defaultTheme: ThemeConfig = {
  brandName: "Halo",
  logoMark: "H",
  logoUrl: "",
  primary: palette.accentDark,
  sidebar: palette.primary,
  surface: palette.background,
  ink: palette.text,
};
