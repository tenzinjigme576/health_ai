/**
 * lib/prompts.ts
 *
 * Centralised AI prompt builders for all Gemini calls.
 * Each builder takes a typed context object and returns a complete prompt string.
 * Keeping prompts here makes them easy to review, tune, and version-control
 * without touching route logic.
 */

// ─── Shared types ────────────────────────────────────────────────────────────

export interface PatientProfile {
  age?: string          // e.g. "34 years old"
  gender?: string       // e.g. "male", "female", "other"
}

export interface LifestyleContext {
  smoking?: string      // "never" | "former" | "occasional" | "daily"
  alcohol?: string      // "never" | "occasional" | "social" | "regular" | "heavy"
  activities?: string[] // e.g. ["Scuba Diving", "Rock Climbing"]
}

export interface WellnessAverages {
  sleep_hours:       number | null  // hours per night
  exercise_minutes:  number | null  // minutes per day
  water_intake_cups: number | null  // glasses per day
  stress_level:      number | null  // 1–10 scale
}

export interface GoalWithProgress {
  metric:      string        // e.g. "sleep_hours"
  target:      number
  currentAvg:  number | null
  progressPct: number        // 0–100
}

export interface PastAssessment {
  date:       string   // e.g. "Apr 3, 2026"
  severity:   string   // "mild" | "moderate" | "severe"
  symptoms:   string[] // top 3–5 symptoms
  conditions: string   // top 2 AI-identified conditions, comma-separated
}

// ─── Assessment prompt ───────────────────────────────────────────────────────

export interface AssessmentPromptContext {
  symptoms:          string[]
  duration:          string
  severity:          string
  notes:             string | null
  profile?:          PatientProfile
  lifestyle?:        LifestyleContext
  wellnessAverages?: WellnessAverages
  goals?:            GoalWithProgress[]
  recentHistory?:    PastAssessment[]
}

export function buildAssessmentPrompt(ctx: AssessmentPromptContext): string {
  const sections: string[] = []

  // ── Role & instructions ──────────────────────────────────────────────────
  sections.push(`You are a clinical health information assistant with access to the patient's complete wellness profile.
Your task is to analyse the current symptoms in the context of their lifestyle, recent wellness trends, goal progress, and medical history to provide an informed, personalised health assessment.
Always be medically cautious and recommend professional consultation.`)

  // ── Current symptoms ─────────────────────────────────────────────────────
  sections.push(`CURRENT SYMPTOMS
================
Symptoms      : ${ctx.symptoms.join(", ")}
Duration      : ${ctx.duration.replace(/_/g, " ")}
Severity      : ${ctx.severity}
Patient notes : ${ctx.notes || "None"}`)

  // ── Patient profile ──────────────────────────────────────────────────────
  if (ctx.profile && (ctx.profile.age || ctx.profile.gender)) {
    const lines: string[] = []
    if (ctx.profile.age)    lines.push(`Age    : ${ctx.profile.age}`)
    if (ctx.profile.gender) lines.push(`Gender : ${ctx.profile.gender}`)
    sections.push(`PATIENT PROFILE\n===============\n${lines.join("\n")}`)
  }

  // ── Lifestyle ────────────────────────────────────────────────────────────
  if (ctx.lifestyle) {
    const lines: string[] = []
    if (ctx.lifestyle.smoking  && ctx.lifestyle.smoking  !== "never") lines.push(`Smoking              : ${ctx.lifestyle.smoking}`)
    if (ctx.lifestyle.alcohol  && ctx.lifestyle.alcohol  !== "never") lines.push(`Alcohol consumption  : ${ctx.lifestyle.alcohol}`)
    if (ctx.lifestyle.activities?.length)                              lines.push(`Activities / hobbies : ${ctx.lifestyle.activities.join(", ")}`)
    if (lines.length) sections.push(`LIFESTYLE FACTORS\n=================\n${lines.join("\n")}`)
  }

  // ── Wellness averages (30-day) ───────────────────────────────────────────
  if (ctx.wellnessAverages) {
    const w = ctx.wellnessAverages
    const fmt = (v: number | null, unit: string) => v != null ? `${v.toFixed(1)} ${unit}` : "no data"
    sections.push(`WELLNESS AVERAGES (last 30 days)
================================
Sleep         : ${fmt(w.sleep_hours, "hrs/night")}
Exercise      : ${fmt(w.exercise_minutes, "min/day")}
Water intake  : ${fmt(w.water_intake_cups, "glasses/day")}
Stress level  : ${fmt(w.stress_level, "/ 10")}

Note: high stress, poor sleep, and low exercise can amplify symptom severity and increase risk.`)
  }

  // ── Goal progress ────────────────────────────────────────────────────────
  if (ctx.goals?.length) {
    const lines = ctx.goals.map((g) => {
      const cur = g.currentAvg != null ? g.currentAvg.toFixed(1) : "no data"
      const status = g.progressPct >= 100
        ? "✓ goal achieved"
        : `${Math.round(g.progressPct)}% toward target of ${g.target}`
      return `• ${g.metric.replace(/_/g, " ")} — current avg ${cur}, ${status}`
    })
    sections.push(`WELLNESS GOAL PROGRESS\n======================\n${lines.join("\n")}`)
  }

  // ── Recent assessment history ────────────────────────────────────────────
  if (ctx.recentHistory?.length) {
    const lines = ctx.recentHistory.map((h) =>
      `• ${h.date} | ${h.severity} severity | Symptoms: ${h.symptoms.slice(0, 4).join(", ")}${h.symptoms.length > 4 ? "…" : ""} | Identified: ${h.conditions}`
    )
    sections.push(`RECENT ASSESSMENT HISTORY\n=========================\n${lines.join("\n")}\n\nIf the patient has recurring symptoms or unresolved conditions, flag this pattern in your analysis.`)
  }

  // ── Output format ────────────────────────────────────────────────────────
  sections.push(`OUTPUT FORMAT
============
Respond ONLY with valid JSON matching this exact shape — no markdown, no extra keys:
{
  "riskLevel": "low" | "moderate" | "high",
  "potentialConditions": [
    {
      "condition": string,
      "likelihood": "Low" | "Moderate" | "High",
      "description": string
    }
  ],
  "recommendations": [string],
  "whenToSeeDoctor": string,
  "disclaimer": string
}

Guidelines:
- potentialConditions: list 2-4 plausible conditions in descending likelihood order
- recommendations: 3-6 specific, actionable steps tailored to this patient's profile
- whenToSeeDoctor: concrete warning signs specific to the identified conditions
- disclaimer: remind the patient this is informational only and not a medical diagnosis`)

  return sections.join("\n\n")
}

