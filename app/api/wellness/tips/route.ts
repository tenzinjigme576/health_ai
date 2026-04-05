import OpenAI from "openai"
import { getSupabaseAdmin } from "@/lib/supabase"
import { buildTipPrompt } from "@/lib/prompts"
import { MOCK_MORNING_TIP, MOCK_EVENING_TIP } from "@/lib/mock-data"
import { format, subDays } from "date-fns"

const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY })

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

  const [profileRes, lifestyleRes, metricsRes, lastAssessmentRes, recordsRes] = await Promise.all([
    db.from("users").select("date_of_birth, gender").eq("id", userId).maybeSingle(),
    db.from("lifestyle_factors").select("smoking, alcohol, activities").eq("user_id", userId).maybeSingle(),
    db.from("wellness_metrics").select("sleep_hours, exercise_minutes, water_intake_cups, stress_level").eq("user_id", userId).gte("metric_date", thirtyDaysAgo),
    db.from("health_assessments").select("symptoms").eq("user_id", userId).eq("status", "completed").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("health_records").select("category, data, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(20),
  ])

  const profile      = profileRes.data
  const lifestyle    = lifestyleRes.data
  const metrics      = metricsRes.data || []
  const lastSymptoms = (lastAssessmentRes.data?.symptoms as string[] | null) ?? []
  const records      = recordsRes.data || []

  // Build health records context
  const medications = records.filter((r) => r.category === "medication").map((r) => ({
    name:      r.data.medicationName ?? "",
    dosage:    r.data.dosage,
    frequency: r.data.frequency,
    reason:    r.data.reason,
  })).filter((m) => m.name)
  const vitals = records.filter((r) => r.category === "vital").slice(0, 2).map((r) => ({
    date:          format(new Date(r.created_at), "MMM d, yyyy"),
    bloodPressure: r.data.bloodPressure,
    heartRate:     r.data.heartRate,
    weight:        r.data.weight,
    temperature:   r.data.temperature,
  }))
  const labResults = records.filter((r) => r.category === "lab").slice(0, 2).map((r) => ({
    date:     format(new Date(r.created_at), "MMM d, yyyy"),
    testName: r.data.testName ?? "",
    value:    String(r.data.testValue ?? ""),
    unit:     r.data.testUnit,
  })).filter((l) => l.testName)
  const healthRecords = (medications.length || vitals.length || labResults.length)
    ? { medications: medications.length ? medications : undefined, vitals: vitals.length ? vitals : undefined, labResults: labResults.length ? labResults : undefined }
    : undefined

  const prompt = buildTipPrompt({
    slot,
    profile: {
      age:    profile?.date_of_birth ? ageLabel(profile.date_of_birth) : undefined,
      gender: profile?.gender && profile.gender !== "prefer_not_to_say" ? profile.gender : undefined,
    },
    lifestyle:    lifestyle ?? undefined,
    healthRecords: healthRecords,
    wellnessAverages: metrics.length ? {
      sleep_hours:       avgOf(metrics, "sleep_hours"),
      exercise_minutes:  avgOf(metrics, "exercise_minutes"),
      water_intake_cups: avgOf(metrics, "water_intake_cups"),
      stress_level:      avgOf(metrics, "stress_level"),
    } : undefined,
    recentSymptoms: lastSymptoms.length ? lastSymptoms : undefined,
  })

  console.log(`[AI Input - Tip (${slot})]\n`, prompt)

  const response = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [{ role: "user", content: prompt }],
    response_format: { type: "json_object" },
  })

  const content = response.choices[0].message.content ?? "{}"
  console.log(`[AI Output - Tip (${slot})]\n`, content)

  const parsed = JSON.parse(content)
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

      try {
        tipText = await generateTip(slot, userId, db)
      } catch (err) {
        console.warn(`[AI Error - Tip (${slot})] Falling back to mock:`, err instanceof Error ? err.message : err)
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
