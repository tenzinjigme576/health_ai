import { GoogleGenAI } from "@google/genai"
import { getSupabaseAdmin } from "@/lib/supabase"
import { buildAssessmentPrompt } from "@/lib/prompts"
import { format, subDays } from "date-fns"

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })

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
    const { assessmentId, userId, symptoms, duration, severity, notes } = await request.json()

    if (!assessmentId || !symptoms || !Array.isArray(symptoms)) {
      return Response.json({ error: "Missing required fields" }, { status: 400 })
    }

    const db = getSupabaseAdmin()
    const thirtyDaysAgo = format(subDays(new Date(), 30), "yyyy-MM-dd")

    // Fetch all patient context in parallel
    const [profileRes, lifestyleRes, metricsRes, goalsRes, historyRes] = await Promise.all([
      userId ? db.from("users").select("date_of_birth, gender").eq("id", userId).maybeSingle()             : Promise.resolve({ data: null }),
      userId ? db.from("lifestyle_factors").select("smoking, alcohol, activities").eq("user_id", userId).maybeSingle() : Promise.resolve({ data: null }),
      userId ? db.from("wellness_metrics").select("sleep_hours, exercise_minutes, water_intake_cups, stress_level").eq("user_id", userId).gte("metric_date", thirtyDaysAgo) : Promise.resolve({ data: [] }),
      userId ? db.from("wellness_goals").select("metric, target").eq("user_id", userId)                    : Promise.resolve({ data: [] }),
      userId ? db.from("health_assessments").select("created_at, symptoms, severity, ai_analysis").eq("user_id", userId).neq("id", assessmentId).eq("status", "completed").order("created_at", { ascending: false }).limit(3) : Promise.resolve({ data: [] }),
    ])

    const profile   = profileRes.data
    const lifestyle = lifestyleRes.data
    const metrics   = metricsRes.data  || []
    const goals     = goalsRes.data    || []
    const history   = historyRes.data  || []

    // Compute averages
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
      return {
        date:       format(new Date(h.created_at), "MMM d, yyyy"),
        severity:   h.severity,
        symptoms:   h.symptoms as string[],
        conditions,
      }
    })

    const prompt = buildAssessmentPrompt({
      symptoms,
      duration,
      severity,
      notes:            notes || null,
      profile: {
        age:    profile?.date_of_birth ? ageLabel(profile.date_of_birth) : undefined,
        gender: profile?.gender && profile.gender !== "prefer_not_to_say" ? profile.gender : undefined,
      },
      lifestyle: lifestyle ?? undefined,
      wellnessAverages: metrics.length ? { sleep_hours: avgSleep, exercise_minutes: avgExercise, water_intake_cups: avgWater, stress_level: avgStress } : undefined,
      goals:          goalsWithProgress.length ? goalsWithProgress : undefined,
      recentHistory:  recentHistory.length     ? recentHistory     : undefined,
    })

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents: [{ role: "user", parts: [{ text: prompt }] }],
      config: { responseMimeType: "application/json" },
    })

    const analysisText = response.text ?? ""

    const { error: updateError } = await db
      .from("health_assessments")
      .update({ ai_analysis: analysisText, status: "completed" })
      .eq("id", assessmentId)

    if (updateError) {
      console.error("Database update error:", updateError)
      return Response.json({ error: "Failed to save analysis" }, { status: 500 })
    }

    return Response.json({ success: true, analysis: analysisText })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error("Analysis error:", message)

    const isQuota =
      message.includes("429") ||
      message.toLowerCase().includes("quota") ||
      message.toLowerCase().includes("resource_exhausted") ||
      message.toLowerCase().includes("rate limit")

    if (isQuota) {
      return Response.json(
        { error: "AI analysis is temporarily unavailable. Your assessment has been saved and will be analyzed when the service is back.", code: "SERVICE_UNAVAILABLE" },
        { status: 503 }
      )
    }

    return Response.json(
      { error: "Failed to analyze assessment. Please try again.", code: "ANALYSIS_FAILED" },
      { status: 500 }
    )
  }
}
