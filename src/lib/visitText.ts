import { fmt, isNum } from "./logic";
import type { Visit } from "./types";

export const visitValues = (v: Visit) =>
  [isNum(v.flow) && `${fmt(v.flow, 1)} L/s`, isNum(v.temp) && `${fmt(v.temp, 1)} °C`, isNum(v.ec) && `${fmt(v.ec)} µS/cm`, isNum(v.ph) && `pH ${fmt(v.ph, 1)}`, v.condition].filter(Boolean).join(", ");
