"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { AlertCircle, Loader2, ChevronRight, ChevronLeft } from "lucide-react"
import { createClient } from "@/utils/supabase/client"

const STEPS = ["Symptoms", "Details", "Review"] as const
const COMMON_SYMPTOMS = [
  "Fever",
  "Headache",
  "Cough",
  "Sore Throat",
  "Fatigue",
  "Body Aches",
  "Nausea",
  "Dizziness",
  "Shortness of Breath",
  "Chest Pain",
  "Stomach Pain",
  "Diarrhea",
  "Rash",
  "Chills",
]

const SEVERITY_LEVELS = [
  { value: "mild", label: "Mild", color: "bg-green-100 text-green-800" },
  { value: "moderate", label: "Moderate", color: "bg-yellow-100 text-yellow-800" },
  { value: "severe", label: "Severe", color: "bg-red-100 text-red-800" },
]

export default function AssessmentPage() {
  const [user, setUser] = useState<{ id?: string } | null>(null)
  const supabase = createClient()

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user))
  }, [])
  const [currentStep, setCurrentStep] = useState<typeof STEPS[number]>("Symptoms")
  const [selectedSymptoms, setSelectedSymptoms] = useState<string[]>([])
  const [customSymptoms, setCustomSymptoms] = useState("")
  const [duration, setDuration] = useState("")
  const [severity, setSeverity] = useState("")
  const [additionalNotes, setAdditionalNotes] = useState("")
  const [error, setError] = useState("")
  const [aiUnavailable, setAiUnavailable] = useState(false)
  const [isLoading, setIsLoading] = useState(false)

  const stepIndex = STEPS.indexOf(currentStep)

  const handleSymptomToggle = (symptom: string) => {
    setSelectedSymptoms((prev) =>
      prev.includes(symptom)
        ? prev.filter((s) => s !== symptom)
        : [...prev, symptom]
    )
  }

  const handleAddCustomSymptom = () => {
    if (customSymptoms.trim()) {
      handleSymptomToggle(customSymptoms.trim())
      setCustomSymptoms("")
    }
  }

  const handleNext = () => {
    if (currentStep === "Symptoms") {
      if (selectedSymptoms.length === 0) {
        setError("Please select at least one symptom")
        return
      }
      setCurrentStep("Details")
    } else if (currentStep === "Details") {
      if (!duration || !severity) {
        setError("Please fill in all fields")
        return
      }
      setCurrentStep("Review")
    }
    setError("")
  }

  const handlePrevious = () => {
    const previousIndex = Math.max(0, stepIndex - 1)
    setCurrentStep(STEPS[previousIndex])
    setError("")
  }

  const handleSubmit = async () => {
    setError("")
    setIsLoading(true)

    try {
      const { data, error: insertError } = await supabase
        .from("health_assessments")
        .insert({
          user_id: user?.id,
          symptoms: selectedSymptoms,
          duration,
          severity,
          additional_notes: additionalNotes,
          status: "pending_analysis",
        })
        .select()

      if (insertError) {
        setError("Failed to save assessment")
        return
      }

      // Call the AI analysis API
      const response = await fetch("/api/assessments/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          assessmentId: data[0].id,
          userId: user?.id,
          symptoms: selectedSymptoms,
          duration,
          severity,
          notes: additionalNotes,
        }),
      })

      if (!response.ok) {
        const result = await response.json().catch(() => ({}))
        if (response.status === 503 || result.code === "SERVICE_UNAVAILABLE") {
          setAiUnavailable(true)
          setTimeout(() => { window.location.href = "/dashboard/assessments" }, 3000)
          return
        }
        setError(result.error || "Failed to analyze assessment. Please try again.")
        return
      }

      // Reset form and show success
      setSelectedSymptoms([])
      setDuration("")
      setSeverity("")
      setAdditionalNotes("")
      setCurrentStep("Symptoms")

      // Redirect to assessment history
      window.location.href = "/dashboard/assessments"
    } catch (err) {
      setError("An error occurred. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  const progress = ((stepIndex + 1) / STEPS.length) * 100

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Health Assessment</h1>
        <p className="text-gray-600">
          Describe your symptoms and get AI-powered health insights
        </p>
      </div>

      {/* Progress Bar */}
      <Card className="p-6 mb-8 bg-white border-0 shadow-sm">
        <div className="flex justify-between mb-4">
          {STEPS.map((step, index) => (
            <div
              key={step}
              className={`flex flex-col items-center flex-1 ${
                index < STEPS.length - 1 ? "mb-4" : ""
              }`}
            >
              <div
                className={`w-10 h-10 rounded-full flex items-center justify-center font-medium mb-2 transition-colors ${
                  index < stepIndex + 1
                    ? "bg-blue-600 text-white"
                    : "bg-gray-200 text-gray-600"
                }`}
              >
                {index + 1}
              </div>
              <span className="text-sm font-medium text-gray-700 text-center">
                {step}
              </span>
            </div>
          ))}
        </div>
        <div className="w-full bg-gray-200 rounded-full h-2">
          <div
            className="bg-blue-600 h-2 rounded-full transition-all duration-300"
            style={{ width: `${progress}%` }}
          ></div>
        </div>
      </Card>

      {/* Error Message */}
      {error && (
        <Card className="p-4 mb-6 bg-red-50 border border-red-200 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </Card>
      )}

      {/* AI Unavailable Notice */}
      {aiUnavailable && (
        <Card className="p-4 mb-6 bg-amber-50 border border-amber-200 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 mt-0.5 flex-shrink-0" />
          <div>
            <p className="text-sm font-medium text-amber-800">AI analysis is temporarily unavailable</p>
            <p className="text-sm text-amber-700 mt-0.5">
              Your assessment was saved. Redirecting to your assessments — please check back later for results.
            </p>
          </div>
        </Card>
      )}

      {/* Step 1: Symptoms */}
      {currentStep === "Symptoms" && (
        <Card className="p-8 bg-white border-0 shadow-lg">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">
            What symptoms are you experiencing?
          </h2>

          {/* Symptom Grid */}
          <div className="grid grid-cols-2 md:grid-cols-3 gap-3 mb-6">
            {COMMON_SYMPTOMS.map((symptom) => (
              <button
                key={symptom}
                onClick={() => handleSymptomToggle(symptom)}
                className={`p-3 rounded-lg font-medium transition-all border-2 ${
                  selectedSymptoms.includes(symptom)
                    ? "border-blue-600 bg-blue-50 text-blue-700"
                    : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                }`}
              >
                {symptom}
              </button>
            ))}
          </div>

          {/* Custom Symptom */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Other symptoms
            </label>
            <div className="flex gap-2">
              <Input
                placeholder="Type and add custom symptom"
                value={customSymptoms}
                onChange={(e) => setCustomSymptoms(e.target.value)}
                onKeyPress={(e) => {
                  if (e.key === "Enter") {
                    handleAddCustomSymptom()
                  }
                }}
              />
              <Button
                onClick={handleAddCustomSymptom}
                className="bg-gray-200 text-gray-900 hover:bg-gray-300 px-4 rounded-lg"
              >
                Add
              </Button>
            </div>
          </div>

          {/* Selected Custom Symptoms */}
          {selectedSymptoms.some((s) => !COMMON_SYMPTOMS.includes(s)) && (
            <div className="mb-6">
              <p className="text-sm font-medium text-gray-700 mb-2">Custom symptoms:</p>
              <div className="flex flex-wrap gap-2">
                {selectedSymptoms
                  .filter((s) => !COMMON_SYMPTOMS.includes(s))
                  .map((symptom) => (
                    <div
                      key={symptom}
                      className="bg-blue-50 text-blue-700 px-3 py-1 rounded-lg text-sm font-medium flex items-center gap-2"
                    >
                      {symptom}
                      <button
                        onClick={() => handleSymptomToggle(symptom)}
                        className="text-blue-600 hover:text-blue-800"
                      >
                        ×
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Navigation */}
          <div className="flex justify-end gap-3 mt-8">
            <Button
              onClick={handleNext}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg flex items-center gap-2"
            >
              Next
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* Step 2: Details */}
      {currentStep === "Details" && (
        <Card className="p-8 bg-white border-0 shadow-lg">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">
            Tell us more details
          </h2>

          {/* Duration */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              How long have you had these symptoms?
            </label>
            <select
              value={duration}
              onChange={(e) => setDuration(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
            >
              <option value="">Select duration</option>
              <option value="less_than_24h">Less than 24 hours</option>
              <option value="1_to_3_days">1 to 3 days</option>
              <option value="3_to_7_days">3 to 7 days</option>
              <option value="1_to_2_weeks">1 to 2 weeks</option>
              <option value="more_than_2_weeks">More than 2 weeks</option>
            </select>
          </div>

          {/* Severity */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-3">
              How severe are your symptoms?
            </label>
            <div className="space-y-2">
              {SEVERITY_LEVELS.map((level) => (
                <button
                  key={level.value}
                  onClick={() => setSeverity(level.value)}
                  className={`w-full p-4 rounded-lg border-2 font-medium transition-all text-left ${
                    severity === level.value
                      ? "border-blue-600 bg-blue-50"
                      : "border-gray-200 bg-white hover:border-gray-300"
                  }`}
                >
                  <div className={`inline-block px-3 py-1 rounded-lg ${level.color} text-sm font-medium mb-2`}>
                    {level.label}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Additional Notes */}
          <div className="mb-6">
            <label className="block text-sm font-medium text-gray-700 mb-2">
              Any additional information? (Optional)
            </label>
            <textarea
              placeholder="Any other details that might help..."
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              rows={4}
            />
          </div>

          {/* Navigation */}
          <div className="flex justify-between gap-3 mt-8">
            <Button
              onClick={handlePrevious}
              className="bg-gray-200 hover:bg-gray-300 text-gray-900 font-medium px-6 py-2 rounded-lg flex items-center gap-2"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </Button>
            <Button
              onClick={handleNext}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg flex items-center gap-2"
            >
              Review
              <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </Card>
      )}

      {/* Step 3: Review */}
      {currentStep === "Review" && (
        <Card className="p-8 bg-white border-0 shadow-lg">
          <h2 className="text-2xl font-bold text-gray-900 mb-6">Review your assessment</h2>

          {/* Summary Cards */}
          <div className="space-y-4 mb-8">
            {/* Symptoms Card */}
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
              <h3 className="font-bold text-gray-900 mb-3">Symptoms</h3>
              <div className="flex flex-wrap gap-2">
                {selectedSymptoms.map((symptom) => (
                  <span
                    key={symptom}
                    className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-sm font-medium"
                  >
                    {symptom}
                  </span>
                ))}
              </div>
            </div>

            {/* Details Card */}
            <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
              <h3 className="font-bold text-gray-900 mb-3">Details</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span className="text-gray-600">Duration:</span>
                  <span className="font-medium text-gray-900">{duration}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-600">Severity:</span>
                  <span className="font-medium text-gray-900 capitalize">{severity}</span>
                </div>
              </div>
            </div>

            {/* Notes Card */}
            {additionalNotes && (
              <div className="p-4 bg-gray-50 rounded-lg border border-gray-200">
                <h3 className="font-bold text-gray-900 mb-2">Additional Notes</h3>
                <p className="text-gray-700 text-sm">{additionalNotes}</p>
              </div>
            )}
          </div>

          {/* Info Message */}
          <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg mb-8">
            <p className="text-sm text-blue-800">
              <span className="font-medium">Note:</span> Our AI will analyze your symptoms and provide insights. This is not a medical diagnosis. Please consult a healthcare professional for proper medical advice.
            </p>
          </div>

          {/* Navigation */}
          <div className="flex justify-between gap-3">
            <Button
              onClick={handlePrevious}
              className="bg-gray-200 hover:bg-gray-300 text-gray-900 font-medium px-6 py-2 rounded-lg flex items-center gap-2"
            >
              <ChevronLeft className="w-4 h-4" />
              Back
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={isLoading}
              className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg flex items-center gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Analyzing...
                </>
              ) : (
                <>
                  Submit & Analyze
                  <ChevronRight className="w-4 h-4" />
                </>
              )}
            </Button>
          </div>
        </Card>
      )}
    </div>
  )
}
