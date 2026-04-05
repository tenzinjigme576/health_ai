import { GoogleGenAI } from "@google/genai"
import { getSupabaseAdmin } from "@/lib/supabase"
import { buildTipPrompt } from "@/lib/prompts"
import { MOCK_MORNING_TIP, MOCK_EVENING_TIP } from "@/lib/mock-data"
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

async function generateTip(
  slot: "morning" | "evening",
  userId: string,
  db: ReturnType<typeof getSupabaseAdmin>
): Promise<string> {
  const thirtyDaysAgo = format(subDays(new Date(), 30), "yyyy-MM-dd")

  const [profileRes, lifestyleRes, metricsRes, lastAssessmentRes] = await Promise.all([
    db.from("users").select("date_of_birth, gender").eq("id", userId).maybeSingle(),
    db.from("lifestyle_factors").select("smoking, alcohol, activities").eq("user_id", userId).maybeSingle(),
    db.from("wellness_metrics").select("sleep_hours, exercise_minutes, water_intake_cups, stress_level").eq("user_id", userId).gte("metric_date", thirtyDaysAgo),
    db.from("health_assessments").select("symptoms").eq("user_id", userId).eq("status", "completed").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ])

  const profile   = profileRes.data
  const lifestyle = lifestyleRes.data
  const metrics   = metricsRes.data || []
  const lastSymptoms = (lastAssessmentRes.data?.symptoms as string[] | null) ?? []

  const prompt = buildTipPrompt({
    slot,
    profile: {
      age:    profile?.date_of_birth ? ageLabel(profile.date_of_birth) : undefined,
      gender: profile?.gender && profile.gender !== "prefer_not_to_say" ? profile.gender : undefined,
    },
    lifestyle: lifestyle ?? undefined,
    wellnessAverages: metrics.length ? {
      sleep_hours:       avgOf(metrics, "sleep_hours"),
      exercise_minutes:  avgOf(metrics, "exercise_minutes"),
      water_intake_cups: avgOf(metrics, "water_intake_cups"),
      stress_level:      avgOf(metrics, "stress_level"),
    } : undefined,
    recentSymptoms: lastSymptoms.length ? lastSymptoms : undefined,
  })

  const response = await ai.models.generateContent({
    model: "gemini-1.5-flash",
    contents: [{ role: "user", parts: [{ text: prompt }] }],
    config: { responseMimeType: "application/json" },
  })

  const parsed = JSON.parse(response.text ?? "{}")
  return typeof parsed.tip === "string" ? parsed.tip : (slot === "morning" ? MOCK_MORNING_TIP : MOCK_EVENING_TIP)
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url)
    const userId = searchParams.get("userId")

    if (!userId) {
      return Response.json({ error: "userId required" }, { status: 400 })
    }

    const db  = getSupabaseAdmin()
    const today = format(new Date(), "yyyy-MM-dd")

    // Fetch both today's tips in one query
    const { data: existing } = await db
      .from("daily_tips")
      .select("slot, tip_text")
      .eq("user_id", userId)
      .eq("tip_date", today)

    const tipMap: Record<string, string> = {}
    for (const row of existing || []) tipMap[row.slot] = row.tip_text

    const slots: Array<"morning" | "evening"> = ["morning", "evening"]

    for (const slot of slots) {
      if (tipMap[slot]) continue  // already exists for today

      let tipText: string

      if (process.env.GEMINI_API_KEY) {
        try {
          tipText = await generateTip(slot, userId, db)
        } catch (err) {
          console.warn(`Tip generation failed for ${slot}, using mock:`, err instanceof Error ? err.message : err)
          tipText = slot === "morning" ? MOCK_MORNING_TIP : MOCK_EVENING_TIP
        }
      } else {
        tipText = slot === "morning" ? MOCK_MORNING_TIP : MOCK_EVENING_TIP
      }

      // Save to DB (ignore conflict — another request may have just inserted)
      await db.from("daily_tips").upsert(
        { user_id: userId, tip_date: today, slot, tip_text: tipText },
        { onConflict: "user_id,tip_date,slot" }
      )

      tipMap[slot] = tipText
    }

    return Response.json({
      morning: tipMap["morning"] ?? null,
      evening: tipMap["evening"] ?? null,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    console.error("Tips error:", message)
    return Response.json({ error: message }, { status: 500 })
  }
}
