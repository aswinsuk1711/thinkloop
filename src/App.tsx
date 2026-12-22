import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { AlertCircle, LoaderCircle, LogOut, Sparkles } from 'lucide-react'
import Auth from './pages/Auth'
import CoachDashboard from './pages/CoachDashboard'
import LearnerDashboard from './pages/LearnerDashboard'
import { isSupabaseConfigured, supabase } from './lib/supabase'
import type { UserRole } from './types/database'

export type Profile = {
  id: string
  email: string
  full_name: string
  role: UserRole
}

function ConfigurationNotice() {
  return (
    <main className="setup-screen">
      <div className="setup-card">
        <div className="brand-lockup">
          <span className="brand-mark"><Sparkles size={19} /></span>
          <span>ThinkLoop</span>
        </div>
        <p className="eyebrow">One small setup step</p>
        <h1>Connect your workspace.</h1>
        <p className="setup-copy">
          Add your Supabase project URL and publishable anon key to get
          authentication and challenge data online.
        </p>
        <div className="setup-code">
          <code>cp .env.example .env</code>
          <code>VITE_SUPABASE_URL=…</code>
          <code>VITE_SUPABASE_ANON_KEY=…</code>
        </div>
        <p className="setup-note">
          Your credentials stay local. Never use a service-role key in the
          browser.
        </p>
      </div>
    </main>
  )
}

function ProfileIssue({ message }: { message: string }) {
  return (
    <main className="setup-screen">
      <div className="setup-card setup-card--compact">
        <div className="notice-icon notice-icon--error"><AlertCircle size={20} /></div>
        <p className="eyebrow">Couldn’t load your profile</p>
        <h1>Let’s get you back in.</h1>
        <p className="setup-copy">{message}</p>
        <button className="button button--primary" onClick={() => void supabase?.auth.signOut()}>
          <LogOut size={16} /> Sign out
        </button>
      </div>
    </main>
  )
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [loading, setLoading] = useState(isSupabaseConfigured)
  const [profileError, setProfileError] = useState('')

  useEffect(() => {
    if (!supabase) return

    let active = true

    async function syncSession(nextSession: Session | null) {
      if (!active) return
      setSession(nextSession)
      setProfile(null)
      setProfileError('')

      if (!nextSession?.user) {
        setLoading(false)
        return
      }

      setLoading(true)
      const { data, error } = await supabase!
        .from('profiles')
        .select('id, email, full_name, role')
        .eq('id', nextSession.user.id)
        .single()

      if (!active) return
      if (error) {
        setProfileError(error.message)
      } else {
        setProfile(data)
      }
      setLoading(false)
    }

    void supabase.auth.getSession().then(({ data, error }) => {
      if (error) setProfileError(error.message)
      void syncSession(data.session)
    })

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      void syncSession(nextSession)
    })

    return () => {
      active = false
      authListener.subscription.unsubscribe()
    }
  }, [])

  if (!isSupabaseConfigured) return <ConfigurationNotice />

  if (loading) {
    return (
      <main className="loading-screen" aria-live="polite">
        <span className="brand-mark"><Sparkles size={19} /></span>
        <LoaderCircle className="spin" size={18} />
        <span>Opening your workspace…</span>
      </main>
    )
  }

  if (!session) return <Auth />
  if (profileError || !profile) {
    return <ProfileIssue message={profileError || 'Your account profile is not ready yet.'} />
  }

  const signOut = async () => {
    const { error } = await supabase!.auth.signOut()
    if (error) setProfileError(error.message)
  }

  return profile.role === 'coach'
    ? <CoachDashboard profile={profile} onSignOut={signOut} />
    : <LearnerDashboard profile={profile} onSignOut={signOut} />
}
