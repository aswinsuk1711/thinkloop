import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  ArrowDown, ArrowRight, BookOpenCheck, Brain, Check, CircleHelp, FileText,
  Lightbulb, LoaderCircle, MessageCircleQuestion, Send, Sparkles,
} from 'lucide-react'
import WorkspaceHeader from '../components/WorkspaceHeader'
import { generateReflection } from '../lib/reflection'
import { supabase } from '../lib/supabase'
import type { AssignmentStatus } from '../types/database'
import type { Profile } from '../App'

type Challenge = {
  id: string
  title: string
  description: string
  objective: string
  rubric: string
}

type Assignment = {
  id: string
  challenge_id: string
  status: AssignmentStatus
  created_at: string
  challenge: Challenge | null
}

type Submission = {
  id: string
  assignment_id: string
  answer: string
  version: number
  created_at: string
}

type Props = { profile: Profile; onSignOut: () => void | Promise<void> }

export default function LearnerDashboard({ profile, onSignOut }: Props) {
  const [assignments, setAssignments] = useState<Assignment[]>([])
  const [submissions, setSubmissions] = useState<Submission[]>([])
  const [answers, setAnswers] = useState<Record<string, string>>({})
  const [reflections, setReflections] = useState<Record<string, string[]>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [submittingId, setSubmittingId] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ type: 'error' | 'success'; text: string } | null>(null)

  const loadAssignments = useCallback(async (showLoading = false) => {
    if (!supabase) return
    if (showLoading) {
      setLoading(true)
      setLoadError('')
    }

    const assignmentResult = await supabase
      .from('assignments')
      .select('id, challenge_id, status, created_at')
      .order('created_at', { ascending: false })

    if (assignmentResult.error) {
      setLoadError(assignmentResult.error.message)
      setLoading(false)
      return
    }

    const assignmentRows = assignmentResult.data ?? []
    if (!assignmentRows.length) {
      setAssignments([])
      setSubmissions([])
      setLoading(false)
      return
    }

    const challengeResult = await supabase
      .from('challenges')
      .select('id, title, description, objective, rubric')
      .in('id', [...new Set(assignmentRows.map((assignment) => assignment.challenge_id))])

    if (challengeResult.error) {
      setLoadError(challengeResult.error.message)
      setLoading(false)
      return
    }

    const challenges = new Map((challengeResult.data ?? []).map((challenge) => [challenge.id, challenge]))
    setAssignments(assignmentRows.map((assignment) => ({
      ...assignment,
      challenge: challenges.get(assignment.challenge_id) ?? null,
    })))

    const submissionResult = await supabase
      .from('submissions')
      .select('id, assignment_id, answer, version, created_at')
      .in('assignment_id', assignmentRows.map((assignment) => assignment.id))
      .order('version', { ascending: false })

    if (submissionResult.error) {
      setLoadError(submissionResult.error.message)
    } else {
      setSubmissions(submissionResult.data ?? [])
    }
    setLoading(false)
  }, [])

  useEffect(() => { void loadAssignments(false) }, [loadAssignments])

  const submissionsByAssignment = useMemo(() => {
    const grouped = new Map<string, Submission[]>()
    for (const submission of submissions) {
      const current = grouped.get(submission.assignment_id) ?? []
      current.push(submission)
      grouped.set(submission.assignment_id, current)
    }
    return grouped
  }, [submissions])

  async function submitAnswer(event: FormEvent<HTMLFormElement>, assignment: Assignment) {
    event.preventDefault()
    const answer = answers[assignment.id]?.trim()
    if (!answer || !supabase || submittingId) return

    setSubmittingId(assignment.id)
    setNotice(null)
    try {
      const { data, error } = await supabase.rpc('submit_answer', {
        p_assignment_id: assignment.id,
        p_answer: answer,
      })
      if (error) throw error
      if (!data?.[0]) throw new Error('Your submission was not saved. Please try again.')

      setReflections((current) => ({
        ...current,
        [assignment.id]: generateReflection(answer, assignment.challenge?.objective ?? ''),
      }))
      setAnswers((current) => ({ ...current, [assignment.id]: '' }))
      setNotice({
        type: 'success',
        text: `Your thinking is saved as version ${data[0].version}. Take a look at the questions, then revise when you’re ready.`,
      })
      await loadAssignments(false)
    } catch (error) {
      setNotice({
        type: 'error',
        text: error instanceof Error ? error.message : 'Something went wrong while saving your submission.',
      })
    } finally {
      setSubmittingId(null)
    }
  }

  const firstName = profile.full_name.split(' ')[0] || 'there'
  const submittedCount = assignments.filter((assignment) => assignment.status !== 'assigned').length

  return (
    <div className="workspace learner-workspace">
      <WorkspaceHeader label="Learner workspace" name={profile.full_name} onSignOut={onSignOut} />
      <main className="learner-main" id="top">
        <section className="learner-welcome">
          <div className="learner-welcome__copy">
            <p className="eyebrow"><span className="eyebrow-line" /> A little progress adds up</p>
            <h1>Keep wondering,<br /><em>{firstName}.</em></h1>
            <p className="page-subtitle">Every challenge is a chance to show your thinking, not just your answer.</p>
            <div className="welcome-stats">
              <span><BookOpenCheck size={16} /><b>{loading ? '—' : assignments.length}</b> {assignments.length === 1 ? 'challenge' : 'challenges'}</span>
              <i />
              <span><Check size={16} /><b>{loading ? '—' : submittedCount}</b> started</span>
            </div>
          </div>
          <div className="thought-card" aria-label="A note about learning">
            <div className="thought-card__mark"><Sparkles size={18} /></div>
            <p>“The important thing is not to stop questioning.”</p>
            <span>— A note to your future self</span>
            <div className="thought-card__line" />
          </div>
        </section>

        <div className="section-title-row">
          <div>
            <p className="eyebrow">YOUR THINKING STUDIO</p>
            <h2>Challenges to explore</h2>
          </div>
          <span className="count-chip">{assignments.length} {assignments.length === 1 ? 'challenge' : 'challenges'}</span>
        </div>

        {notice && (
          <div className={`workspace-notice workspace-notice--${notice.type}`} role={notice.type === 'error' ? 'alert' : 'status'}>
            {notice.type === 'success' ? <Check size={17} /> : <CircleHelp size={17} />}
            <span>{notice.text}</span>
            <button onClick={() => setNotice(null)} aria-label="Dismiss message">×</button>
          </div>
        )}

        {loading ? (
          <div className="learner-loading"><LoaderCircle className="spin" size={20} /><span>Loading your challenges…</span></div>
        ) : loadError ? (
          <div className="learner-error">
            <div className="notice-icon notice-icon--error"><CircleHelp size={20} /></div>
            <h3>We couldn’t load your challenges.</h3>
            <p>{loadError}</p>
            <button className="button button--primary" onClick={() => void loadAssignments(true)}>Try again <ArrowRight size={15} /></button>
          </div>
        ) : assignments.length === 0 ? (
          <div className="learner-empty">
            <div className="empty-illustration empty-illustration--large"><MessageCircleQuestion size={25} /><span>·</span></div>
            <div className="eyebrow">ROOM TO THINK</div>
            <h3>Your next question is on its way.</h3>
            <p>When a coach assigns you a challenge, it’ll show up here. In the meantime, stay curious.</p>
            <div className="empty-footnote"><Lightbulb size={15} /> There’s no rush. Good thinking takes the time it takes.</div>
          </div>
        ) : (
          <div className="learner-challenges">
            {assignments.map((assignment, index) => {
              const challenge = assignment.challenge
              const versions = submissionsByAssignment.get(assignment.id) ?? []
              const isSubmitting = submittingId === assignment.id
              const questions = reflections[assignment.id]
              return (
                <article className="learner-challenge" key={assignment.id}>
                  <div className="learner-challenge__number">
                    <span>{String(index + 1).padStart(2, '0')}</span>
                    <i />
                  </div>
                  <div className="learner-challenge__body">
                    <div className="challenge-title-line">
                      <div>
                        <p className="eyebrow">CHALLENGE {String(index + 1).padStart(2, '0')}</p>
                        <h3>{challenge?.title ?? 'Challenge unavailable'}</h3>
                      </div>
                      <span className={`status-pill status-pill--${assignment.status}`}>
                        <i /> {assignment.status === 'assigned' ? 'Ready to begin' : assignment.status === 'completed' ? 'Completed' : 'In progress'}
                      </span>
                    </div>
                    {challenge ? (
                      <>
                        <p className="challenge-description">{challenge.description}</p>
                        <div className="objective-note">
                          <span className="objective-note__icon"><Sparkles size={15} /></span>
                          <div><small>WHAT YOU’LL PRACTICE</small><p>{challenge.objective}</p></div>
                        </div>
                        <details className="rubric-details">
                          <summary><span><FileText size={14} /> What your coach is looking for</span><ArrowDown size={14} /></summary>
                          <p>{challenge.rubric}</p>
                        </details>

                        <form className="answer-form" onSubmit={(event) => void submitAnswer(event, assignment)}>
                          <label className="form-field">
                            <span>{versions.length ? 'Your next reflection' : 'Your reasoning'} <small>{versions.length ? `VERSION ${versions.length + 1}` : 'FIRST THOUGHTS'}</small></span>
                            <textarea
                              required
                              minLength={1}
                              maxLength={10000}
                              rows={5}
                              value={answers[assignment.id] ?? ''}
                              onChange={(event) => setAnswers((current) => ({ ...current, [assignment.id]: event.target.value }))}
                              placeholder="How are you approaching this? Share the reasoning, evidence, and assumptions behind your answer…"
                            />
                          </label>
                          <div className="answer-actions">
                            <span><Brain size={14} /> You can come back and revise your thinking.</span>
                            <button className="button button--primary" type="submit" disabled={!answers[assignment.id]?.trim() || Boolean(submittingId)}>
                              {isSubmitting ? <><span className="button-spinner" /> Saving…</> : <>Save reflection <Send size={15} /></>}
                            </button>
                          </div>
                        </form>

                        {questions && (
                          <section className="reflection-panel" aria-live="polite">
                            <div className="reflection-heading">
                              <div className="reflection-icon"><Brain size={17} /></div>
                              <div><p className="eyebrow">A MOMENT TO REFLECT</p><h4>Questions for your next pass</h4></div>
                              <span className="reflection-label">REFLECTION ENGINE · V1</span>
                            </div>
                            <p className="reflection-intro">These prompts are generated from your response. Use any that help you see the problem differently.</p>
                            <ol>
                              {questions.map((question, questionIndex) => <li key={`${questionIndex}-${question}`}><span>{String(questionIndex + 1).padStart(2, '0')}</span>{question}</li>)}
                            </ol>
                          </section>
                        )}

                        {versions.length > 0 && (
                          <section className="version-history">
                            <div className="version-history__heading">
                              <span><BookOpenCheck size={15} /> Your thinking so far</span>
                              <span>{versions.length} {versions.length === 1 ? 'version' : 'versions'}</span>
                            </div>
                            <div className="version-list">
                              {[...versions].sort((a, b) => a.version - b.version).map((submission) => (
                                <details className="version-item" key={submission.id}>
                                  <summary>
                                    <span className="version-badge">V{submission.version}</span>
                                    <span className="version-date">{new Date(submission.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</span>
                                    <span className="version-open">Read <ArrowRight size={13} /></span>
                                  </summary>
                                  <p>{submission.answer}</p>
                                </details>
                              ))}
                            </div>
                          </section>
                        )}
                      </>
                    ) : (
                      <div className="inline-error"><CircleHelp size={17} /><p>The original challenge may have been removed by your coach.</p></div>
                    )}
                  </div>
                </article>
              )
            })}
          </div>
        )}

        <footer className="workspace-footer learner-footer">
          <span>Progress isn’t a straight line. That’s the point.</span>
          <span>Reflection questions are deterministic prompts, not AI feedback.</span>
        </footer>
      </main>
    </div>
  )
}
