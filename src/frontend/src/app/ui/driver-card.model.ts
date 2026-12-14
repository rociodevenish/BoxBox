/** Presentation data only. Ratings are not conversions of simulation inputs. */
export type DriverAttributeGroup =
  | "Pace"
  | "Racecraft"
  | "Tyres"
  | "Consistency"
  | "Technical";
export type DisplayRating = 1 | 2 | 3 | 4 | 5 | null;
export interface CardAttribute {
  readonly label: string;
  readonly rating: DisplayRating;
  readonly displayValue?: number;
  readonly scale?: number;
  readonly state?: string;
}
export interface DriverCardViewModel {
  readonly id: string;
  readonly firstName: string;
  readonly surname: string;
  readonly portrait: {
    readonly url: string;
    readonly position?: string;
  } | null;
  readonly ownership: { readonly name: string; readonly accent: string } | null;
  readonly attributes: Readonly<Record<DriverAttributeGroup, DisplayRating>>;
  readonly details: readonly CardAttribute[];
  readonly preferences: readonly string[];
  readonly priceLabel?: string;
  readonly referenceRole?: string;
  readonly effectScope?: string;
  readonly number?: number;
}
export const driverAttributeGroups: readonly DriverAttributeGroup[] = [
  "Pace",
  "Racecraft",
  "Tyres",
  "Consistency",
  "Technical",
];
/** A card that shows who the driver is and nothing private. */
export function identityCard(id: string, name: string, portraitUrl: string | null, position?: string, number?: number): DriverCardViewModel {
  const names = name.trim().split(/\s+/);
  return {
    id, firstName: names.slice(0, -1).join(" "), surname: names.at(-1) ?? name,
    portrait: portraitUrl ? { url: portraitUrl, position } : null, ownership: null,
    attributes: { Pace: null, Racecraft: null, Tyres: null, Consistency: null, Technical: null },
    details: [], preferences: [], number,
  };
}
/** A driver's name led by the race number, when the driver has one. */
export function numberedName(name: string, number?: number): string {
  return number === undefined ? name : "#" + number + " " + name;
}
export function driverName(driver: DriverCardViewModel): string {
  return `${driver.firstName} ${driver.surname}`;
}
