"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { createClient } from "@/utils/supabase/client"
import type { User } from "@supabase/supabase-js"
import { Save, LogOut, AlertCircle, Loader2, Check } from "lucide-react"

interface UserProfile {
  full_name: string
  email: string
  date_of_birth: string
  gender: string
}

export default function SettingsPage() {
  const router = useRouter()
  const [user, setUser] = useState<User | null>(null)
  const supabase = createClient()
  const [profile, setProfile] = useState<UserProfile | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState("")
  const [success, setSuccess] = useState("")

  useEffect(() => {
    supabase.auth.getUser().then(({ data: { user } }) => setUser(user))
  }, [])

  useEffect(() => {
    if (user?.id) fetchProfile()
  }, [user?.id])

  const fetchProfile = async () => {
    setIsLoading(true)
    try {
      const { data, error: fetchError } = await supabase
        .from("users")
        .select("*")
        .eq("id", user?.id)
        .single()

      if (fetchError) throw fetchError
      setProfile(data)
    } catch (err) {
      setError("Failed to load profile")
    } finally {
      setIsLoading(false)
    }
  }

  const handleSave = async () => {
    if (!profile) return

    setIsSaving(true)
    setError("")
    setSuccess("")

    try {
      const { error: updateError } = await supabase
        .from("users")
        .update({
          full_name: profile.full_name,
          date_of_birth: profile.date_of_birth,
          gender: profile.gender,
        })
        .eq("id", user?.id)

      if (updateError) throw updateError
      setSuccess("Profile updated successfully!")
      setTimeout(() => setSuccess(""), 3000)
    } catch (err) {
      setError("Failed to update profile")
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
      </div>
    )
  }

  return (
    <div className="max-w-2xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">Settings</h1>
        <p className="text-gray-600">Manage your account and preferences</p>
      </div>

      {/* Error Message */}
      {error && (
        <Card className="p-4 mb-6 bg-red-50 border border-red-200 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-red-700">{error}</p>
        </Card>
      )}

      {/* Success Message */}
      {success && (
        <Card className="p-4 mb-6 bg-green-50 border border-green-200 flex items-start gap-3">
          <Check className="w-5 h-5 text-green-600 mt-0.5 flex-shrink-0" />
          <p className="text-sm text-green-700">{success}</p>
        </Card>
      )}

      {/* Profile Section */}
      <Card className="p-8 bg-white border-0 shadow-lg mb-6">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">Personal Information</h2>

        {profile && (
          <div className="space-y-6">
            {/* Full Name */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Full Name
              </label>
              <Input
                type="text"
                value={profile.full_name}
                onChange={(e) =>
                  setProfile({ ...profile, full_name: e.target.value })
                }
                disabled={isSaving}
              />
            </div>

            {/* Email (Read-only) */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Email
              </label>
              <Input
                type="email"
                value={profile.email}
                disabled
                className="bg-gray-100 text-gray-600 cursor-not-allowed"
              />
              <p className="text-xs text-gray-600 mt-2">
                Email cannot be changed. Contact support for assistance.
              </p>
            </div>

            {/* Date of Birth */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Date of Birth
              </label>
              <Input
                type="date"
                value={profile.date_of_birth || ""}
                onChange={(e) =>
                  setProfile({ ...profile, date_of_birth: e.target.value })
                }
                disabled={isSaving}
              />
            </div>

            {/* Gender */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-2">
                Gender
              </label>
              <select
                value={profile.gender || ""}
                onChange={(e) =>
                  setProfile({ ...profile, gender: e.target.value })
                }
                disabled={isSaving}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
              >
                <option value="">Select gender</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
                <option value="prefer_not_to_say">Prefer not to say</option>
              </select>
            </div>

            {/* Save Button */}
            <div className="pt-4">
              <Button
                onClick={handleSave}
                disabled={isSaving}
                className="bg-blue-600 hover:bg-blue-700 text-white font-medium px-6 py-2 rounded-lg flex items-center gap-2"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="w-4 h-4" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Account Section */}
      <Card className="p-8 bg-white border-0 shadow-lg">
        <h2 className="text-2xl font-bold text-gray-900 mb-6">Account</h2>

        {/* User ID */}
        <div className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
          <p className="text-sm font-medium text-gray-700 mb-1">User ID</p>
          <p className="text-gray-900 font-mono text-sm break-all">
            {user?.id}
          </p>
        </div>

        {/* Account Created */}
        {profile && (
          <div className="mb-6 p-4 bg-gray-50 rounded-lg border border-gray-200">
            <p className="text-sm font-medium text-gray-700 mb-1">Member Since</p>
            <p className="text-gray-900">
              {new Date().toLocaleDateString("en-US", {
                year: "numeric",
                month: "long",
                day: "numeric",
              })}
            </p>
          </div>
        )}

        {/* Sign Out */}
        <div className="pt-4">
          <Button
            onClick={async () => {
              await supabase.auth.signOut()
              router.push("/auth/signin")
            }}
            className="w-full bg-red-50 hover:bg-red-100 text-red-700 font-medium px-6 py-2 rounded-lg flex items-center justify-center gap-2"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </Button>
        </div>
      </Card>

      {/* Privacy & Data */}
      <Card className="p-8 bg-blue-50 border border-blue-200 rounded-lg mt-6">
        <h3 className="font-bold text-blue-900 mb-2">Your Privacy Matters</h3>
        <p className="text-sm text-blue-800">
          Your health data is encrypted and stored securely. We never share your personal information with third parties without your consent. Learn more about our{" "}
          <span className="font-medium">Privacy Policy</span>.
        </p>
      </Card>
    </div>
  )
}
