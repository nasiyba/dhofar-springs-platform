export type Condition = "" | "Good" | "Fair" | "Poor" | "Damaged";
export type Level = "" | "Low" | "Medium" | "High";
export type WorkStatus = "Planned" | "In progress" | "Completed";
export const CONDITIONS: Condition[] = ["Good", "Fair", "Poor", "Damaged"];
export const LEVELS: Level[] = ["Low", "Medium", "High"];
export const STATUSES: WorkStatus[] = ["Planned", "In progress", "Completed"];
export const USES = ["drinking", "irrigation", "livestock", "wildlife", "tourism"];
export const WILAYATS = ["Salalah", "Taqah", "Mirbat", "Sadah", "Rakhyut", "Dhalkut", "Thumrait", "Shalim and Hallaniyat Islands", "Muqshin", "Al Mazyunah"];

export interface Spring {
  id: string; ref: string; nameEn: string; nameAr: string; wilayat: string;
  lat: number; lon: number; elev: number | null; locSource: string;
  uses: string[]; flood: Level; condition: Condition; note: string;
}
export interface Visit {
  id: string; springId: string; date: string; flow: number | null; temp: number | null;
  ec: number | null; ph: number | null; condition: Condition; observer: string; note: string; demo?: boolean;
}
export interface Work {
  id: string; springId: string; status: WorkStatus; date: string; title: string;
  contractor: string; cost: number | null; url?: string;
}
export interface Data { springs: Spring[]; visits: Visit[]; works: Work[] }