// ─── Wellness goals prompt ───────────────────────────────────────────────────

export interface GoalsPromptContext {
  averages:          WellnessAverages
  profile?:          PatientProfile
  lifestyle?:        LifestyleContext
  currentGoals?:     GoalWithProgress[]
  recentHistory?:    PastAssessment[]
}

export function buildGoalsPrompt(ctx: GoalsPromptContext): string {
  const sections: string[] = []

  // ── Role & instructions ──────────────────────────────────────────────────
  sections.push(`You are an expert personal wellness coach with access to the patient's full health profile.
Your task is to suggest personalised, realistic, and medically-informed wellness goals.
Factor in lifestyle risks, unmet existing goals, recurring health conditions, and the patient's age and gender when recommending targets.
For stress level: lower is better. Only include goals for metrics where data is available.`)

  // ── Patient profile ──────────────────────────────────────────────────────
  if (ctx.profile && (ctx.profile.age || ctx.profile.gender)) {
    const lines: string[] = []
    if (ctx.profile.age)    lines.push(`Age    : ${ctx.profile.age}`)
    if (ctx.profile.gender) lines.push(`Gender : ${ctx.profile.gender}`)
    sections.push(`PATIENT PROFILE\n===============\n${lines.join("\n")}`)
  }

  // ── Current wellness averages ────────────────────────────────────────────
  const w = ctx.averages
  const fmt = (v: number | null, unit: string) => v != null ? `${v.toFixed(1)} ${unit}` : "no data"
  sections.push(`30-DAY WELLNESS AVERAGES
========================
Sleep         : ${fmt(w.sleep_hours, "hrs/night")}
Exercise      : ${fmt(w.exercise_minutes, "min/day")}
Water intake  : ${fmt(w.water_intake_cups, "glasses/day")}
Stress level  : ${fmt(w.stress_level, "/ 10")}`)

  // ── Lifestyle ────────────────────────────────────────────────────────────
  if (ctx.lifestyle) {
    const lines: string[] = []
    if (ctx.lifestyle.smoking  && ctx.lifestyle.smoking  !== "never") lines.push(`Smoking              : ${ctx.lifestyle.smoking}`)
    if (ctx.lifestyle.alcohol  && ctx.lifestyle.alcohol  !== "never") lines.push(`Alcohol consumption  : ${ctx.lifestyle.alcohol}`)
    if (ctx.lifestyle.activities?.length)                              lines.push(`Activities / hobbies : ${ctx.lifestyle.activities.join(", ")}`)
    if (lines.length) sections.push(`LIFESTYLE FACTORS\n=================\n${lines.join("\n")}\n\nNote: smoking, heavy alcohol use, and high-risk activities may require more conservative or targeted wellness targets.`)
  }

  // ── Existing goals & progress ────────────────────────────────────────────
  if (ctx.currentGoals?.length) {
    const lines = ctx.currentGoals.map((g) => {
      const cur = g.currentAvg != null ? g.currentAvg.toFixed(1) : "no data"
      const status = g.progressPct >= 100
        ? "✓ achieved"
        : `${Math.round(g.progressPct)}% — not yet met`
      return `• ${g.metric.replace(/_/g, " ")}: target ${g.target}, avg ${cur} — ${status}`
    })
    sections.push(`EXISTING GOALS & PROGRESS\n=========================\n${lines.join("\n")}\n\nFor goals already achieved, suggest a stretch target. For unmet goals, suggest a more achievable stepping-stone target with clear reasoning.`)
  }

  // ── Recent health assessments ────────────────────────────────────────────
  if (ctx.recentHistory?.length) {
    const lines = ctx.recentHistory.map((h) =>
      `• ${h.date} | ${h.severity} | ${h.conditions}`
    )
    sections.push(`RECENT HEALTH ASSESSMENTS\n=========================\n${lines.join("\n")}\n\nIf recurring health issues are present, tailor goals to support recovery or prevention (e.g. more sleep for fatigue, lower stress for anxiety-related symptoms).`)
  }

  // ── Output format ────────────────────────────────────────────────────────
  sections.push(`OUTPUT FORMAT
============
Respond ONLY with valid JSON — no markdown, no extra keys:
{
  "goals": [
    {
      "metric": "sleep_hours" | "exercise_minutes" | "water_intake_cups" | "stress_level",
      "target": number,
      "reasoning": string
    }
  ],
  "summary": string
}

Guidelines:
- Include 2-4 goals maximum; only for metrics with data
- Targets must be specific numbers (not ranges)
- reasoning: 1-2 sentences explaining why this target is right for THIS patient, not generic advice
- summary: 2-3 sentences covering the overall wellness picture and the primary focus area`)

  return sections.join("\n\n")
}

