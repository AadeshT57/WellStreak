import { MealPlan, Workout, WorkoutPlan } from '../models/index.js';
import { ApiError } from '../utils/ApiError.js';
import { getClientConnection } from './access.service.js';
import { notify } from './notification.service.js';

/** `kind` is "workout" (trainers) or "meal" (nutritionists). */
const modelFor = (kind) => (kind === 'workout' ? WorkoutPlan : MealPlan);
const proTypeFor = (kind) => (kind === 'workout' ? 'trainer' : 'nutritionist');
const PLAN_FIELDS = {
  workout: ['name', 'description', 'durationWeeks', 'frequencyPerWeek', 'exercises', 'notes'],
  meal: ['name', 'description', 'durationDays', 'meals', 'instructions', 'dietaryNotes'],
};
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k] !== undefined).map((k) => [k, obj[k]]));

/* ============================ Templates (professional library) ============================ */
export function listTemplates(userId, kind) {
  return modelFor(kind).find({ createdBy: userId, isTemplate: true, status: { $ne: 'archived' } }).sort({ updatedAt: -1 }).lean();
}

export function createTemplate(userId, kind, body) {
  return modelFor(kind).create({ ...pick(body, PLAN_FIELDS[kind]), createdBy: userId, isTemplate: true });
}

async function ownedPlan(userId, kind, id) {
  const plan = await modelFor(kind).findOne({ _id: id, createdBy: userId });
  if (!plan) throw ApiError.notFound('Plan not found');
  return plan;
}

export async function getOwnedPlan(userId, kind, id) {
  return ownedPlan(userId, kind, id);
}

export async function updateOwnedPlan(userId, kind, id, body) {
  const plan = await ownedPlan(userId, kind, id);
  for (const [k, v] of Object.entries(pick(body, [...PLAN_FIELDS[kind], 'status']))) plan.set(k, v);
  await plan.save();
  if (!plan.isTemplate && plan.assignedTo) {
    await notify({ userId: plan.assignedTo, type: 'plan.updated', category: 'plan', title: `Your plan "${plan.name}" was updated`, link: `/app/plans/${kind}/${plan._id}` });
  }
  return plan;
}

export async function deleteTemplate(userId, kind, id) {
  const plan = await ownedPlan(userId, kind, id);
  if (!plan.isTemplate) throw ApiError.badRequest('Assigned plans cannot be deleted; archive them instead');
  await plan.deleteOne();
}

/* ============================ Assignment ============================ */
export async function assignPlan(pro, kind, memberId, { templateId, plan: inline, startDate }) {
  const proType = proTypeFor(kind);
  if (!pro.roles.includes(proType)) throw ApiError.forbidden();
  await getClientConnection(pro.id, memberId, proType);

  let source = inline;
  if (templateId) {
    const template = await modelFor(kind).findOne({ _id: templateId, createdBy: pro.id, isTemplate: true }).lean();
    if (!template) throw ApiError.notFound('Template not found');
    source = template;
  }
  const assigned = await modelFor(kind).create({
    ...pick(source, PLAN_FIELDS[kind]),
    createdBy: pro.id,
    isTemplate: false,
    assignedTo: memberId,
    sourceTemplate: templateId,
    startDate: startDate || new Date(),
    status: 'active',
  });
  await notify({
    userId: memberId,
    type: `plan.${kind}_assigned`,
    category: 'plan',
    title: `${pro.name} assigned you a ${kind} plan`,
    body: assigned.name,
    link: `/app/plans/${kind}/${assigned._id}`,
  });
  return assigned;
}

/* ============================ Member view ============================ */
export function listMyPlans(userId, kind) {
  return modelFor(kind).find({ assignedTo: userId }).populate('createdBy', 'name').sort({ status: 1, createdAt: -1 }).lean();
}

export async function getMyPlan(userId, kind, id) {
  const plan = await modelFor(kind).findOne({ _id: id, assignedTo: userId }).populate('createdBy', 'name').lean();
  if (!plan) throw ApiError.notFound('Plan not found');
  return plan;
}

export async function completeWorkoutDay(userId, id, { day, workoutId, note }) {
  const plan = await WorkoutPlan.findOne({ _id: id, assignedTo: userId, status: 'active' });
  if (!plan) throw ApiError.notFound('Active plan not found');
  if (workoutId && !(await Workout.exists({ _id: workoutId, user: userId }))) throw ApiError.badRequest('Workout not found');
  plan.completions.push({ date: new Date(), day, workout: workoutId, note });
  await plan.save();
  await notify({ userId: plan.createdBy, type: 'plan.completion', category: 'plan', title: 'A client completed a plan session', body: `${plan.name}${day ? ` — day ${day}` : ''}`, link: `/app/trainer/clients/${userId}` });
  return plan;
}
