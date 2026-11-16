import * as daily from '../services/daily.service.js';
import * as dashboard from '../services/dashboard.service.js';
import * as fitness from '../services/fitness.service.js';
import { memberStreak } from '../services/streak.service.js';
import { sendSuccess } from '../utils/response.js';

const uid = (req) => req.user.id;
const q = (req) => req.validated.query;
const b = (req) => req.validated.body;
const id = (req) => req.validated.params.id;

const list = (fn) => async (req, res) => {
  const { items, meta } = await fn(uid(req), q(req));
  return sendSuccess(res, { data: items, meta });
};

export const dashboardOverview = async (req, res) => sendSuccess(res, { data: await dashboard.memberDashboard(uid(req)) });
export const streak = async (req, res) => sendSuccess(res, { data: await memberStreak(uid(req)) });
export const activity = async (req, res) => sendSuccess(res, { data: await dashboard.activityTimeline(uid(req), q(req)) });

export const recommendations = async (req, res) => sendSuccess(res, { data: await fitness.recommendForUser(uid(req), q(req)) });

export const listGoals = list(fitness.listGoals);
export const createGoal = async (req, res) => sendSuccess(res, { status: 201, message: 'Goal created', data: await fitness.createGoal(uid(req), b(req)) });
export const updateGoal = async (req, res) => sendSuccess(res, { message: 'Goal updated', data: await fitness.updateGoal(uid(req), id(req), b(req)) });
export const deleteGoal = async (req, res) => {
  await fitness.deleteGoal(uid(req), id(req));
  return sendSuccess(res, { message: 'Goal deleted' });
};

export const listExercises = list(fitness.listExercises);
export const createExercise = async (req, res) => sendSuccess(res, { status: 201, message: 'Exercise added to your library', data: await fitness.createExercise(uid(req), b(req)) });
export const deleteExercise = async (req, res) => {
  await fitness.deleteExercise(uid(req), id(req));
  return sendSuccess(res, { message: 'Exercise removed' });
};

export const listWorkouts = list(fitness.listWorkouts);
export const getWorkout = async (req, res) => sendSuccess(res, { data: await fitness.getWorkout(uid(req), id(req)) });
export const createWorkout = async (req, res) => sendSuccess(res, { status: 201, message: 'Workout logged', data: await fitness.createWorkout(uid(req), b(req)) });
export const updateWorkout = async (req, res) => sendSuccess(res, { message: 'Workout updated', data: await fitness.updateWorkout(uid(req), id(req), b(req)) });
export const deleteWorkout = async (req, res) => {
  await fitness.deleteWorkout(uid(req), id(req));
  return sendSuccess(res, { message: 'Workout deleted' });
};
export const workoutStats = async (req, res) => sendSuccess(res, { data: await fitness.workoutStats(uid(req), q(req)) });

export const listMeasurements = list(fitness.listMeasurements);
export const measurementSeries = async (req, res) => sendSuccess(res, { data: await fitness.measurementSeries(uid(req), q(req)) });
export const createMeasurement = async (req, res) => sendSuccess(res, { status: 201, message: 'Measurement recorded', data: await fitness.createMeasurement(uid(req), b(req)) });
export const updateMeasurement = async (req, res) => sendSuccess(res, { message: 'Measurement updated', data: await fitness.updateMeasurement(uid(req), id(req), b(req)) });
export const deleteMeasurement = async (req, res) => {
  await fitness.deleteMeasurement(uid(req), id(req));
  return sendSuccess(res, { message: 'Measurement deleted' });
};

export const listNutritionLogs = list(fitness.listNutritionLogs);
export const nutritionSummary = async (req, res) => sendSuccess(res, { data: await fitness.nutritionDailySummary(uid(req), q(req)) });
export const createNutritionLog = async (req, res) => sendSuccess(res, { status: 201, message: 'Meal logged', data: await fitness.createNutritionLog(uid(req), b(req)) });
export const updateNutritionLog = async (req, res) => sendSuccess(res, { message: 'Meal updated', data: await fitness.updateNutritionLog(uid(req), id(req), b(req)) });
export const deleteNutritionLog = async (req, res) => {
  await fitness.deleteNutritionLog(uid(req), id(req));
  return sendSuccess(res, { message: 'Meal deleted' });
};

export const checkInGoal = async (req, res) => sendSuccess(res, { message: 'Check-in saved', data: await fitness.checkInGoal(uid(req), id(req), b(req)) });
export const water = async (req, res) => sendSuccess(res, { data: await daily.getWater(uid(req)) });
export const setWater = async (req, res) => sendSuccess(res, { message: 'Water updated', data: await daily.setWater(uid(req), b(req).glasses) });
export const nudges = async (req, res) => sendSuccess(res, { data: await daily.memberNudges(uid(req)) });
export const exerciseHistory = async (req, res) => sendSuccess(res, { data: await daily.exerciseHistory(uid(req), q(req).name) });
export const recentFoods = async (req, res) => sendSuccess(res, { data: await daily.recentFoods(uid(req)) });
export const copyYesterday = async (req, res) => sendSuccess(res, { message: 'Yesterday’s meals copied', data: await daily.copyYesterday(uid(req)) });
export const listFavorites = async (req, res) => sendSuccess(res, { data: await daily.listFavorites(uid(req)) });
export const saveFavorite = async (req, res) => sendSuccess(res, { status: 201, message: 'Saved to favourites', data: await daily.saveFavorite(uid(req), b(req)) });
export const deleteFavorite = async (req, res) => {
  await daily.deleteFavorite(uid(req), id(req));
  return sendSuccess(res, { message: 'Favourite removed' });
};
export const listRoutines = async (req, res) => sendSuccess(res, { data: await daily.listRoutines(uid(req)) });
export const createRoutine = async (req, res) => sendSuccess(res, { status: 201, message: 'Routine saved', data: await daily.createRoutine(uid(req), b(req)) });
export const updateRoutine = async (req, res) => sendSuccess(res, { message: 'Routine updated', data: await daily.updateRoutine(uid(req), id(req), b(req)) });
export const deleteRoutine = async (req, res) => {
  await daily.deleteRoutine(uid(req), id(req));
  return sendSuccess(res, { message: 'Routine deleted' });
};
export const listBookmarks = async (req, res) => sendSuccess(res, { data: await daily.listBookmarks(uid(req)) });
export const toggleBookmark = async (req, res) => sendSuccess(res, { data: await daily.toggleBookmark(uid(req), b(req)) });
