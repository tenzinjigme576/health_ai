"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createClient } from "@/utils/supabase/client"
import type { User } from "@supabase/supabase-js"
import { Plus, Loader2, AlertCircle, Sparkles, X, Target } from "lucide-react"
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts"
import { format, subDays } from "date-fns"

interface WellnessMetric {
  id: string
  metric_date: string
  sleep_hours: number | null
  exercise_minutes: number | null
  water_intake_cups: number | null
  stress_level: number | null
}

interface Goal {
  id: string
  metric: string
  target: number
  created_at: string
}

interface GoalSuggestion {
  metric: string
  target: number
  reasoning: string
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

export default function WellnessTrackerPage() {
  const [user, setUser] = useState<User | null>(null)
  const supabase = createClient()
  const [metrics, setMetrics] = useState<WellnessMetric[]>([])
  const [goals, setGoals] = useState<Goal[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")
  const [todayMetrics, setTodayMetrics] = useState({
    sleep_hours: "",
    exercise_minutes: "",
    water_intake_cups: "",
    stress_level: "",
  })

  // Goals state
  const [suggestedGoals, setSuggestedGoals] = useState<GoalSuggestion[]>([])
  const [suggestionSummary, setSuggestionSummary] = useState("")
  const [isMockSuggestion, setIsMockSuggestion] = useState(false)
  const [isGeneratingGoals, setIsGeneratingGoals] = useState(false)

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user))
  }, [])

  useEffect(() => {
    if (user?.id) {
      fetchMetrics()
      fetchGoals()
    }
  }, [user?.id])

  const fetchMetrics = async () => {
    setIsLoading(true)
    try {
      const thirtyDaysAgo = subDays(new Date(), 30)
      const { data, error: fetchError } = await supabase
        .from("wellness_metrics")
        .select("*")
        .eq("user_id", user?.id)
        .gte("metric_date", format(thirtyDaysAgo, "yyyy-MM-dd"))
        .order("metric_date", { ascending: true })

      if (fetchError) throw fetchError
      setMetrics(data || [])
    } catch (err) {
      setError("Failed to load wellness metrics")
    } finally {
      setIsLoading(false)
    }
  }

  const fetchGoals = async () => {
    try {
      const { data, error: fetchError } = await supabase
        .from("wellness_goals")
        .select("*")
        .eq("user_id", user?.id)

      if (fetchError) throw fetchError
      setGoals(data || [])
    } catch (err) {
      console.error("Failed to load goals")
    }
  }

  const handleLogMetric = async () => {
    const hasData = Object.values(todayMetrics).some((v) => v)
    if (!hasData) {
      setError("Please enter at least one metric")
      return
    }

    try {
      const today = format(new Date(), "yyyy-MM-dd")

      const { data: existing } = await supabase
        .from("wellness_metrics")
        .select("id")
        .eq("user_id", user?.id)
        .eq("metric_date", today)
        .maybeSingle()

      const filledFields: Record<string, number> = {}
      if (todayMetrics.sleep_hours !== "")      filledFields.sleep_hours      = parseFloat(todayMetrics.sleep_hours)
      if (todayMetrics.exercise_minutes !== "")  filledFields.exercise_minutes  = parseInt(todayMetrics.exercise_minutes)
      if (todayMetrics.water_intake_cups !== "") filledFields.water_intake_cups = parseInt(todayMetrics.water_intake_cups)
      if (todayMetrics.stress_level !== "")      filledFields.stress_level      = parseInt(todayMetrics.stress_level)

      if (existing) {
        const { error: updateError } = await supabase
          .from("wellness_metrics")
          .update(filledFields)
          .eq("id", existing.id)

        if (updateError) throw updateError
      } else {
        const { error: insertError } = await supabase
          .from("wellness_metrics")
          .insert([{ user_id: user?.id, metric_date: today, ...filledFields }])

        if (insertError) throw insertError
      }

      setTodayMetrics({ sleep_hours: "", exercise_minutes: "", water_intake_cups: "", stress_level: "" })
      setError("")
      fetchMetrics()
    } catch (err) {
      const msg = err instanceof Error ? err.message : JSON.stringify(err)
      console.error("Log metric error:", msg)
      setError(msg)
    }
  }

  const handleGenerateGoals = async () => {
    setIsGeneratingGoals(true)
    setError("")
    try {
      const response = await fetch("/api/wellness/goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ metrics, userId: user?.id }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Failed to generate goals")
      setSuggestedGoals(data.goals || [])
      setSuggestionSummary(data.summary || "")
      setIsMockSuggestion(data.isMock || false)
    } catch (err) {
      setError("Failed to generate goal suggestions. Please try again.")
    } finally {
      setIsGeneratingGoals(false)
    }
  }

  const handleSaveGoal = async (suggestion: GoalSuggestion) => {
    try {
      // Check if goal for this metric already exists
      const existing = goals.find((g) => g.metric === suggestion.metric)
      if (existing) {
        const { error } = await supabase
          .from("wellness_goals")
          .update({ target: suggestion.target })
          .eq("id", existing.id)
        if (error) throw error
      } else {
        const { error } = await supabase
          .from("wellness_goals")
          .insert({ user_id: user?.id, metric: suggestion.metric, target: suggestion.target })
        if (error) throw error
      }
      setSuggestedGoals((prev) => prev.filter((s) => s.metric !== suggestion.metric))
      fetchGoals()
    } catch (err) {
      setError("Failed to save goal")
    }
  }

  const handleDeleteGoal = async (id: string) => {
    try {
      const { error } = await supabase.from("wellness_goals").delete().eq("id", id)
      if (error) throw error
      setGoals((prev) => prev.filter((g) => g.id !== id))
    } catch (err) {
      setError("Failed to delete goal")
    }
  }

  const getCurrentAvg = (metric: string): number | null => {
    const vals = metrics
      .map((m) => m[metric as keyof WellnessMetric] as number | null)
      .filter((v): v is number => v != null)
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null
  }

  const getGoalProgress = (metric: string, target: number, current: number | null): number => {
    if (current == null) return 0
    if (metric === "stress_level") {
      if (current <= target) return 100
      return Math.max(0, ((10 - current) / (10 - target)) * 100)
    }
    return Math.min(100, (current / target) * 100)
  }

  const chartData = metrics.map((m) => ({
    date: format(new Date(m.metric_date), "MMM d"),
    sleep: m.sleep_hours ?? null,
    exercise: m.exercise_minutes ?? null,
    water: m.water_intake_cups ?? null,
    stress: m.stress_level ?? null,
  }))

  const getTodayMetrics = () => {
    const today = format(new Date(), "yyyy-MM-dd")
    return metrics.find((m) => m.metric_date === today)
  }

  const todayData = getTodayMetrics()

  const calculateStreak = (metric: string) => {
    let streak = 0
    for (let i = metrics.length - 1; i >= 0; i--) {
      const value = metrics[i][metric as keyof WellnessMetric]
      if (value && value > 0) {
        streak++
      } else {
        break
      }
    }
    return streak
  }

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Wellness Tracker</h1>
        <p className="text-gray-600">Log and track your daily wellness metrics</p>
      </div>

      {/* Error Message */}
      {error && (
        <Card className="p-4 mb-6 bg-red-50 border border-red-200 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </Card>
      )}

      {/* Quick Log Section */}
      <Card className="p-6 bg-white border-0 shadow-lg mb-8">
        <h2 className="text-xl font-bold text-gray-900 mb-6">Log Today&apos;s Metrics</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Sleep Hours</label>
            <Input
              type="number" min="0" max="24" step="0.5" placeholder="e.g., 8"
              value={todayMetrics.sleep_hours}
              onChange={(e) => setTodayMetrics({ ...todayMetrics, sleep_hours: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Exercise (minutes)</label>
            <Input
              type="number" min="0" placeholder="e.g., 30"
              value={todayMetrics.exercise_minutes}
              onChange={(e) => setTodayMetrics({ ...todayMetrics, exercise_minutes: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Water (glasses)</label>
            <Input
              type="number" min="0" placeholder="e.g., 8"
              value={todayMetrics.water_intake_cups}
              onChange={(e) => setTodayMetrics({ ...todayMetrics, water_intake_cups: e.target.value })}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Stress Level (1-10)</label>
            <Input
              type="number" min="1" max="10" placeholder="e.g., 5"
              value={todayMetrics.stress_level}
              onChange={(e) => setTodayMetrics({ ...todayMetrics, stress_level: e.target.value })}
            />
          </div>
        </div>
        <Button
          onClick={handleLogMetric}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Log Metrics
        </Button>
      </Card>

      {/* Streak Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-8">
        <Card className="p-6 bg-white border-0 shadow-sm">
          <div className="text-sm font-medium text-gray-600 mb-2">Sleep Streak</div>
          <div className="text-3xl font-bold text-blue-600">{calculateStreak("sleep_hours")}</div>
          <div className="text-xs text-gray-600 mt-2">days</div>
        </Card>
        <Card className="p-6 bg-white border-0 shadow-sm">
          <div className="text-sm font-medium text-gray-600 mb-2">Exercise Streak</div>
          <div className="text-3xl font-bold text-green-600">{calculateStreak("exercise_minutes")}</div>
          <div className="text-xs text-gray-600 mt-2">days</div>
        </Card>
        <Card className="p-6 bg-white border-0 shadow-sm">
          <div className="text-sm font-medium text-gray-600 mb-2">Hydration Streak</div>
          <div className="text-3xl font-bold text-cyan-600">{calculateStreak("water_intake_cups")}</div>
          <div className="text-xs text-gray-600 mt-2">days</div>
        </Card>
        <Card className="p-6 bg-white border-0 shadow-sm">
          <div className="text-sm font-medium text-gray-600 mb-2">Today&apos;s Status</div>
          <div className="text-3xl font-bold text-indigo-600">{todayData ? "✓" : "—"}</div>
          <div className="text-xs text-gray-600 mt-2">logged</div>
        </Card>
      </div>

      {/* Wellness Goals Section */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-bold text-gray-900">Wellness Goals</h2>
          <Button
            onClick={handleGenerateGoals}
            disabled={isGeneratingGoals}
            className="bg-indigo-600 hover:bg-indigo-700 text-white font-medium px-4 py-2 rounded-lg flex items-center gap-2"
          >
            {isGeneratingGoals ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Generating...</>
            ) : (
              <><Sparkles className="w-4 h-4" /> Get AI Suggestions</>
            )}
          </Button>
        </div>

        {/* Suggestion summary banner */}
        {suggestionSummary && (
          <Card className="p-4 bg-indigo-50 border border-indigo-200 mb-4">
            <p className="text-sm text-indigo-800">{suggestionSummary}</p>
            {isMockSuggestion && (
              <p className="text-xs text-indigo-500 mt-1">
                AI service is currently unavailable — showing standard recommendations.
              </p>
            )}
          </Card>
        )}

        {/* Suggested goals (not yet saved) */}
        {suggestedGoals.length > 0 && (
          <div className="space-y-3 mb-6">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Suggestions — save the ones you want</p>
            {suggestedGoals.map((suggestion) => (
              <div
                key={suggestion.metric}
                className="flex items-start gap-4 p-4 bg-white border border-indigo-200 rounded-lg shadow-sm"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-gray-900">
                    {METRIC_LABELS[suggestion.metric]}{" "}
                    <span className="text-indigo-600">→ {suggestion.target} {METRIC_UNITS[suggestion.metric]}</span>
                  </p>
                  <p className="text-sm text-gray-500 mt-0.5">{suggestion.reasoning}</p>
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button
                    onClick={() => handleSaveGoal(suggestion)}
                    className="bg-indigo-600 hover:bg-indigo-700 text-white text-sm px-3 py-1.5 rounded-md"
                  >
                    Save
                  </Button>
                  <Button
                    onClick={() => setSuggestedGoals((prev) => prev.filter((s) => s.metric !== suggestion.metric))}
                    className="bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm px-3 py-1.5 rounded-md"
                  >
                    Dismiss
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Active goals */}
        {goals.length > 0 ? (
          <div className="space-y-3">
            <p className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Active Goals</p>
            {goals.map((goal) => {
              const currentAvg = getCurrentAvg(goal.metric)
              const progress = getGoalProgress(goal.metric, goal.target, currentAvg)
              const isAchieved = progress >= 100
              return (
                <Card key={goal.id} className="p-4 bg-white border-0 shadow-sm">
                  <div className="flex items-center justify-between mb-2">
                    <div className="flex items-center gap-2">
                      <Target className="w-4 h-4 text-indigo-500" />
                      <span className="font-medium text-gray-900">{METRIC_LABELS[goal.metric]}</span>
                      <span className="text-sm text-gray-500">
                        — target: {goal.target} {METRIC_UNITS[goal.metric]}
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm text-gray-500">
                        {currentAvg != null
                          ? `Avg: ${currentAvg.toFixed(1)} ${METRIC_UNITS[goal.metric]}`
                          : "No data yet"}
                      </span>
                      <button
                        onClick={() => handleDeleteGoal(goal.id)}
                        className="text-gray-300 hover:text-red-500 transition-colors"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <div className="w-full bg-gray-100 rounded-full h-1.5">
                    <div
                      className={`h-1.5 rounded-full transition-all ${
                        isAchieved ? "bg-green-500" : progress >= 70 ? "bg-yellow-400" : "bg-red-400"
                      }`}
                      style={{ width: `${Math.min(100, progress)}%` }}
                    />
                  </div>
                  <p className="text-xs text-gray-400 mt-1">
                    {isAchieved ? "Goal achieved!" : `${Math.round(progress)}% of goal`}
                  </p>
                </Card>
              )
            })}
          </div>
        ) : suggestedGoals.length === 0 && (
          <Card className="p-8 bg-white border-0 shadow-sm text-center">
            <Target className="w-8 h-8 text-gray-300 mx-auto mb-3" />
            <p className="text-sm font-medium text-gray-500">No goals set yet</p>
            <p className="text-xs text-gray-400 mt-1">Click &quot;Get AI Suggestions&quot; to get personalized goals</p>
          </Card>
        )}
      </div>

      {/* Charts */}
      {!isLoading && metrics.length > 0 && (
        <Card className="p-6 bg-white border-0 shadow-lg">
          <h2 className="text-xl font-bold text-gray-900 mb-6">30-Day Trends</h2>
          <ResponsiveContainer width="100%" height={400}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis dataKey="date" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="sleep" stroke="#3b82f6" name="Sleep (hrs)" dot={false} connectNulls={false} />
              <Line type="monotone" dataKey="exercise" stroke="#10b981" name="Exercise (min)" dot={false} connectNulls={false} />
              <Line type="monotone" dataKey="water" stroke="#06b6d4" name="Water (glasses)" dot={false} connectNulls={false} />
              <Line type="monotone" dataKey="stress" stroke="#f59e0b" name="Stress (1-10)" dot={false} connectNulls={false} />
            </LineChart>
          </ResponsiveContainer>
        </Card>
      )}

      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        </div>
      )}

      {!isLoading && metrics.length === 0 && (
        <Card className="p-12 bg-white border-0 shadow-lg text-center">
          <div className="text-gray-400 text-5xl mb-4">📊</div>
          <h3 className="text-lg font-bold text-gray-900 mb-2">No data yet</h3>
          <p className="text-gray-600">Start logging your wellness metrics today</p>
        </Card>
      )}
    </div>
  )
}
