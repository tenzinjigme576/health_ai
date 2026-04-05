"use client"

import { useEffect, useState } from "react"
import { useParams, useRouter } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { createClient } from "@/utils/supabase/client"
import {
  AlertCircle,
  Loader2,
  ArrowLeft,
  ShieldAlert,
  ShieldCheck,
  ShieldQuestion,
  CheckCircle,
  Clock,
} from "lucide-react"
import Link from "next/link"
import { format } from "date-fns"

interface Analysis {
  riskLevel: "low" | "moderate" | "high"
  potentialConditions: Array<{
    condition: string
    likelihood: "Low" | "Moderate" | "High"
    description: string
  }>
  recommendations: string[]
  whenToSeeDoctor: string
  disclaimer: string
}

interface Assessment {
  id: string
  created_at: string
  symptoms: string[]
  duration: string
  severity: string
  additional_notes: string | null
  status: string
  ai_analysis: string | object | null
}

const RISK_CONFIG = {
  high:     { icon: ShieldAlert,    color: "text-red-600",    bg: "bg-red-50 border-red-200",    label: "High Risk" },
  moderate: { icon: ShieldQuestion, color: "text-amber-600",  bg: "bg-amber-50 border-amber-200", label: "Moderate Risk" },
  low:      { icon: ShieldCheck,    color: "text-green-600",  bg: "bg-green-50 border-green-200", label: "Low Risk" },
}

const LIKELIHOOD_COLORS = {
  High:     "bg-red-100 text-red-800",
  Moderate: "bg-amber-100 text-amber-800",
  Low:      "bg-green-100 text-green-800",
}

const SEVERITY_COLORS = {
  mild:     "bg-green-100 text-green-800",
  moderate: "bg-amber-100 text-amber-800",
  severe:   "bg-red-100 text-red-800",
}

