/**
 * lib/mock-data.ts
 *
 * Static fallback data used when the AI service is unavailable.
 * Import from here instead of hard-coding in route files.
 */

// ─── Wellness goals ───────────────────────────────────────────────────────────

export const MOCK_GOALS = [
  {
    metric: "sleep_hours",
    target: 8,
    reasoning: "Consistently getting 7–9 hours of sleep improves memory, mood, and immune function.",
  },
  {
    metric: "exercise_minutes",
    target: 30,
    reasoning: "30 minutes of moderate exercise daily reduces cardiovascular risk and boosts energy levels.",
  },
  {
    metric: "water_intake_cups",
    target: 8,
    reasoning: "8 glasses of water daily supports metabolism, kidney function, and concentration.",
  },
  {
    metric: "stress_level",
    target: 4,
    reasoning: "Keeping stress below 4/10 through mindfulness or short breaks reduces burnout and improves sleep quality.",
  },
]

// ─── Daily health tips ────────────────────────────────────────────────────────

export const MOCK_MORNING_TIP =
  "Start your morning with a full glass of water before anything else. After hours of sleep your body is dehydrated — rehydrating first thing boosts alertness, kick-starts metabolism, and sets a healthy tone for the rest of the day."

export const MOCK_EVENING_TIP =
  "Begin winding down by dimming lights and avoiding screens for the last 30 minutes before bed. Your brain interprets blue light as daylight, delaying melatonin release. A calm, screen-free wind-down improves both the speed and quality of your sleep."
