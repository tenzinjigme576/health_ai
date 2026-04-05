"use client"

import { useEffect, useState } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createClient } from "@/utils/supabase/client"
import type { User } from "@supabase/supabase-js"
import {
  Plus,
  Trash2,
  Loader2,
  AlertCircle,
  Heart,
  Pill,
  Calendar,
  Thermometer,
  X,
  Activity,
} from "lucide-react"
import { format } from "date-fns"

interface HealthRecord {
  id: string
  created_at: string
  category: "vital" | "lab" | "medication" | "appointment"
  data: Record<string, any>
}

interface LifestyleFactors {
  smoking: string
  alcohol: string
  activities: string[]
}

const PRESET_ACTIVITIES = [
  "Scuba Diving",
  "Rock Climbing",
  "Motorcycling",
  "Skydiving",
  "Boxing / Martial Arts",
  "Hunting",
  "Extreme Skiing",
  "Mountain Biking",
  "Weightlifting",
  "Marathon Running",
  "Swimming",
  "Cycling",
]

const CATEGORIES = [
  { value: "vital", label: "Vitals", icon: Heart },
  { value: "lab", label: "Lab Results", icon: Thermometer },
  { value: "medication", label: "Medications", icon: Pill },
  { value: "appointment", label: "Appointments", icon: Calendar },
]