export default function AssessmentReportPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const supabase = createClient()

  const [assessment, setAssessment] = useState<Assessment | null>(null)
  const [analysis, setAnalysis] = useState<Analysis | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) { router.push("/login"); return }

      const { data, error: fetchError } = await supabase
        .from("health_assessments")
        .select("*")
        .eq("id", id)
        .eq("user_id", user.id)
        .single()

      if (fetchError || !data) {
        setError("Assessment not found.")
        setIsLoading(false)
        return
      }

      setAssessment(data)

      if (data.ai_analysis) {
        try {
          const parsed = typeof data.ai_analysis === "string"
            ? JSON.parse(data.ai_analysis)
            : data.ai_analysis
          setAnalysis(parsed)
        } catch {
          setError("Could not parse AI analysis.")
        }
      }

      setIsLoading(false)
    }
    load()
  }, [id])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    )
  }

  if (error || !assessment) {
    return (
      <div className="max-w-2xl mx-auto">
        <Card className="p-6 bg-red-50 border border-red-200 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-700">{error || "Assessment not found."}</p>
        </Card>
        <Link href="/dashboard/assessments" className="mt-4 inline-block">
          <Button className="bg-gray-200 hover:bg-gray-300 text-gray-900 font-medium px-4 py-2 rounded-lg flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" /> Back to History
          </Button>
        </Link>
      </div>
    )
  }

  const riskCfg = analysis ? RISK_CONFIG[analysis.riskLevel] ?? RISK_CONFIG.moderate : null
  const isPending = assessment.status !== "completed"

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Back + header */}
      <div className="flex items-center gap-4">
        <Link href="/dashboard/assessments">
          <Button className="bg-gray-100 hover:bg-gray-200 text-gray-700 font-medium px-4 py-2 rounded-lg flex items-center gap-2">
            <ArrowLeft className="w-4 h-4" /> Back
          </Button>
        </Link>
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Assessment Report</h1>
          <p className="text-sm text-gray-500">{format(new Date(assessment.created_at), "MMMM d, yyyy 'at' h:mm a")}</p>
        </div>
      </div>

      {/* Metadata card */}
      <Card className="p-6 bg-white border-0 shadow-sm">
        <div className="flex flex-wrap gap-2 mb-4">
          <span className={`px-3 py-1 rounded-full text-sm font-medium capitalize ${SEVERITY_COLORS[assessment.severity as keyof typeof SEVERITY_COLORS] ?? "bg-gray-100 text-gray-800"}`}>
            {assessment.severity} severity
          </span>
          <span className={`px-3 py-1 rounded-full text-sm font-medium flex items-center gap-1.5 ${isPending ? "bg-amber-100 text-amber-800" : "bg-blue-100 text-blue-800"}`}>
            {isPending ? <Clock className="w-3.5 h-3.5" /> : <CheckCircle className="w-3.5 h-3.5" />}
            {assessment.status.replace(/_/g, " ")}
          </span>
        </div>

        <div className="mb-4">
          <p className="text-sm font-medium text-gray-700 mb-2">Symptoms</p>
          <div className="flex flex-wrap gap-2">
            {assessment.symptoms.map((s) => (
              <span key={s} className="bg-blue-50 text-blue-800 px-3 py-1 rounded-full text-sm font-medium">{s}</span>
            ))}
          </div>
        </div>

        <div className="flex gap-6 text-sm text-gray-600">
          <span>Duration: <span className="font-medium text-gray-900">{assessment.duration?.replace(/_/g, " ")}</span></span>
        </div>

        {assessment.additional_notes && (
          <div className="mt-4 pt-4 border-t border-gray-100">
            <p className="text-sm font-medium text-gray-700 mb-1">Notes</p>
            <p className="text-sm text-gray-600">{assessment.additional_notes}</p>
          </div>
        )}
      </Card>

      {/* Pending state */}
      {isPending && (
        <Card className="p-6 bg-amber-50 border border-amber-200 flex items-start gap-3">
          <Clock className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
          <div>
            <p className="font-medium text-amber-800">Analysis pending</p>
            <p className="text-sm text-amber-700 mt-0.5">AI analysis is still in progress. Check back shortly.</p>
          </div>
        </Card>
      )}

      {/* AI Report */}
      {analysis && riskCfg && (
        <>
          {/* Risk level */}
          <Card className={`p-6 border ${riskCfg.bg} border-0 shadow-sm`}>
            <div className="flex items-center gap-3">
              <riskCfg.icon className={`w-8 h-8 ${riskCfg.color}`} />
              <div>
                <p className="text-sm font-medium text-gray-600">Overall Risk Level</p>
                <p className={`text-2xl font-bold ${riskCfg.color}`}>{riskCfg.label}</p>
              </div>
            </div>
          </Card>

          {/* Potential conditions */}
          <Card className="p-6 bg-white border-0 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Potential Conditions</h2>
            <div className="space-y-4">
              {analysis.potentialConditions.map((c, i) => (
                <div key={i} className="flex items-start gap-4 p-4 bg-gray-50 rounded-lg">
                  <span className="text-lg font-bold text-gray-400 w-6 shrink-0">{i + 1}</span>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 mb-1 flex-wrap">
                      <h3 className="font-semibold text-gray-900">{c.condition}</h3>
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${LIKELIHOOD_COLORS[c.likelihood] ?? "bg-gray-100 text-gray-800"}`}>
                        {c.likelihood} likelihood
                      </span>
                    </div>
                    <p className="text-sm text-gray-600">{c.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </Card>

          {/* Recommendations */}
          <Card className="p-6 bg-white border-0 shadow-sm">
            <h2 className="text-lg font-bold text-gray-900 mb-4">Recommendations</h2>
            <ul className="space-y-3">
              {analysis.recommendations.map((r, i) => (
                <li key={i} className="flex items-start gap-3">
                  <CheckCircle className="w-5 h-5 text-green-500 mt-0.5 shrink-0" />
                  <p className="text-sm text-gray-700">{r}</p>
                </li>
              ))}
            </ul>
          </Card>

          {/* When to see a doctor */}
          <Card className="p-6 bg-red-50 border border-red-100 shadow-sm">
            <div className="flex items-start gap-3">
              <ShieldAlert className="w-5 h-5 text-red-600 mt-0.5 shrink-0" />
              <div>
                <h2 className="text-base font-bold text-red-900 mb-1">When to See a Doctor</h2>
                <p className="text-sm text-red-800">{analysis.whenToSeeDoctor}</p>
              </div>
            </div>
          </Card>

          {/* Disclaimer */}
          <Card className="p-4 bg-gray-50 border-0 shadow-sm">
            <p className="text-xs text-gray-500">{analysis.disclaimer}</p>
          </Card>
        </>
      )}
    </div>
  )
}
