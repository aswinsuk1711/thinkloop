import { useState, type FormEvent } from 'react'
import { ArrowRight, BookOpenCheck, Brain, CheckCircle2, Sparkles } from 'lucide-react'
import { supabase } from '../lib/supabase'
import type { UserRole } from '../types/database'

export default function Auth() {
  const [mode, setMode] = useState<'login' | 'signup'>('login')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [role, setRole] = useState<UserRole>('learner')
  const [loading, setLoading] = useState(false)
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return

    setLoading(true)
    setNotice(null)
    try {
      if (mode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: name.trim(), role } },
        })
        if (error) throw error
        if (!data.session) {
          setNotice({
            type: 'success',
            text: 'Account created. Check your email to confirm your address, then sign in.',
          })
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        })
        if (error) throw error
      }
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Something went wrong. Please try again.',
      })
    } finally {
      setLoading(false)
    }
  }

  function changeMode() {
    setMode((current) => current === 'login' ? 'signup' : 'login')
    setNotice(null)
  }

  return (
    <main className="auth-page">
      <section className="auth-story" aria-label="ThinkLoop introduction">
        <div className="auth-story__top">
          <div className="brand-lockup brand-lockup--light">
            <span className="brand-mark"><Sparkles size={19} /></span>
            <span>ThinkLoop</span>
          </div>
          <span className="version-pill">WORKSPACE · 01</span>
        </div>
        <div className="story-copy">
          <div className="orbit-note"><Brain size={16} /> A better kind of progress</div>
          <h1>Good thinking<br /><em>keeps moving.</em></h1>
          <p>Make room for curiosity, test your ideas, and grow into the next version of your thinking.</p>
          <div className="story-steps">
            <div className="story-step"><span>01</span><div><b>Take on a challenge</b><small>Start with a question worth asking.</small></div></div>
            <div className="story-step"><span>02</span><div><b>Show your reasoning</b><small>Make the how as clear as the what.</small></div></div>
            <div className="story-step"><span>03</span><div><b>Reflect, then refine</b><small>Each attempt gives you a new angle.</small></div></div>
          </div>
        </div>
        <div className="story-foot"><span>Think clearly. Learn independently.</span><span>© ThinkLoop 2026</span></div>
        <div className="story-orbit story-orbit--one" aria-hidden="true" />
        <div className="story-orbit story-orbit--two" aria-hidden="true" />
      </section>

      <section className="auth-panel">
        <div className="auth-panel__mobile-brand brand-lockup">
          <span className="brand-mark"><Sparkles size={19} /></span><span>ThinkLoop</span>
        </div>
        <div className="auth-form-wrap">
          <div className="auth-kicker"><BookOpenCheck size={16} /> Your learning space</div>
          <h2>{mode === 'login' ? 'Welcome back.' : 'Make it yours.'}</h2>
          <p className="auth-intro">
            {mode === 'login' ? 'Pick up where your thinking left off.' : 'Create an account to begin your learning loop.'}
          </p>

          <form onSubmit={handleSubmit} className="auth-form">
            {mode === 'signup' && (
              <>
                <label className="form-field">
                  <span>Your name</span>
                  <input autoComplete="name" required value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Alex Morgan" />
                </label>
                <fieldset className="role-picker">
                  <legend>I’m joining as a…</legend>
                  <button type="button" className={`role-option ${role === 'learner' ? 'is-selected' : ''}`} onClick={() => setRole('learner')} aria-pressed={role === 'learner'}>
                    <span className="role-option__icon"><BookOpenCheck size={17} /></span>
                    <span><b>Learner</b><small>Explore your thinking</small></span>
                    {role === 'learner' && <CheckCircle2 className="role-check" size={17} />}
                  </button>
                  <button type="button" className={`role-option ${role === 'coach' ? 'is-selected' : ''}`} onClick={() => setRole('coach')} aria-pressed={role === 'coach'}>
                    <span className="role-option__icon"><Brain size={17} /></span>
                    <span><b>Coach</b><small>Guide the next question</small></span>
                    {role === 'coach' && <CheckCircle2 className="role-check" size={17} />}
                  </button>
                </fieldset>
              </>
            )}
            <label className="form-field">
              <span>Email address</span>
              <input autoComplete="email" required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
            </label>
            <label className="form-field">
              <span>Password</span>
              <input autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={6} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" />
            </label>

            {notice && (
              <div className={`form-notice form-notice--${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>
                {notice.type === 'success' && <CheckCircle2 size={17} />}
                <span>{notice.text}</span>
              </div>
            )}

            <button type="submit" className="button button--primary auth-submit" disabled={loading}>
              {loading ? <><span className="button-spinner" /> {mode === 'login' ? 'Signing in…' : 'Creating account…'}</> : <>{mode === 'login' ? 'Sign in' : 'Create account'} <ArrowRight size={17} /></>}
            </button>
          </form>

          <p className="auth-switch">
            {mode === 'login' ? 'New to ThinkLoop?' : 'Already have an account?'}
            <button type="button" onClick={changeMode}>{mode === 'login' ? 'Create account' : 'Sign in'}</button>
          </p>
          <p className="auth-privacy">By continuing, you agree to learn with care and curiosity.</p>
        </div>
      </section>
    </main>
  )
}
