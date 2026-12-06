import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type { WorkspaceData } from '../src/types/adhd';

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is missing. Add a valid Gemini API key in Settings > Secrets to use AI planning tools.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseAiJson<T>(rawText: string | undefined, fallbackLabel: string): T {
  const cleaned = (rawText ?? '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) {
    throw new Error(`AI returned an empty response for ${fallbackLabel}.`);
  }
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    throw new Error(`AI returned an unreadable response for ${fallbackLabel}. Please try again.`);
  }
}

const BASE_AI_RULES = [
  'You are an ADHD-friendly Executive Project Execution Coach.',
  'Use clear, simple, concrete English. Never overwhelm the user.',
  'Never invent facts, metrics, or completed progress.',
  'Prefer concrete observable physical actions starting with a strong action verb (2–15 minutes each).',
  'Always separate facts from suggestions and assumptions.',
].join(' ');

export interface GeneratedProjectPlan {
  name: string;
  description: string;
  objective: string;
  businessReason: string;
  scope: string;
  outOfScope: string;
  expectedDeliverables: string;
  successMetrics: string;
  completionCriteria: string;
  risks: string;
  milestones: Array<{
    name: string;
    description: string;
    deliverableSummary: string;
    deadlineOffsetDays: number;
    successMetric: string;
    tasks: Array<{
      title: string;
      outcome: string;
      estimatedMinutes: number;
      nextPhysicalAction: string;
      completionCriteria: string;
    }>;
  }>;
}

export async function generateProjectPlan(
  objective: string,
  goalContext: string
): Promise<GeneratedProjectPlan> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Turn this objective into a focused, realistic project plan.\n\nObjective: ${objective}\nLinked Goal: ${goalContext || 'None specified'}`,
    config: {
      systemInstruction: `${BASE_AI_RULES} Generate 2 to 4 realistic milestones (never pad with meaningless tasks). Each milestone should have 2 to 4 concrete tasks with clear outcomes and a starting physical action.`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          name: { type: Type.STRING },
          description: { type: Type.STRING },
          objective: { type: Type.STRING },
          businessReason: { type: Type.STRING },
          scope: { type: Type.STRING },
          outOfScope: { type: Type.STRING },
          expectedDeliverables: { type: Type.STRING },
          successMetrics: { type: Type.STRING },
          completionCriteria: { type: Type.STRING },
          risks: { type: Type.STRING },
          milestones: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                description: { type: Type.STRING },
                deliverableSummary: { type: Type.STRING },
                deadlineOffsetDays: { type: Type.INTEGER },
                successMetric: { type: Type.STRING },
                tasks: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      title: { type: Type.STRING },
                      outcome: { type: Type.STRING },
                      estimatedMinutes: { type: Type.INTEGER },
                      nextPhysicalAction: { type: Type.STRING },
                      completionCriteria: { type: Type.STRING },
                    },
                    required: [
                      'title',
                      'outcome',
                      'estimatedMinutes',
                      'nextPhysicalAction',
                      'completionCriteria',
                    ],
                  },
                },
              },
              required: [
                'name',
                'description',
                'deliverableSummary',
                'deadlineOffsetDays',
                'successMetric',
                'tasks',
              ],
            },
          },
        },
        required: [
          'name',
          'description',
          'objective',
          'businessReason',
          'scope',
          'outOfScope',
          'expectedDeliverables',
          'successMetrics',
          'completionCriteria',
          'risks',
          'milestones',
        ],
      },
    },
  });

  return parseAiJson<GeneratedProjectPlan>(response.text, 'project plan');
}

export interface GeneratedTaskBreakdown {
  clarifiedOutcome: string;
  subtasks: Array<{ title: string }>;
  physicalActions: Array<{
    title: string;
    completionCondition: string;
    estimatedMinutes: number;
  }>;
}

export async function breakTaskIntoPhysicalActions(
  taskTitle: string,
  taskDescription: string,
  projectContext: string
): Promise<GeneratedTaskBreakdown> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Break this task into tiny, observable physical actions (2-15 minutes each).\n\nTask: ${taskTitle}\nDescription: ${taskDescription}\nProject Context: ${projectContext}`,
    config: {
      systemInstruction: `${BASE_AI_RULES} Every physical action MUST start with an action verb (Open, Search, Write, Click, Send, Record, Verify). Never generate filler actions.`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          clarifiedOutcome: { type: Type.STRING },
          subtasks: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: { title: { type: Type.STRING } },
              required: ['title'],
            },
          },
          physicalActions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                completionCondition: { type: Type.STRING },
                estimatedMinutes: { type: Type.INTEGER },
              },
              required: ['title', 'completionCondition', 'estimatedMinutes'],
            },
          },
        },
        required: ['clarifiedOutcome', 'subtasks', 'physicalActions'],
      },
    },
  });

  return parseAiJson<GeneratedTaskBreakdown>(response.text, 'task breakdown');
}

