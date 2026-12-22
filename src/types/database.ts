export type UserRole = 'coach' | 'learner'
export type AssignmentStatus = 'assigned' | 'submitted' | 'completed'

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row
  Insert: Insert
  Update: Update
  Relationships: []
}

export type Database = {
  public: {
    Tables: {
      profiles: Table<
        {
          id: string
          email: string
          full_name: string
          role: UserRole
          created_at: string
        },
        {
          id: string
          email: string
          full_name: string
          role: UserRole
          created_at?: string
        }
      >
      challenges: Table<
        {
          id: string
          coach_id: string
          title: string
          description: string
          objective: string
          rubric: string
          created_at: string
        },
        {
          id?: string
          coach_id: string
          title: string
          description: string
          objective: string
          rubric: string
          created_at?: string
        }
      >
      assignments: Table<
        {
          id: string
          challenge_id: string
          learner_id: string
          status: AssignmentStatus
          created_at: string
        },
        {
          id?: string
          challenge_id: string
          learner_id: string
          status?: AssignmentStatus
          created_at?: string
        }
      >
      submissions: Table<
        {
          id: string
          assignment_id: string
          learner_id: string
          answer: string
          version: number
          created_at: string
        },
        {
          id?: string
          assignment_id: string
          learner_id: string
          answer: string
          version: number
          created_at?: string
        }
      >
    }
    Views: Record<string, never>
    Functions: {
      assign_challenge: {
        Args: { p_challenge_id: string; p_learner_email: string }
        Returns: string
      }
      submit_answer: {
        Args: { p_assignment_id: string; p_answer: string }
        Returns: { id: string; version: number; created_at: string }[]
      }
    }
    Enums: Record<string, never>
    CompositeTypes: Record<string, never>
  }
}
