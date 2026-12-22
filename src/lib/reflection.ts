export function generateReflection(answer: string, objective: string): string[] {
  const questions: string[] = []
  const text = answer.toLowerCase()

  if (answer.trim().length < 100) {
    questions.push('Can you explain your reasoning in greater detail?')
  }

  if (!/because|since|evidence|data|research|example/.test(text)) {
    questions.push('What evidence supports your conclusion?')
  }

  if (!/alternative|however|although|option|other/.test(text)) {
    questions.push('What alternative explanations or solutions did you consider?')
  }

  if (!/assume|assumption|hypothesis/.test(text)) {
    questions.push('What assumptions are you making, and how could you test them?')
  }

  questions.push(
    `How does your solution address the learning objective: ${objective}?`,
  )

  return questions.slice(0, 4)
}
