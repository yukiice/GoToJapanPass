export interface Travelers {
  adults: number;
  children: number;
}

export const SOLO: Travelers = { adults: 1, children: 0 };

export function readTravelers(value?: Partial<Travelers> | null): Travelers {
  const adults = value?.adults ?? 1;
  const children = value?.children ?? 0;
  return {
    adults: Number.isInteger(adults) && adults >= 1 && adults <= 8 ? adults : 1,
    children: Number.isInteger(children) && children >= 0 && children <= 6 ? children : 0,
  };
}

export function travelersLabel({ adults, children }: Travelers) {
  return children ? `${adults} 成人 + ${children} 儿童` : `${adults} 位成人`;
}

// Round a missing child price once per ticket, before multiplying by headcount.
export function partyFare(group: Travelers, adult: number, child = Math.round(adult / 2)) {
  return group.adults * adult + group.children * child;
}
