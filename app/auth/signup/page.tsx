"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { AlertCircle, Loader2, Check } from "lucide-react"
import { createClient } from "@/utils/supabase/client"

const STEPS = ["Account", "Profile"] as const

export default function SignUp() {
  const router = useRouter()
  const [currentStep, setCurrentStep] = useState<typeof STEPS[number]>("Account")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [fullName, setFullName] = useState("")
  const [dateOfBirth, setDateOfBirth] = useState("")
  const [gender, setGender] = useState("")
  const [error, setError] = useState("")
  const [isLoading, setIsLoading] = useState(false)

  const handleAccountSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (!email || !password || !confirmPassword) {
      setError("All fields are required")
      return
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match")
      return
    }
    if (password.length < 8) {
      setError("Password must be at least 8 characters")
      return
    }

    setCurrentStep("Profile")
  }

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    if (!fullName) {
      setError("Full name is required")
      return
    }

    setIsLoading(true)

    try {
      const supabase = createClient()

      // Create auth user — trigger auto-creates the public.users row
      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: fullName },
        },
      })

      if (signUpError) {
        setError(signUpError.message)
        return
      }

      if (!data.user) {
        setError("Signup failed. Please try again.")
        return
      }

      // Fill in optional profile fields
      if (dateOfBirth || gender) {
        await supabase
          .from("users")
          .update({ date_of_birth: dateOfBirth || null, gender: gender || null })
          .eq("id", data.user.id)
      }

      // If email confirmation is disabled, session is active — redirect
      if (data.session) {
        router.push("/dashboard")
        router.refresh()
      } else {
        // Email confirmation required — tell user to check inbox
        setError("")
        router.push("/auth/signin?message=Check your email to confirm your account")
      }
    } catch {
      setError("An error occurred. Please try again.")
    } finally {
      setIsLoading(false)
    }
  }

  const handleGoogleSignUp = async () => {
    setIsLoading(true)
    const supabase = createClient()
    await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/auth/callback` },
    })
  }

  const stepIndex = STEPS.indexOf(currentStep)
  const progress = ((stepIndex + 1) / STEPS.length) * 100

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <div className="w-10 h-10 bg-neutral-900 rounded-lg mx-auto mb-4 flex items-center justify-center">
            <span className="text-white font-bold">H</span>
          </div>
          <h1 className="text-xl font-semibold text-neutral-900">Vitalis</h1>
          <p className="text-sm text-neutral-500 mt-1">Create your account</p>
        </div>

        {/* Step indicator */}
        <div className="flex items-center gap-2 mb-6">
          {STEPS.map((step, index) => (
            <div key={step} className="flex items-center gap-2 flex-1">
              <div className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium shrink-0 transition-colors ${
                index < stepIndex + 1 ? "bg-neutral-900 text-white" : "bg-neutral-100 text-neutral-500"
              }`}>
                {index < stepIndex ? <Check className="w-3.5 h-3.5" /> : index + 1}
              </div>
              <span className="text-xs text-neutral-500">{step}</span>
              {index < STEPS.length - 1 && <div className="flex-1 h-px bg-neutral-200" />}
            </div>
          ))}
        </div>

        <Card className="p-6 border border-neutral-200 shadow-none">
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-md flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-red-600 mt-0.5 shrink-0" />
              <p className="text-xs text-red-700">{error}</p>
            </div>
          )}

          {currentStep === "Account" && (
            <form onSubmit={handleAccountSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">Email</label>
                <Input type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">Password</label>
                <Input type="password" placeholder="Min 8 characters" value={password} onChange={(e) => setPassword(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">Confirm Password</label>
                <Input type="password" placeholder="••••••••" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
              </div>
              <Button type="submit" className="w-full bg-neutral-900 hover:bg-neutral-700 text-white text-sm font-medium h-9 mt-1">
                Continue
              </Button>
            </form>
          )}

          {currentStep === "Profile" && (
            <form onSubmit={handleProfileSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">Full Name</label>
                <Input type="text" placeholder="John Doe" value={fullName} onChange={(e) => setFullName(e.target.value)} disabled={isLoading} />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">Date of Birth <span className="text-neutral-400">(optional)</span></label>
                <Input type="date" value={dateOfBirth} onChange={(e) => setDateOfBirth(e.target.value)} disabled={isLoading} />
              </div>
              <div>
                <label className="block text-xs font-medium text-neutral-700 mb-1.5">Gender <span className="text-neutral-400">(optional)</span></label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  disabled={isLoading}
                  className="w-full h-9 px-3 text-sm border border-neutral-200 rounded-md bg-white focus:outline-none focus:ring-2 focus:ring-neutral-900"
                >
                  <option value="">Select gender</option>
                  <option value="male">Male</option>
                  <option value="female">Female</option>
                  <option value="other">Other</option>
                  <option value="prefer_not_to_say">Prefer not to say</option>
                </select>
              </div>
              <div className="flex gap-2 mt-1">
                <Button type="button" onClick={() => setCurrentStep("Account")} disabled={isLoading} className="flex-1 bg-neutral-100 hover:bg-neutral-200 text-neutral-800 text-sm font-medium h-9">
                  Back
                </Button>
                <Button type="submit" disabled={isLoading} className="flex-1 bg-neutral-900 hover:bg-neutral-700 text-white text-sm font-medium h-9">
                  {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create account"}
                </Button>
              </div>
            </form>
          )}

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t border-neutral-200" />
            </div>
            <div className="relative flex justify-center">
              <span className="px-2 bg-white text-xs text-neutral-400">or</span>
            </div>
          </div>

          <Button onClick={handleGoogleSignUp} disabled={isLoading} className="w-full bg-white border border-neutral-200 text-neutral-800 text-sm font-medium h-9 hover:bg-neutral-50">
            <svg className="w-4 h-4 mr-2" viewBox="0 0 24 24">
              <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
              <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            Continue with Google
          </Button>

          <p className="text-center text-xs text-neutral-500 mt-4">
            Already have an account?{" "}
            <Link href="/auth/signin" className="text-neutral-900 font-medium hover:underline">Sign in</Link>
          </p>
        </Card>
      </div>
    </div>
  )
}