// ─── Daily health tip prompt ─────────────────────────────────────────────────

export interface TipPromptContext {
  slot:              "morning" | "evening"
  profile?:          PatientProfile
  lifestyle?:        LifestyleContext
  wellnessAverages?: WellnessAverages
  recentSymptoms?:   string[]
}

export function buildTipPrompt(ctx: TipPromptContext): string {
  const sections: string[] = []
  const isMorning = ctx.slot === "morning"

  // ── Role & instructions ──────────────────────────────────────────────────
  sections.push(`You are a personalised health coach delivering a single, highly relevant ${ctx.slot} health tip.
${isMorning
  ? "Morning tips should focus on energising the day: hydration, movement, nutrition, or mental preparation."
  : "Evening tips should focus on recovery and rest: sleep hygiene, stress reduction, reflection, or body repair."}
The tip must be tailored to this specific patient's profile — not generic advice.
Keep it to 2–3 sentences: one observation about their data, one concrete action to take ${isMorning ? "today" : "tonight"}.`)

  // ── Patient profile ──────────────────────────────────────────────────────
  if (ctx.profile && (ctx.profile.age || ctx.profile.gender)) {
    const lines: string[] = []
    if (ctx.profile.age)    lines.push(`Age    : ${ctx.profile.age}`)
    if (ctx.profile.gender) lines.push(`Gender : ${ctx.profile.gender}`)
    sections.push(`PATIENT PROFILE\n===============\n${lines.join("\n")}`)
  }

  // ── Lifestyle ────────────────────────────────────────────────────────────
  if (ctx.lifestyle) {
    const lines: string[] = []
    if (ctx.lifestyle.smoking  && ctx.lifestyle.smoking  !== "never") lines.push(`Smoking              : ${ctx.lifestyle.smoking}`)
    if (ctx.lifestyle.alcohol  && ctx.lifestyle.alcohol  !== "never") lines.push(`Alcohol consumption  : ${ctx.lifestyle.alcohol}`)
    if (ctx.lifestyle.activities?.length)                              lines.push(`Activities / hobbies : ${ctx.lifestyle.activities.join(", ")}`)
    if (lines.length) sections.push(`LIFESTYLE FACTORS\n=================\n${lines.join("\n")}`)
  }

  // ── Wellness averages ────────────────────────────────────────────────────
  if (ctx.wellnessAverages) {
    const w = ctx.wellnessAverages
    const fmt = (v: number | null, unit: string) => v != null ? `${v.toFixed(1)} ${unit}` : "no data"
    sections.push(`RECENT WELLNESS AVERAGES (30 days)
===================================
Sleep         : ${fmt(w.sleep_hours, "hrs/night")}
Exercise      : ${fmt(w.exercise_minutes, "min/day")}
Water intake  : ${fmt(w.water_intake_cups, "glasses/day")}
Stress level  : ${fmt(w.stress_level, "/ 10")}`)
  }

  // ── Recent symptoms ──────────────────────────────────────────────────────
  if (ctx.recentSymptoms?.length) {
    sections.push(`RECENT SYMPTOMS\n===============\n${ctx.recentSymptoms.slice(0, 5).join(", ")}`)
  }

  // ── Output format ────────────────────────────────────────────────────────
  sections.push(`OUTPUT FORMAT
============
Respond ONLY with valid JSON — no markdown, no extra keys:
{ "tip": string }

The tip must be:
- Personalised to this patient's data (reference a specific metric or habit if relevant)
- Actionable: tell them exactly what to do, not just what to avoid
- Concise: 2–3 sentences maximum`)

  return sections.join("\n\n")
}
