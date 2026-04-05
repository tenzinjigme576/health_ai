"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { createClient } from "@/utils/supabase/client"
import type { User } from "@supabase/supabase-js"
import { Eye, Trash2, Download, Loader2, AlertCircle } from "lucide-react"
import Link from "next/link"
import { format } from "date-fns"

interface Assessment {
  id: string
  created_at: string
  symptoms: string[]
  duration: string
  severity: string
  ai_analysis: any
  status: string
}

const SEVERITY_COLORS = {
  mild: "bg-green-100 text-green-800",
  moderate: "bg-yellow-100 text-yellow-800",
  severe: "bg-red-100 text-red-800",
}

export default function AssessmentsPage() {
  const [user, setUser] = useState<User | null>(null)
  const supabase = createClient()
  const [assessments, setAssessments] = useState<Assessment[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")
  const [filterSeverity, setFilterSeverity] = useState("all")

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user))
  }, [])

  useEffect(() => {
    if (user?.id) fetchAssessments()
  }, [user?.id])

  const fetchAssessments = async () => {
    setIsLoading(true)
    setError("")

    try {
      let query = supabase
        .from("health_assessments")
        .select("*")
        .eq("user_id", user?.id)
        .order("created_at", { ascending: false })

      if (filterSeverity !== "all") {
        query = query.eq("severity", filterSeverity)
      }

      const { data, error: fetchError } = await query

      if (fetchError) throw fetchError

      setAssessments(data || [])
    } catch (err) {
      setError("Failed to load assessments")
    } finally {
      setIsLoading(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm("Are you sure you want to delete this assessment?")) return

    try {
      const { error } = await supabase
        .from("health_assessments")
        .delete()
        .eq("id", id)

      if (error) throw error
      setAssessments(assessments.filter((a) => a.id !== id))
    } catch (err) {
      setError("Failed to delete assessment")
    }
  }

  const filteredAssessments =
    filterSeverity === "all"
      ? assessments
      : assessments.filter((a) => a.severity === filterSeverity)

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Assessment History</h1>
        <p className="text-gray-600">
          View and manage all your health assessments
        </p>
      </div>

      {/* Controls */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-8">
        <div className="flex gap-2">
          <select
            value={filterSeverity}
            onChange={(e) => {
              setFilterSeverity(e.target.value)
              fetchAssessments()
            }}
            className="px-4 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
          >
            <option value="all">All Severities</option>
            <option value="mild">Mild</option>
            <option value="moderate">Moderate</option>
            <option value="severe">Severe</option>
          </select>
        </div>
        <Link href="/dashboard/assessment">
          <Button className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg">
            New Assessment
          </Button>
        </Link>
      </div>

      {/* Error Message */}
      {error && (
        <Card className="p-4 mb-6 bg-red-50 border border-red-200 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </Card>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        </div>
      )}

      {/* Empty State */}
      {!isLoading && assessments.length === 0 && (
        <Card className="p-12 bg-white border-0 shadow-lg text-center">
          <div className="text-gray-400 text-5xl mb-4">📋</div>
          <h3 className="text-lg font-bold text-gray-900 mb-2">No assessments yet</h3>
          <p className="text-gray-600 mb-6">
            Start your first health assessment to get AI-powered insights
          </p>
          <Link href="/dashboard/assessment">
            <Button className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg">
              Create Assessment
            </Button>
          </Link>
        </Card>
      )}

      {/* Assessments Table */}
      {!isLoading && assessments.length > 0 && (
        <div className="grid gap-4">
          {filteredAssessments.map((assessment) => (
            <Card
              key={assessment.id}
              className="p-6 bg-white border-0 shadow-sm hover:shadow-md transition-shadow"
            >
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <div className="flex items-center gap-3 mb-3">
                    <h3 className="font-bold text-gray-900">
                      {format(new Date(assessment.created_at), "MMM d, yyyy h:mm a")}
                    </h3>
                    <span
                      className={`px-3 py-1 rounded-full text-sm font-medium capitalize ${
                        SEVERITY_COLORS[assessment.severity as keyof typeof SEVERITY_COLORS] ||
                        "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {assessment.severity}
                    </span>
                    <span className="px-3 py-1 rounded-full text-sm font-medium bg-blue-100 text-blue-800 capitalize">
                      {assessment.status.replace("_", " ")}
                    </span>
                  </div>

                  {/* Symptoms */}
                  <div className="mb-3">
                    <p className="text-sm text-gray-600 mb-2">Symptoms:</p>
                    <div className="flex flex-wrap gap-2">
                      {assessment.symptoms.slice(0, 3).map((symptom) => (
                        <span
                          key={symptom}
                          className="text-sm bg-gray-100 text-gray-800 px-3 py-1 rounded-lg"
                        >
                          {symptom}
                        </span>
                      ))}
                      {assessment.symptoms.length > 3 && (
                        <span className="text-sm text-gray-600">
                          +{assessment.symptoms.length - 3} more
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Duration */}
                  <p className="text-sm text-gray-600">
                    Duration: <span className="font-medium text-gray-900">{assessment.duration}</span>
                  </p>
                </div>

                {/* Actions */}
                <div className="flex gap-2 ml-4">
                  <Link href={`/dashboard/assessments/${assessment.id}`}>
                    <Button
                      size="icon"
                      className="bg-blue-100 hover:bg-blue-200 text-blue-700 rounded-lg"
                    >
                      <Eye className="w-4 h-4" />
                    </Button>
                  </Link>
                  <Button
                    onClick={() => handleDelete(assessment.id)}
                    size="icon"
                    className="bg-red-100 hover:bg-red-200 text-red-700 rounded-lg"
                  >
                    <Trash2 className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
