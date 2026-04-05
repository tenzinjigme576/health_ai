"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/utils/supabase/client"
import type { User } from "@supabase/supabase-js"
import {
  Activity,
  Heart,
  TrendingUp,
  ArrowRight,
  Target,
  Sunrise,
  Sunset,
} from "lucide-react"
import Link from "next/link"
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ResponsiveContainer,
} from "recharts"
import { format, subDays } from "date-fns"

interface Stats {
  totalAssessments: number
  pendingAnalysis: number
  completedAssessments: number
  lastAssessment: string | null
  wellnessScore: number
  recentAssessments: any[]
  wellnessMetrics: any[]
  goals: Record<string, number>
  metricAverages: Record<string, number | null>
}

const METRIC_LABELS: Record<string, string> = {
  sleep_hours: "Sleep",
  exercise_minutes: "Exercise",
  water_intake_cups: "Water",
  stress_level: "Stress",
}

const METRIC_UNITS: Record<string, string> = {
  sleep_hours: "hrs",
  exercise_minutes: "min",
  water_intake_cups: "glasses",
  stress_level: "/10",
}

function goalProgress(metric: string, target: number, current: number | null): number {
  if (current == null) return 0
  if (metric === "stress_level") {
    if (current <= target) return 100
    return Math.max(0, ((10 - current) / (10 - target)) * 100)
  }
  return Math.min(100, (current / target) * 100)
}