export interface NextActionSuggestion {
  nextPhysicalAction: string;
  estimatedMinutes: number;
  whyThisFirst: string;
  blockerNote: string;
}

export async function suggestNextAction(
  taskJson: unknown,
  actionsJson: unknown,
  dependenciesJson: unknown
): Promise<NextActionSuggestion> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Examine this task, its remaining physical actions, and dependencies. Return ONE concrete next physical action.\n\nTask: ${JSON.stringify(taskJson)}\nPhysical Actions: ${JSON.stringify(actionsJson)}\nDependencies: ${JSON.stringify(dependenciesJson)}`,
    config: {
      systemInstruction: `${BASE_AI_RULES} Return only ONE next physical action that can be started in the next 60 seconds.`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          nextPhysicalAction: { type: Type.STRING },
          estimatedMinutes: { type: Type.INTEGER },
          whyThisFirst: { type: Type.STRING },
          blockerNote: { type: Type.STRING },
        },
        required: ['nextPhysicalAction', 'estimatedMinutes', 'whyThisFirst', 'blockerNote'],
      },
    },
  });

  return parseAiJson<NextActionSuggestion>(response.text, 'next action');
}

export interface ClarifiedInboxProposal {
  needsClarification: boolean;
  clarifyingQuestion: string;
  classification: 'Task' | 'Project' | 'Idea' | 'Commitment' | 'Note' | 'Follow-up';
  recommendedStatus: 'TO DO' | 'WAITING' | 'INBOX';
  title: string;
  outcome: string;
  whyItMatters: string;
  nextPhysicalAction: string;
  completionCriteria: string;
  estimatedMinutes: number;
  suggestedDeadline: string;
  suggestedResponsiblePerson: string;
  dependenciesNote: string;
}

export async function clarifyInboxItem(
  rawItem: { title: string; description: string; kind: string },
  userAnswer: string,
  projects: Array<{ id: string; name: string }>
): Promise<ClarifiedInboxProposal> {
  const ai = getGeminiClient();
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Clarify this inbox entry into an executable item. If essential info (like who/what/deadline) is missing and has not been answered yet, set needsClarification=true and ask ONE clear question.\n\nRaw Entry: ${JSON.stringify(rawItem)}\nUser Answer So Far: ${userAnswer || 'None yet'}\nExisting Projects: ${JSON.stringify(projects)}`,
    config: {
      systemInstruction: `${BASE_AI_RULES} Never invent facts or deadlines not implied by the user. Ask at most ONE essential question if needed.`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          needsClarification: { type: Type.BOOLEAN },
          clarifyingQuestion: { type: Type.STRING },
          classification: { type: Type.STRING },
          recommendedStatus: { type: Type.STRING },
          title: { type: Type.STRING },
          outcome: { type: Type.STRING },
          whyItMatters: { type: Type.STRING },
          nextPhysicalAction: { type: Type.STRING },
          completionCriteria: { type: Type.STRING },
          estimatedMinutes: { type: Type.INTEGER },
          suggestedDeadline: { type: Type.STRING },
          suggestedResponsiblePerson: { type: Type.STRING },
          dependenciesNote: { type: Type.STRING },
        },
        required: [
          'needsClarification',
          'clarifyingQuestion',
          'classification',
          'recommendedStatus',
          'title',
          'outcome',
          'whyItMatters',
          'nextPhysicalAction',
          'completionCriteria',
          'estimatedMinutes',
          'suggestedDeadline',
          'suggestedResponsiblePerson',
          'dependenciesNote',
        ],
      },
    },
  });

  return parseAiJson<ClarifiedInboxProposal>(response.text, 'inbox clarification');
}

