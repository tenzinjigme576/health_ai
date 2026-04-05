"use client"

import { useEffect, useState } from "react"
import { useParams } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { createClient } from "@/utils/supabase/client"
import {
  AlertCircle,
  ArrowLeft,
  Download,
  Loader2,
  AlertTriangle,
  CheckCircle,
  TrendingUp,
} from "lucide-react"
import Link from "next/link"
import { format } from "date-fns"

interface Assessment {
  id: string
  created_at: string
  symptoms: string[]
  duration: string
  severity: string
  additional_notes: string
  ai_analysis: {
    riskLevel: "low" | "moderate" | "high"
    potentialConditions: Array<{
      condition: string
      likelihood: string
      description: string
    }>
    recommendations: string[]
    whenToSeeDoctor: string
    disclaimer: string
  } | null
  status: string
}

const RISK_COLORS = {
  low: "bg-green-50 border-green-200 text-green-800",
  moderate: "bg-yellow-50 border-yellow-200 text-yellow-800",
  high: "bg-red-50 border-red-200 text-red-800",
}

const RISK_ICONS = {
  low: <CheckCircle className="w-6 h-6 text-green-600" />,
  moderate: <AlertTriangle className="w-6 h-6 text-yellow-600" />,
  high: <AlertCircle className="w-6 h-6 text-red-600" />,
}

export default function AssessmentDetailPage() {
  const params = useParams()
  const assessmentId = params.id as string
  const [assessment, setAssessment] = useState<Assessment | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    fetchAssessment()
  }, [assessmentId])

  const fetchAssessment = async () => {
    setIsLoading(true)
    setError("")

    try {
      const supabase = createClient()
      const { data, error: fetchError } = await supabase
        .from("health_assessments")
        .select("*")
        .eq("id", assessmentId)
        .single()

      if (fetchError) throw fetchError
      // ai_analysis may be stored as a JSON string — parse it if needed
      if (data?.ai_analysis && typeof data.ai_analysis === "string") {
        try { data.ai_analysis = JSON.parse(data.ai_analysis) } catch {}
      }
      setAssessment(data)
    } catch (err) {
      setError("Failed to load assessment")
    } finally {
      setIsLoading(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    )
  }

  if (error || !assessment) {
    return (
      <div className="max-w-4xl mx-auto">
        <Link href="/dashboard/assessments" className="mb-6 flex items-center gap-2 text-blue-600 hover:text-blue-700">
          <ArrowLeft className="w-4 h-4" />
          Back to Assessments
        </Link>
        <Card className="p-6 bg-red-50 border border-red-200">
          <AlertCircle className="w-6 h-6 text-red-600 mb-2" />
          <p className="text-red-700">{error || "Assessment not found"}</p>
        </Card>
      </div>
    )
  }

  const analysis = assessment.ai_analysis

  return (
    <div className="max-w-4xl mx-auto">
      {/* Header */}
      <Link href="/dashboard/assessments" className="mb-6 flex items-center gap-2 text-blue-600 hover:text-blue-700">
        <ArrowLeft className="w-4 h-4" />
        Back to Assessments
      </Link>

      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Health Assessment</h1>
        <p className="text-gray-600">
          {format(new Date(assessment.created_at), "MMMM d, yyyy h:mm a")}
        </p>
      </div>

      {/* Assessment Summary */}
      <Card className="p-6 bg-white border-0 shadow-lg mb-8">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">Assessment Summary</h2>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {/* Symptoms */}
          <div>
            <p className="text-sm font-medium text-gray-600 mb-3">Symptoms</p>
            <div className="flex flex-wrap gap-2">
              {assessment.symptoms.map((symptom) => (
                <span
                  key={symptom}
                  className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm font-medium"
                >
                  {symptom}
                </span>
              ))}
            </div>
          </div>

          {/* Duration */}
          <div>
            <p className="text-sm font-medium text-gray-600 mb-2">Duration</p>
            <p className="text-lg font-semibold text-gray-900">
              {assessment.duration.replace(/_/g, " ")}
            </p>
          </div>

          {/* Severity */}
          <div>
            <p className="text-sm font-medium text-gray-600 mb-2">Severity</p>
            <span className={`inline-block px-4 py-2 rounded-lg font-bold capitalize ${
              assessment.severity === "mild"
                ? "bg-green-100 text-green-800"
                : assessment.severity === "moderate"
                ? "bg-yellow-100 text-yellow-800"
                : "bg-red-100 text-red-800"
            }`}>
              {assessment.severity}
            </span>
          </div>
        </div>

        {assessment.additional_notes && (
          <div className="mt-6 pt-6 border-t border-gray-200">
            <p className="text-sm font-medium text-gray-600 mb-2">Additional Notes</p>
            <p className="text-gray-700">{assessment.additional_notes}</p>
          </div>
        )}
      </Card>

      {/* AI Analysis */}
      {assessment.status === "completed" && analysis ? (
        <>
          {/* Risk Level */}
          <Card className={`p-8 border-2 mb-8 ${RISK_COLORS[analysis.riskLevel]}`}>
            <div className="flex items-start gap-4">
              {RISK_ICONS[analysis.riskLevel]}
              <div className="flex-1">
                <h2 className="text-2xl font-bold capitalize mb-2">
                  {analysis.riskLevel} Risk
                </h2>
                <p className="text-sm opacity-90">
                  Based on your symptoms and their characteristics
                </p>
              </div>
            </div>
          </Card>

          {/* Potential Conditions */}
          <Card className="p-8 bg-white border-0 shadow-lg mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-6 flex items-center gap-2">
              <TrendingUp className="w-6 h-6" />
              Potential Conditions
            </h2>
            <div className="space-y-4">
              {analysis.potentialConditions.map((condition, index) => (
                <div key={index} className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                  <div className="flex items-start justify-between mb-2">
                    <h3 className="font-bold text-gray-900">{condition.condition}</h3>
                    <span className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm font-medium">
                      {condition.likelihood}
                    </span>
                  </div>
                  <p className="text-gray-700 text-sm">{condition.description}</p>
                </div>
              ))}
            </div>
          </Card>

          {/* Recommendations */}
          <Card className="p-8 bg-white border-0 shadow-lg mb-8">
            <h2 className="text-2xl font-bold text-gray-900 mb-6">Recommendations</h2>
            <ul className="space-y-3">
              {analysis.recommendations.map((rec, index) => (
                <li key={index} className="flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
                  <span className="text-gray-700">{rec}</span>
                </li>
              ))}
            </ul>
          </Card>

          {/* When to See Doctor */}
          <Card className="p-8 bg-blue-50 border border-blue-200 shadow-lg mb-8">
            <h2 className="text-2xl font-bold text-blue-900 mb-4 flex items-center gap-2">
              <AlertCircle className="w-6 h-6" />
              When to See a Doctor
            </h2>
            <p className="text-blue-800">{analysis.whenToSeeDoctor}</p>
          </Card>

          {/* Disclaimer */}
          <Card className="p-6 bg-gray-100 border border-gray-300 rounded-lg">
            <p className="text-sm text-gray-800 font-medium">
              ⚠️ <span className="font-bold">Important Disclaimer:</span> {analysis.disclaimer}
            </p>
          </Card>
        </>
      ) : assessment.status === "pending_analysis" ? (
        <Card className="p-12 bg-blue-50 border border-blue-200 text-center">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-4" />
          <h3 className="text-lg font-bold text-blue-900 mb-2">Analysis in Progress</h3>
          <p className="text-blue-800">
            Our AI is analyzing your symptoms. Please refresh the page in a moment.
          </p>
        </Card>
      ) : null}
    </div>
  )
}