export default function HealthRecordsPage() {
  const [user, setUser] = useState<User | null>(null)
  const supabase = createClient()
  const [records, setRecords] = useState<HealthRecord[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState("")
  const [showAddModal, setShowAddModal] = useState(false)
  const [selectedCategory, setSelectedCategory] = useState<"vital" | "lab" | "medication" | "appointment">("vital")
  const [formData, setFormData] = useState<Record<string, any>>({})

  // Lifestyle state
  const [lifestyle, setLifestyle] = useState<LifestyleFactors>({ smoking: "never", alcohol: "never", activities: [] })
  const [isSavingLifestyle, setIsSavingLifestyle] = useState(false)
  const [lifestyleSaved, setLifestyleSaved] = useState(false)
  const [customActivity, setCustomActivity] = useState("")

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user))
  }, [])

  useEffect(() => {
    if (user?.id) {
      fetchRecords()
      fetchLifestyle()
    }
  }, [user?.id])

  const fetchRecords = async () => {
    setIsLoading(true)
    setError("")

    try {
      const { data, error: fetchError } = await supabase
        .from("health_records")
        .select("*")
        .eq("user_id", user?.id)
        .order("created_at", { ascending: false })

      if (fetchError) throw fetchError
      setRecords(data || [])
    } catch (err) {
      setError("Failed to load health records")
    } finally {
      setIsLoading(false)
    }
  }

  const handleAddRecord = async () => {
    if (!Object.values(formData).some((v) => v)) {
      setError("Please fill in at least one field")
      return
    }

    try {
      const { error: insertError } = await supabase
        .from("health_records")
        .insert({
          user_id: user?.id,
          category: selectedCategory,
          data: formData,
        })

      if (insertError) throw insertError

      setFormData({})
      setShowAddModal(false)
      fetchRecords()
    } catch (err) {
      setError("Failed to add record")
    }
  }

  const handleDeleteRecord = async (id: string) => {
    if (!confirm("Are you sure you want to delete this record?")) return

    try {
      const { error } = await supabase
        .from("health_records")
        .delete()
        .eq("id", id)

      if (error) throw error
      setRecords(records.filter((r) => r.id !== id))
    } catch (err) {
      setError("Failed to delete record")
    }
  }

  const fetchLifestyle = async () => {
    try {
      const { data } = await supabase
        .from("lifestyle_factors")
        .select("smoking, alcohol, activities")
        .eq("user_id", user?.id)
        .maybeSingle()
      if (data) setLifestyle(data)
    } catch {}
  }

  const handleSaveLifestyle = async () => {
    setIsSavingLifestyle(true)
    try {
      const { data: existing } = await supabase
        .from("lifestyle_factors")
        .select("id")
        .eq("user_id", user?.id)
        .maybeSingle()
      if (existing) {
        await supabase.from("lifestyle_factors").update(lifestyle).eq("user_id", user?.id)
      } else {
        await supabase.from("lifestyle_factors").insert({ user_id: user?.id, ...lifestyle })
      }
      setLifestyleSaved(true)
      setTimeout(() => setLifestyleSaved(false), 2500)
    } catch {
      setError("Failed to save lifestyle profile")
    } finally {
      setIsSavingLifestyle(false)
    }
  }

  const toggleActivity = (activity: string) => {
    setLifestyle((prev) => ({
      ...prev,
      activities: prev.activities.includes(activity)
        ? prev.activities.filter((a) => a !== activity)
        : [...prev.activities, activity],
    }))
  }

  const addCustomActivity = () => {
    const val = customActivity.trim()
    if (val && !lifestyle.activities.includes(val)) {
      setLifestyle((prev) => ({ ...prev, activities: [...prev.activities, val] }))
    }
    setCustomActivity("")
  }

  const getFormFields = () => {
    switch (selectedCategory) {
      case "vital":
        return [
          { key: "bloodPressure", label: "Blood Pressure (mmHg)", placeholder: "120/80" },
          { key: "heartRate", label: "Heart Rate (bpm)", placeholder: "72" },
          { key: "weight", label: "Weight (lbs)", placeholder: "180" },
          { key: "temperature", label: "Temperature (°F)", placeholder: "98.6" },
        ]
      case "lab":
        return [
          { key: "testName", label: "Test Name", placeholder: "Blood Test" },
          { key: "testValue", label: "Result Value", placeholder: "120" },
          { key: "testUnit", label: "Unit", placeholder: "mg/dL" },
        ]
      case "medication":
        return [
          { key: "medicationName", label: "Medication Name", placeholder: "Aspirin" },
          { key: "dosage", label: "Dosage", placeholder: "500mg" },
          { key: "frequency", label: "Frequency", placeholder: "Once daily" },
          { key: "reason", label: "Reason", placeholder: "Pain relief" },
        ]
      case "appointment":
        return [
          { key: "doctor", label: "Doctor/Provider", placeholder: "Dr. Smith" },
          { key: "specialty", label: "Specialty", placeholder: "Cardiologist" },
          { key: "date", label: "Appointment Date", type: "date" },
          { key: "notes", label: "Notes", placeholder: "Follow-up appointment" },
        ]
      default:
        return []
    }
  }

  const groupedRecords: Record<string, HealthRecord[]> = {}
  records.forEach((record) => {
    const date = format(new Date(record.created_at), "yyyy-MM-dd")
    if (!groupedRecords[date]) {
      groupedRecords[date] = []
    }
    groupedRecords[date].push(record)
  })

  return (
    <div className="max-w-6xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Health Records</h1>
        <p className="text-gray-600">
          Manage vitals, lab results, medications, and appointments
        </p>
      </div>

      {/* Add Button */}
      <div className="mb-8">
        <Button
          onClick={() => setShowAddModal(true)}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg flex items-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Add Record
        </Button>
      </div>

      {/* Error Message */}
      {error && (
        <Card className="p-4 mb-6 bg-red-50 border border-red-200 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </Card>
      )}

      {/* Add Record Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
          <Card className="w-full max-w-md bg-white border-0 shadow-xl">
            <div className="flex justify-between items-center p-6 border-b border-gray-200">
              <h2 className="text-xl font-bold text-gray-900">Add Health Record</h2>
              <button
                onClick={() => {
                  setShowAddModal(false)
                  setFormData({})
                }}
                className="text-gray-600 hover:text-gray-900"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              {/* Category Selection */}
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-3">
                  Record Type
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {CATEGORIES.map((cat) => {
                    const Icon = cat.icon
                    return (
                      <button
                        key={cat.value}
                        onClick={() => {
                          setSelectedCategory(cat.value as any)
                          setFormData({})
                        }}
                        className={`p-3 rounded-lg border-2 font-medium transition-all flex items-center justify-center gap-2 ${
                          selectedCategory === cat.value
                            ? "border-blue-600 bg-blue-50 text-blue-700"
                            : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                        <span className="hidden sm:inline">{cat.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              {/* Dynamic Form Fields */}
              {getFormFields().map((field) => (
                <div key={field.key}>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {field.label}
                  </label>
                  {field.key === "notes" ? (
                    <textarea
                      placeholder={field.placeholder}
                      value={formData[field.key] || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, [field.key]: e.target.value })
                      }
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                      rows={3}
                    />
                  ) : (
                    <Input
                      type={field.type || "text"}
                      placeholder={field.placeholder}
                      value={formData[field.key] || ""}
                      onChange={(e) =>
                        setFormData({ ...formData, [field.key]: e.target.value })
                      }
                    />
                  )}
                </div>
              ))}

              {/* Actions */}
              <div className="flex gap-3 pt-4">
                <Button
                  onClick={() => {
                    setShowAddModal(false)
                    setFormData({})
                  }}
                  className="flex-1 bg-gray-200 hover:bg-gray-300 text-gray-900 font-medium py-2 rounded-lg"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleAddRecord}
                  className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-medium py-2 rounded-lg"
                >
                  Add Record
                </Button>
              </div>
            </div>
          </Card>
        </div>
      )}

      {/* Loading State */}
      {isLoading && (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
        </div>
      )}

      {/* Empty State */}
      {!isLoading && records.length === 0 && (
        <Card className="p-12 bg-white border-0 shadow-lg text-center">
          <div className="text-gray-400 text-5xl mb-4">📋</div>
          <h3 className="text-lg font-bold text-gray-900 mb-2">No records yet</h3>
          <p className="text-gray-600 mb-6">
            Start tracking your health with your first record
          </p>
          <Button
            onClick={() => setShowAddModal(true)}
            className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg"
          >
            Add Record
          </Button>
        </Card>
      )}

      {/* Lifestyle Profile */}
      <Card className="p-6 bg-white border-0 shadow-lg mb-8">
        <div className="flex items-center gap-2 mb-1">
          <Activity className="w-5 h-5 text-blue-600" />
          <h2 className="text-xl font-bold text-gray-900">Lifestyle Profile</h2>
        </div>
        <p className="text-sm text-gray-500 mb-6">
          Helps the AI give more accurate insights during health assessments.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Smoking</label>
            <select
              value={lifestyle.smoking}
              onChange={(e) => setLifestyle({ ...lifestyle, smoking: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-sm"
            >
              <option value="never">Never smoked</option>
              <option value="former">Former smoker</option>
              <option value="occasional">Occasional (social)</option>
              <option value="daily">Daily smoker</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">Alcohol Consumption</label>
            <select
              value={lifestyle.alcohol}
              onChange={(e) => setLifestyle({ ...lifestyle, alcohol: e.target.value })}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-sm"
            >
              <option value="never">None</option>
              <option value="occasional">Occasional (few times a year)</option>
              <option value="social">Social (weekends)</option>
              <option value="regular">Regular (few times a week)</option>
              <option value="heavy">Heavy (daily)</option>
            </select>
          </div>
        </div>

        <div className="mb-6">
          <label className="block text-sm font-medium text-gray-700 mb-3">
            High-risk or notable hobbies / activities
          </label>
          <div className="flex flex-wrap gap-2 mb-3">
            {PRESET_ACTIVITIES.map((activity) => (
              <button
                key={activity}
                onClick={() => toggleActivity(activity)}
                className={`px-3 py-1.5 rounded-full text-sm font-medium border transition-all ${
                  lifestyle.activities.includes(activity)
                    ? "bg-blue-600 border-blue-600 text-white"
                    : "bg-white border-gray-300 text-gray-600 hover:border-gray-400"
                }`}
              >
                {activity}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input
              placeholder="Add custom activity..."
              value={customActivity}
              onChange={(e) => setCustomActivity(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addCustomActivity() } }}
              className="max-w-xs"
            />
            <Button
              onClick={addCustomActivity}
              className="bg-gray-100 hover:bg-gray-200 text-gray-800 text-sm px-4 rounded-lg"
            >
              Add
            </Button>
          </div>
          {lifestyle.activities.filter((a) => !PRESET_ACTIVITIES.includes(a)).length > 0 && (
            <div className="flex flex-wrap gap-2 mt-3">
              {lifestyle.activities
                .filter((a) => !PRESET_ACTIVITIES.includes(a))
                .map((a) => (
                  <span key={a} className="flex items-center gap-1 px-3 py-1.5 bg-blue-600 text-white rounded-full text-sm font-medium">
                    {a}
                    <button onClick={() => toggleActivity(a)} className="ml-1 hover:text-blue-200">
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
            </div>
          )}
        </div>

        <Button
          onClick={handleSaveLifestyle}
          disabled={isSavingLifestyle}
          className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg"
        >
          {isSavingLifestyle ? <Loader2 className="w-4 h-4 animate-spin" /> : lifestyleSaved ? "Saved ✓" : "Save Lifestyle Profile"}
        </Button>
      </Card>

      {/* Records Timeline */}
      {!isLoading && records.length > 0 && (
        <div className="space-y-6">
          {Object.entries(groupedRecords).map(([date, dateRecords]) => (
            <div key={date}>
              <h3 className="text-sm font-bold text-gray-900 mb-3">
                {format(new Date(date), "MMMM d, yyyy")}
              </h3>
              <div className="space-y-3">
                {dateRecords.map((record) => {
                  const category = CATEGORIES.find((c) => c.value === record.category)
                  const Icon = category?.icon || Heart
                  return (
                    <Card
                      key={record.id}
                      className="p-4 bg-white border-0 shadow-sm hover:shadow-md transition-shadow"
                    >
                      <div className="flex items-start justify-between">
                        <div className="flex items-start gap-4 flex-1">
                          <div className="p-3 bg-blue-100 rounded-lg">
                            <Icon className="w-5 h-5 text-blue-600" />
                          </div>
                          <div className="flex-1">
                            <h4 className="font-bold text-gray-900 capitalize mb-2">
                              {record.category.replace("_", " ")}
                            </h4>
                            <div className="text-sm text-gray-600 space-y-1">
                              {Object.entries(record.data).map(([key, value]) => (
                                <div key={key} className="flex justify-between">
                                  <span className="text-gray-600">
                                    {key.replace(/([A-Z])/g, " $1").toLowerCase()}:
                                  </span>
                                  <span className="font-medium text-gray-900">
                                    {String(value)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </div>
                        </div>
                        <Button
                          onClick={() => handleDeleteRecord(record.id)}
                          size="icon"
                          className="bg-red-100 hover:bg-red-200 text-red-700 rounded-lg flex-shrink-0"
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </Card>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