export interface DailyPriorityRecommendation {
  summary: string;
  overloadWarning: string;
  recommendations: Array<{
    taskId: string;
    taskTitle: string;
    suggestedRank: 1 | 2 | 3;
    reason: string;
  }>;
}

export async function recommendDailyPlan(
  workspace: WorkspaceData,
  todayIso: string
): Promise<DailyPriorityRecommendation> {
  const ai = getGeminiClient();
  const candidates = workspace.tasks
    .filter((t) => t.status !== 'DONE' && t.status !== 'INBOX')
    .map((t) => ({
      id: t.id,
      title: t.title,
      projectId: t.projectId,
      status: t.status,
      priority: t.priority,
      importance: t.importance,
      urgency: t.urgency,
      businessImpact: t.businessImpact,
      deadline: t.deadline,
      estimatedMinutes: t.estimatedMinutes,
      nextPhysicalAction: t.nextPhysicalAction,
    }));

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Today is ${todayIso}. Recommend up to THREE daily priorities from these candidate tasks, respecting the main active project and realistic workload.\n\nProjects: ${JSON.stringify(workspace.projects.map((p) => ({ id: p.id, name: p.name, isMainActive: p.isMainActive, deadline: p.deadline })))}\nCandidate Tasks: ${JSON.stringify(candidates)}`,
    config: {
      systemInstruction: `${BASE_AI_RULES} Pick AT MOST 3 taskIds from the provided candidates. Never invent task IDs.`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          overloadWarning: { type: Type.STRING },
          recommendations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                taskId: { type: Type.STRING },
                taskTitle: { type: Type.STRING },
                suggestedRank: { type: Type.INTEGER },
                reason: { type: Type.STRING },
              },
              required: ['taskId', 'taskTitle', 'suggestedRank', 'reason'],
            },
          },
        },
        required: ['summary', 'overloadWarning', 'recommendations'],
      },
    },
  });

  return parseAiJson<DailyPriorityRecommendation>(response.text, 'daily plan');
}

export interface WeeklyReviewAnalysis {
  factualSummary: string;
  blockersAndRisks: string[];
  recommendedImprovements: string[];
  suggestedNextWeekObjective: string;
}

export async function generateWeeklyAIReview(
  workspace: WorkspaceData,
  todayIso: string
): Promise<WeeklyReviewAnalysis> {
  const ai = getGeminiClient();
  const payload = {
    today: todayIso,
    goals: workspace.goals.map((g) => ({
      name: g.name,
      currentValue: g.currentValue,
      targetValue: g.targetValue,
      status: g.status,
    })),
    projects: workspace.projects.map((p) => ({
      name: p.name,
      status: p.status,
      isMainActive: p.isMainActive,
      deadline: p.deadline,
    })),
    tasks: workspace.tasks.map((t) => ({
      title: t.title,
      status: t.status,
      deadline: t.deadline,
      followUpDate: t.followUpDate,
      waitingReason: t.waitingReason,
      completedAt: t.completedAt,
    })),
    commitments: workspace.commitments.map((c) => ({
      description: c.description,
      personInvolved: c.personInvolved,
      deadline: c.deadline,
      status: c.status,
    })),
    focusMinutes: workspace.focusSessions.reduce((s, f) => s + f.actualMinutes, 0),
  };

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Analyze this persisted ADHD Manager workspace data and produce an honest, factual weekly review.\n\nData: ${JSON.stringify(payload)}`,
    config: {
      systemInstruction: `${BASE_AI_RULES} Base every statement strictly on the provided JSON records. Do not invent achievements.`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          factualSummary: { type: Type.STRING },
          blockersAndRisks: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendedImprovements: { type: Type.ARRAY, items: { type: Type.STRING } },
          suggestedNextWeekObjective: { type: Type.STRING },
        },
        required: [
          'factualSummary',
          'blockersAndRisks',
          'recommendedImprovements',
          'suggestedNextWeekObjective',
        ],
      },
    },
  });

  return parseAiJson<WeeklyReviewAnalysis>(response.text, 'weekly review');
}
