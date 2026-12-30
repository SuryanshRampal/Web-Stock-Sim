// The steps of the guide on a company's page, in order. Each has the same name as the part
// of the page it points at.
export const readingSteps = ['risk', 'pay', 'get', 'results', 'reports', 'events', 'decide'] as const
export type ReadingStep = (typeof readingSteps)[number]

// The same, for the page that compares two companies.
export const compareSteps = ['pair', 'growth', 'worth', 'both'] as const
export type CompareStep = (typeof compareSteps)[number]

// And for the reasons why shares moved, at the end of a round.
export const whySteps = ['shares', 'parts', 'mood'] as const
export type WhyStep = (typeof whySteps)[number]
