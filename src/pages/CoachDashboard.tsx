import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowDownRight, ArrowUpRight, BookOpenCheck, Check, CircleHelp, ClipboardList,
  FileText, LoaderCircle, Plus, Send, Sparkles, Users,
} from 'lucide-react'
import WorkspaceHeader from '../components/WorkspaceHeader'
import { supabase } from '../lib/supabase'
import type { AssignmentStatus } from '../types/database'
import type { Profile } from '../App'

type Challenge = {
  id: string
  title: string
  description: string
  objective: string
  rubric: string
  created_at: string
}

type Assignment = {
  id: string
  challenge_id: string
  status: AssignmentStatus
  created_at: string
}

type Submission = {
  id: string
  assignment_id: string
  answer: string
  version: number
  created_at: string
}

type Props = { profile: Profile; onSignOut: () => void | Promise<void> }

const initialForm = { title: '', description: '', objective: '', rubric: '', learnerEmail: '' }

export default function CoachDashboard({ profile, onSignOut }: Props) {
  const [challenges, setChallenges] = useState<Challenge[]>([])
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [form, setForm] = useState(initialForm)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null)

  const loadWorkspace = useCallback(async (showLoading = false) => {
    if (!supabase) return
    if (showLoading) {
      setLoading(true)
      setLoadError('')
    }
    const challengeResult = await supabase
      .from('challenges')
      .select('id, title, description, objective, rubric, created_at')
      .order('created_at', { ascending: false })

    if (challengeResult.error) {
      setLoadError(challengeResult.error.message)
      setLoading(false)
      return
    }

    const nextChallenges = challengeResult.data ?? []
    setChallenges(nextChallenges)
    if (!nextChallenges.length) {
      setAssignments([])
      setSubmissions([])
      setLoading(false)
      return
    }

    const assignmentResult = await supabase
      .from('assignments')
      .select('id, challenge_id, status, created_at')
      .in('challenge_id', nextChallenges.map((challenge) => challenge.id))
      .order('created_at', { ascending: false })

    if (assignmentResult.error) {
      setLoadError(assignmentResult.error.message)
      setLoading(false)
      return
    }

    const nextAssignments = assignmentResult.data ?? []
    setAssignments(nextAssignments)
    if (nextAssignments.length) {
      const submissionResult = await supabase
        .from('submissions')
        .select('id, assignment_id, answer, version, created_at')
        .in('assignment_id', nextAssignments.map((assignment) => assignment.id))
        .order('version', { ascending: false })
      if (submissionResult.error) {
        setLoadError(submissionResult.error.message)
        setLoading(false)
        return
      }
      setSubmissions(submissionResult.data ?? [])
    } else {
      setSubmissions([])
    }
    setLoading(false)
  }, [])

  useEffect(() => { void loadWorkspace(false) }, [loadWorkspace])

  const submittedCount = assignments.filter((assignment) => assignment.status === 'submitted' || assignment.status === 'completed').length
  const submissionByAssignment = useMemo(() => {
    const result = new Map<string, Submission>()
    for (const submission of submissions) {
      if (!result.has(submission.assignment_id)) result.set(submission.assignment_id, submission)
    }
    return result
  }, [submissions])

  async function createChallenge(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!supabase) return
    setSaving(true)
    setNotice(null)
    let challengeId: string | null = null

    try {
      const { data: userData, error: userError } = await supabase.auth.getUser()
      if (userError) throw userError
      if (!userData.user) throw new Error('Please sign in again to create a challenge.')

      const { data: challenge, error: createError } = await supabase
        .from('challenges')
        .insert({
          coach_id: userData.user.id,
          title: form.title.trim(),
          description: form.description.trim(),
          objective: form.objective.trim(),
          rubric: form.rubric.trim(),
        })
        .select('id')
        .single()

      if (createError) throw createError
      challengeId = challenge.id

      const { error: assignmentError } = await supabase.rpc('assign_challenge', {
        p_challenge_id: challenge.id,
        p_learner_email: form.learnerEmail.trim(),
      })
      if (assignmentError) {
        const { error: cleanupError } = await supabase.from('challenges').delete().eq('id', challenge.id)
        if (cleanupError) {
          throw new Error(`${assignmentError.message} The challenge could not be removed automatically; you can delete it from your challenge list.`)
        }
        challengeId = null
        throw assignmentError
      }

      challengeId = null
      setForm(initialForm)
      setNotice({ type: 'success', text: 'Challenge created and assigned. Your learner can start whenever they’re ready.' })
      await loadWorkspace(true)
    } catch (error) {
      if (challengeId && supabase) {
        await supabase.from('challenges').delete().eq('id', challengeId)
      }
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Something went wrong. Please try again.',
      })
    } finally {
      setSaving(false)
    }
  }

  const greetingName = profile.full_name.split(' ')[0] || 'Coach'

  return (
    <div className="workspace">
      <WorkspaceHeader label="Coach workspace" name={profile.full_name} onSignOut={onSignOut} />
      <div className="workspace-frame">
        <aside className="side-rail">
          <div className="rail-label">YOUR SPACE</div>
          <a className="rail-link is-active" href="#overview"><span><BookOpenCheck size={17} /></span>Overview</a>
          <a className="rail-link" href="#challenge-form"><span><Plus size={17} /></span>New challenge</a>
          <a className="rail-link" href="#challenge-list"><span><ClipboardList size={17} /></span>Challenges <i>{challenges.length}</i></a>
          <div className="rail-bottom">
            <div className="rail-tip-icon"><Sparkles size={15} /></div>
            <b>One good question</b>
            <p>Give learners room to explore more than one answer.</p>
            <a href="#challenge-form">Create a prompt <ArrowDownRight size={14} /></a>
          </div>
        </aside>

        <main className="workspace-main" id="top">
          <div className="page-heading" id="overview">
            <div>
              <p className="eyebrow"><span className="eyebrow-line" /> A thoughtful start to the day</p>
              <h1>Good morning, {greetingName}<span className="heading-period">.</span></h1>
              <p className="page-subtitle">Create a challenge, then give someone room to think it through.</p>
            </div>
            <a className="button button--primary heading-action" href="#challenge-form"><Plus size={17} /> New challenge</a>
          </div>

          <section className="metric-row" aria-label="Workspace summary">
            <article className="metric-panel metric-panel--blue">
              <div className="metric-icon"><BookOpenCheck size={18} /></div>
              <div className="metric-value">{loading ? '—' : challenges.length}</div>
              <div className="metric-label">Challenges created</div>
              <div className="metric-foot"><span>Designed by you</span><ArrowUpRight size={14} /></div>
            </article>
            <article className="metric-panel">
              <div className="metric-icon metric-icon--violet"><Users size={18} /></div>
              <div className="metric-value">{loading ? '—' : assignments.length}</div>
              <div className="metric-label">Learner assignments</div>
              <div className="metric-foot"><span>Across your challenges</span><ArrowUpRight size={14} /></div>
            </article>
            <article className="metric-panel">
              <div className="metric-icon metric-icon--mint"><Check size={18} /></div>
              <div className="metric-value">{loading ? '—' : submittedCount}</div>
              <div className="metric-label">Thinking in progress</div>
              <div className="metric-foot"><span>Submissions received</span><ArrowUpRight size={14} /></div>
            </article>
          </section>

          {notice && (
            <div className={`workspace-notice workspace-notice--${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>
              {notice.type === 'success' ? <Check size={17} /> : <CircleHelp size={17} />}
              <span>{notice.text}</span>
              <button onClick={() => setNotice(null)} aria-label="Dismiss message">×</button>
            </div>
          )}

          <div className="coach-grid">
            <section className="panel create-panel" id="challenge-form">
              <div className="panel-heading">
                <div className="panel-heading-icon"><Plus size={18} /></div>
                <div>
                  <p className="eyebrow">BUILD A CHALLENGE</p>
                  <h2>Start with a good question</h2>
                </div>
              </div>
              <p className="panel-intro">Share a real problem and a clear learning goal. The best prompts leave room to reason.</p>
              <form className="challenge-form" onSubmit={createChallenge}>
                <label className="form-field">
                  <span>Challenge title</span>
                  <input required maxLength={120} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} placeholder="e.g. Rethinking our neighborhood garden" />
                </label>
                <label className="form-field">
                  <span>The situation</span>
                  <textarea required rows={3} maxLength={3000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} placeholder="Describe the question or problem you want your learner to explore…" />
                </label>
                <label className="form-field">
                  <span>Learning objective</span>
                  <input required maxLength={300} value={form.objective} onChange={(event) => setForm({ ...form, objective: event.target.value })} placeholder="What should they practice or understand?" />
                </label>
                <label className="form-field">
                  <span>What good work looks like <small>RUBRIC</small></span>
                  <textarea required rows={2} maxLength={1500} value={form.rubric} onChange={(event) => setForm({ ...form, rubric: event.target.value })} placeholder="Criteria, evidence, or qualities to look for…" />
                </label>
                <label className="form-field">
                  <span>Assign to a learner</span>
                  <div className="input-with-icon"><Users size={16} /><input required type="email" value={form.learnerEmail} onChange={(event) => setForm({ ...form, learnerEmail: event.target.value })} placeholder="learner@example.com" /></div>
                  <small className="field-hint">They’ll need a ThinkLoop account with this email address.</small>
                </label>
                <button className="button button--primary create-submit" type="submit" disabled={saving}>
                  {saving ? <><span className="button-spinner" /> Creating challenge…</> : <>Create & assign <Send size={15} /></>}
                </button>
              </form>
            </section>

            <section className="panel challenges-panel" id="challenge-list">
              <div className="panel-heading panel-heading--spread">
                <div>
                  <p className="eyebrow">YOUR LIBRARY</p>
                  <h2>Challenges</h2>
                </div>
                <span className="count-chip">{challenges.length} total</span>
              </div>

              {loading ? (
                <div className="inline-loading"><LoaderCircle className="spin" size={18} /> Gathering your challenges…</div>
              ) : loadError ? (
                <div className="inline-error"><CircleHelp size={18} /><p>{loadError}</p><button className="text-button" onClick={() => void loadWorkspace(true)}>Try again</button></div>
              ) : challenges.length === 0 ? (
                <div className="empty-challenges">
                  <div className="empty-illustration"><FileText size={23} /><span>?</span></div>
                  <h3>A blank page, in a good way.</h3>
                  <p>Your first challenge will appear here. Start with something you’re curious about.</p>
                  <a className="text-button" href="#challenge-form">Write your first prompt <ArrowDownRight size={14} /></a>
                </div>
              ) : (
                <div className="challenge-list">
                  {challenges.map((challenge, index) => {
                    const related = assignments.filter((assignment) => assignment.challenge_id === challenge.id)
                    const complete = related.filter((assignment) => assignment.status !== 'assigned').length
                    const latestSubmission = related.map((assignment) => submissionByAssignment.get(assignment.id)).filter((item): item is Submission => Boolean(item))[0]
                    return (
                      <article className="challenge-item" key={challenge.id}>
                        <div className="challenge-item__top">
                          <span className={`challenge-index challenge-index--${index % 3}`}>{String(index + 1).padStart(2, '0')}</span>
                          <span className="challenge-created">{new Date(challenge.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                        </div>
                        <h3>{challenge.title}</h3>
                        <p className="challenge-objective">{challenge.objective}</p>
                        <div className="challenge-item__meta">
                          <span><Users size={14} /> {related.length} {related.length === 1 ? 'learner' : 'learners'}</span>
                          <span className={complete ? 'status-text status-text--active' : 'status-text'}><i /> {complete ? `${complete} thinking` : 'Awaiting a start'}</span>
                        </div>
                        {latestSubmission && (
                          <details className="submission-preview">
                            <summary><span><FileText size={14} /> Latest reasoning</span><span>Version {latestSubmission.version}</span></summary>
                            <p>{latestSubmission.answer}</p>
                          </details>
                        )}
                        <details className="challenge-details">
                          <summary>Challenge details <ArrowDownRight size={14} /></summary>
                          <p>{challenge.description}</p>
                          <div><b>Rubric</b><p>{challenge.rubric}</p></div>
                        </details>
                      </article>
                    )
                  })}
                </div>
              )}
              {loadError && !loading && <button className="button button--quiet retry-button" onClick={() => void loadWorkspace(true)}>Refresh workspace <ArrowUpRight size={15} /></button>}
            </section>
          </div>

          <footer className="workspace-footer">
            <span>Make space for thinking.</span>
            <span>Reflection prompts are deterministic in this first release.</span>
          </footer>
        </main>
      </div>
    </div>
  )
}