export default function DashboardPage() {
  const [user, setUser] = useState<User | null>(null)
  const supabase = createClient()

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user))
  }, [])

  const [tips, setTips] = useState<{ morning: string | null; evening: string | null }>({ morning: null, evening: null })

  const [stats, setStats] = useState<Stats>({
    totalAssessments: 0,
    pendingAnalysis: 0,
    completedAssessments: 0,
    lastAssessment: null,
    wellnessScore: 0,
    recentAssessments: [],
    wellnessMetrics: [],
    goals: {},
    metricAverages: {},
  })
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    if (user?.id) {
      fetchDashboardData()
      fetch(`/api/wellness/tips?userId=${user.id}`)
        .then((r) => r.json())
        .then((data) => { if (!data.error) setTips(data) })
        .catch(() => {})
    }
  }, [user?.id])

  const fetchDashboardData = async () => {
    setIsLoading(true)
    try {
      const { data: assessments } = await supabase
        .from("health_assessments")
        .select("*")
        .eq("user_id", user?.id)
        .order("created_at", { ascending: false })

      const sevenDaysAgo = format(subDays(new Date(), 7), "yyyy-MM-dd")
      const { data: metrics } = await supabase
        .from("wellness_metrics")
        .select("*")
        .eq("user_id", user?.id)
        .gte("metric_date", sevenDaysAgo)
        .order("metric_date", { ascending: true })

      const totalAssessments = assessments?.length || 0
      const completedAssessments =
        assessments?.filter((a) => a.status === "completed").length || 0
      const pendingAnalysis =
        assessments?.filter((a) => a.status === "pending_analysis").length || 0

      // Only average metrics that were actually recorded (non-null)
      const avg = (arr: (number | null)[], divisor = 1) => {
        const vals = arr.filter((v): v is number => v != null)
        return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length / divisor : null
      }

      let wellnessScore = 0
      if (metrics && metrics.length > 0) {
        // Targets: sleep 8 hrs, exercise 30 min/day, water 8 cups, stress 1–10 (lower = better)
        // Each score is capped at 1.0 so over-performing one metric can't inflate the total
        const avgSleep    = avg(metrics.map(m => m.sleep_hours))
        const avgExercise = avg(metrics.map(m => m.exercise_minutes))
        const avgWater    = avg(metrics.map(m => m.water_intake_cups))
        const stressVals  = metrics.map(m => m.stress_level).filter((v): v is number => v != null)

        const sleepScore    = avgSleep    != null ? Math.min(1, avgSleep / 8)     : null  // 8 hrs = 100%
        const exerciseScore = avgExercise != null ? Math.min(1, avgExercise / 30) : null  // 30 min/day = 100%
        const waterScore    = avgWater    != null ? Math.min(1, avgWater / 8)     : null  // 8 cups = 100%
        const stressScore   = stressVals.length   ? (10 - stressVals.reduce((s, v) => s + v, 0) / stressVals.length) / 10 : null

        // Always divide by 4 — unlogged metrics contribute 0, not a free pass
        const scores  = [sleepScore ?? 0, exerciseScore ?? 0, waterScore ?? 0, stressScore ?? 0]
        wellnessScore = Math.round((scores.reduce((s, v) => s + v, 0) / 4) * 100)
      }

      const { data: goalsData } = await supabase
        .from("wellness_goals")
        .select("metric, target")
        .eq("user_id", user?.id)

      const goals: Record<string, number> = {}
      for (const g of goalsData || []) {
        goals[g.metric] = g.target
      }

      const rawAvg = (arr: (number | null)[]) => {
        const vals = arr.filter((v): v is number => v != null)
        return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null
      }
      const metricAverages: Record<string, number | null> = {
        sleep_hours:      rawAvg(metrics?.map(m => m.sleep_hours) || []),
        exercise_minutes: rawAvg(metrics?.map(m => m.exercise_minutes) || []),
        water_intake_cups: rawAvg(metrics?.map(m => m.water_intake_cups) || []),
        stress_level:     rawAvg(metrics?.map(m => m.stress_level) || []),
      }

      const chartData = (metrics || []).map((m) => ({
        date: format(new Date(m.metric_date), "MMM d"),
        sleep: m.sleep_hours ?? null,
        exercise: m.exercise_minutes != null ? m.exercise_minutes / 60 : null,
        water: m.water_intake_cups ?? null,
      }))

      setStats({
        totalAssessments,
        pendingAnalysis,
        completedAssessments,
        lastAssessment: assessments?.[0]?.created_at || null,
        wellnessScore: Math.max(0, Math.min(100, wellnessScore)),
        recentAssessments: assessments?.slice(0, 5) || [],
        wellnessMetrics: chartData,
        goals,
        metricAverages,
      })
    } catch (error) {
      console.error("Failed to fetch dashboard data:", error)
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="h-5 w-5 border-2 border-neutral-200 border-t-neutral-700 rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="space-y-8">
      {/* Page heading + quick actions */}
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900">
            Good to see you, {user?.user_metadata?.full_name?.split(" ")[0] ?? "there"}
          </h1>
          <p className="text-sm text-neutral-500 mt-0.5">Here's your health overview</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            href="/dashboard/assessment"
            className="flex items-center gap-2 px-4 py-2 bg-neutral-900 text-white text-sm font-medium rounded-md hover:bg-neutral-700 transition-colors"
          >
            <Activity className="w-4 h-4" />
            New Assessment
          </Link>
          <Link
            href="/dashboard/health-records"
            className="flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 text-neutral-700 text-sm font-medium rounded-md hover:bg-neutral-50 transition-colors"
          >
            <Heart className="w-4 h-4" />
            Health Records
          </Link>
          <Link
            href="/dashboard/wellness"
            className="flex items-center gap-2 px-4 py-2 bg-white border border-neutral-200 text-neutral-700 text-sm font-medium rounded-md hover:bg-neutral-50 transition-colors"
          >
            <TrendingUp className="w-4 h-4" />
            Log Wellness
          </Link>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-neutral-200 rounded-lg p-4">
          <p className="text-xs text-neutral-500 mb-1">Total Assessments</p>
          <p className="text-2xl font-semibold text-neutral-900">{stats.totalAssessments}</p>
          {stats.lastAssessment && (
            <p className="text-xs text-neutral-400 mt-1">
              Last {format(new Date(stats.lastAssessment), "MMM d")}
            </p>
          )}
        </div>

        <div className="bg-white border border-neutral-200 rounded-lg p-4">
          <p className="text-xs text-neutral-500 mb-1">Completed</p>
          <p className="text-2xl font-semibold text-neutral-900">{stats.completedAssessments}</p>
          <p className="text-xs text-neutral-400 mt-1">
            {stats.totalAssessments > 0
              ? Math.round((stats.completedAssessments / stats.totalAssessments) * 100)
              : 0}% rate
          </p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-lg p-4">
          <p className="text-xs text-neutral-500 mb-1">Pending</p>
          <p className="text-2xl font-semibold text-neutral-900">{stats.pendingAnalysis}</p>
          <p className="text-xs text-neutral-400 mt-1">Awaiting analysis</p>
        </div>

        <div className="bg-white border border-neutral-200 rounded-lg p-4">
          <p className="text-xs text-neutral-500 mb-1">Wellness Score</p>
          <p className="text-2xl font-semibold text-neutral-900">{stats.wellnessScore}%</p>
          <div className="w-full bg-neutral-100 rounded-full h-1 mt-2">
            <div
              className="bg-neutral-700 h-1 rounded-full transition-all"
              style={{ width: `${stats.wellnessScore}%` }}
            />
          </div>
        </div>
      </div>

      {/* Daily health tip */}
      {(tips.morning || tips.evening) && (() => {
        const isEvening = new Date().getHours() >= 16
        const currentTip = isEvening ? tips.evening : tips.morning
        const otherTip   = isEvening ? tips.morning  : tips.evening
        if (!currentTip) return null
        return (
          <div className="space-y-2">
            {/* Current slot tip — prominent */}
            <div className="bg-white border border-neutral-200 rounded-lg p-4 flex gap-3">
              {isEvening
                ? <Sunset  className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                : <Sunrise className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />}
              <div>
                <p className="text-xs font-medium text-neutral-400 mb-1">
                  {isEvening ? "Evening tip" : "Morning tip"}
                </p>
                <p className="text-sm text-neutral-700 leading-relaxed">{currentTip}</p>
              </div>
            </div>
            {/* Other slot tip — subtle */}
            {otherTip && (
              <div className="bg-neutral-50 border border-neutral-100 rounded-lg p-4 flex gap-3">
                {isEvening
                  ? <Sunrise className="w-4 h-4 text-neutral-300 shrink-0 mt-0.5" />
                  : <Sunset  className="w-4 h-4 text-neutral-300 shrink-0 mt-0.5" />}
                <div>
                  <p className="text-xs font-medium text-neutral-300 mb-1">
                    {isEvening ? "Morning tip" : "Evening tip"}
                  </p>
                  <p className="text-sm text-neutral-400 leading-relaxed">{otherTip}</p>
                </div>
              </div>
            )}
          </div>
        )
      })()}

      {/* Chart */}
      {stats.wellnessMetrics.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-lg p-5">
          <p className="text-sm font-medium text-neutral-700 mb-4">7-day wellness trends</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={stats.wellnessMetrics}>
              <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />
              <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: "#a3a3a3" }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ border: "1px solid #e5e5e5", borderRadius: 6, fontSize: 12 }}
              />
              <Line type="monotone" dataKey="sleep" stroke="#3b82f6" strokeWidth={1.5} dot={false} name="Sleep (hrs)" />
              <Line type="monotone" dataKey="exercise" stroke="#10b981" strokeWidth={1.5} dot={false} name="Exercise (hrs)" />
              <Line type="monotone" dataKey="water" stroke="#06b6d4" strokeWidth={1.5} dot={false} name="Water (glasses)" />
              {stats.goals.sleep_hours != null && (
                <ReferenceLine y={stats.goals.sleep_hours} stroke="#3b82f6" strokeDasharray="4 3" strokeWidth={1} label={{ value: `Sleep goal`, position: "insideTopLeft", fontSize: 10, fill: "#3b82f6" }} />
              )}
              {stats.goals.exercise_minutes != null && (
                <ReferenceLine y={stats.goals.exercise_minutes / 60} stroke="#10b981" strokeDasharray="4 3" strokeWidth={1} label={{ value: `Exercise goal`, position: "insideTop", fontSize: 10, fill: "#10b981" }} />
              )}
              {stats.goals.water_intake_cups != null && (
                <ReferenceLine y={stats.goals.water_intake_cups} stroke="#06b6d4" strokeDasharray="4 3" strokeWidth={1} label={{ value: `Water goal`, position: "insideTopRight", fontSize: 10, fill: "#06b6d4" }} />
              )}
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Recent assessments */}
      {stats.recentAssessments.length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-lg">
          <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-100">
            <p className="text-sm font-medium text-neutral-700">Recent assessments</p>
            <Link
              href="/dashboard/assessments"
              className="text-xs text-neutral-400 hover:text-neutral-700 transition-colors"
            >
              View all
            </Link>
          </div>
          <div className="divide-y divide-neutral-100">
            {stats.recentAssessments.map((assessment) => (
              <Link
                key={assessment.id}
                href={`/dashboard/assessment/${assessment.id}`}
                className="flex items-center gap-4 px-5 py-3.5 hover:bg-neutral-50 transition-colors group"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-sm text-neutral-700 font-medium">
                      {format(new Date(assessment.created_at), "MMM d, yyyy")}
                    </span>
                    <span
                      className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                        assessment.severity === "mild"
                          ? "bg-neutral-100 text-neutral-600"
                          : assessment.severity === "moderate"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-red-50 text-red-700"
                      }`}
                    >
                      {assessment.severity}
                    </span>
                    <span className={`text-xs px-2 py-0.5 rounded-full font-medium ${
                      assessment.status === "completed"
                        ? "bg-neutral-100 text-neutral-600"
                        : "bg-amber-50 text-amber-700"
                    }`}>
                      {assessment.status === "completed" ? "Done" : "Pending"}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {assessment.symptoms.slice(0, 3).map((symptom: string) => (
                      <span key={symptom} className="text-xs text-neutral-400">
                        {symptom}
                      </span>
                    ))}
                    {assessment.symptoms.length > 3 && (
                      <span className="text-xs text-neutral-400">
                        +{assessment.symptoms.length - 3} more
                      </span>
                    )}
                  </div>
                </div>
                <ArrowRight className="w-4 h-4 text-neutral-300 group-hover:text-neutral-500 transition-colors shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Wellness goals */}
      {Object.keys(stats.goals).length > 0 && (
        <div className="bg-white border border-neutral-200 rounded-lg p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Target className="w-4 h-4 text-neutral-400" />
              <p className="text-sm font-medium text-neutral-700">Wellness goals</p>
            </div>
            <Link
              href="/dashboard/wellness"
              className="text-xs text-neutral-400 hover:text-neutral-700 transition-colors"
            >
              Manage
            </Link>
          </div>
          <div className="space-y-4">
            {Object.entries(stats.goals).map(([metric, target]) => {
              const current = stats.metricAverages[metric] ?? null
              const pct = goalProgress(metric, target, current)
              const achieved = pct >= 100
              return (
                <div key={metric}>
                  <div className="flex justify-between text-xs mb-1.5">
                    <span className="text-neutral-600 font-medium">{METRIC_LABELS[metric]}</span>
                    <span className="text-neutral-400">
                      {current != null
                        ? `${current.toFixed(1)} ${METRIC_UNITS[metric]}`
                        : "No data"}{" "}
                      <span className="text-neutral-300">/</span>{" "}
                      {target} {METRIC_UNITS[metric]} goal
                    </span>
                  </div>
                  <div className="w-full bg-neutral-100 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-all ${
                        achieved ? "bg-green-500" : pct >= 70 ? "bg-amber-400" : "bg-red-400"
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                  <p className="text-xs text-neutral-400 mt-1">
                    {achieved ? "Goal achieved!" : `${Math.round(pct)}% of goal`}
                  </p>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
