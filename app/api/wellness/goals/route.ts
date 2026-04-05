import { GoogleGenAI } from "@google/genai"
import { getSupabaseAdmin } from "@/lib/supabase"
import { buildGoalsPrompt } from "@/lib/prompts"
import { MOCK_GOALS } from "@/lib/mock-data"
import { format } from "date-fns"

function avgOf(arr: any[], key: string): number | null {
  const vals = arr.map((m) => m[key]).filter((v) => v != null) as number[]
  return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null
}

function ageLabel(dob: string | null): string {
  if (!dob) return ""
  const years = Math.floor((Date.now() - new Date(dob).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
  return `${years} years old`
}

function goalProgress(metric: string, target: number, current: number | null): number {
  if (current == null) return 0
  if (metric === "stress_level") {
    if (current <= target) return 100
    return Math.max(0, ((10 - current) / (10 - target)) * 100)
  }
  return Math.min(100, (current / target) * 100)
}

export async function POST(request: Request) {
  try {
    const { metrics, userId } = await request.json()

    if (process.env.GEMINI_API_KEY) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
        const db = getSupabaseAdmin()

        // Fetch all supporting context in parallel
        const [profileRes, lifestyleRes, goalsRes, historyRes] = await Promise.all([
          userId ? db.from("users").select("date_of_birth, gender").eq("id", userId).maybeSingle()                    : Promise.resolve({ data: null }),
          userId ? db.from("lifestyle_factors").select("smoking, alcohol, activities").eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null }),
          userId ? db.from("wellness_goals").select("metric, target").eq("user_id", userId)                            : Promise.resolve({ data: [] }),
          userId ? db.from("health_assessments").select("created_at, severity, ai_analysis").eq("user_id", userId).eq("status", "completed").order("created_at", { ascending: false }).limit(3) : Promise.resolve({ data: [] }),
        ])

        const profile   = profileRes.data
        const lifestyle = lifestyleRes.data
        const goals     = goalsRes.data  || []
        const history   = historyRes.data || []

        // Compute averages from passed-in metrics
        const avgSleep    = avgOf(metrics, "sleep_hours")
        const avgExercise = avgOf(metrics, "exercise_minutes")
        const avgWater    = avgOf(metrics, "water_intake_cups")
        const avgStress   = avgOf(metrics, "stress_level")

        // Build goals with progress
        const goalsWithProgress = goals.map((g) => {
          const cur = { sleep_hours: avgSleep, exercise_minutes: avgExercise, water_intake_cups: avgWater, stress_level: avgStress }[g.metric] ?? null
          return { metric: g.metric, target: g.target, currentAvg: cur, progressPct: goalProgress(g.metric, g.target, cur) }
        })

        // Build recent history
        const recentHistory = history.map((h) => {
          let conditions = "—"
          try {
            const a = typeof h.ai_analysis === "string" ? JSON.parse(h.ai_analysis) : h.ai_analysis
            conditions = a?.potentialConditions?.slice(0, 2).map((c: any) => c.condition).join(", ") || "—"
          } catch {}
          return { date: format(new Date(h.created_at), "MMM d, yyyy"), severity: h.severity, symptoms: [] as string[], conditions }
        })

        const prompt = buildGoalsPrompt({
          averages: { sleep_hours: avgSleep, exercise_minutes: avgExercise, water_intake_cups: avgWater, stress_level: avgStress },
          profile: {
            age:    profile?.date_of_birth ? ageLabel(profile.date_of_birth) : undefined,
            gender: profile?.gender && profile.gender !== "prefer_not_to_say" ? profile.gender : undefined,
          },
          lifestyle:     lifestyle  ?? undefined,
          currentGoals:  goalsWithProgress.length ? goalsWithProgress : undefined,
          recentHistory: recentHistory.length     ? recentHistory     : undefined,
        })

        const response = await ai.models.generateContent({
          model: "gemini-1.5-flash",
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          config: { responseMimeType: "application/json" },
        })

        const parsed = JSON.parse(response.text ?? "{}")
        return Response.json({ ...parsed, isMock: false })
      } catch (aiError) {
        console.warn("Gemini goals error, falling back to mock:", aiError instanceof Error ? aiError.message : aiError)
        // Fall through to mock
      }
    }

    // Mock fallback (no API key or quota exceeded)
    return Response.json({
      goals: MOCK_GOALS,
      summary: "Showing standard wellness recommendations. Connect your AI service for personalized goals based on your data.",
      isMock: true,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return Response.json({ error: message }, { status: 500 })
  }
}
