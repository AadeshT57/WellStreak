import { Router } from 'express';
import * as ctrl from '../controllers/fitness.controller.js';
import { authenticate } from '../middleware/auth.js';
import { idParams, validate } from '../middleware/validate.js';
import * as v from '../validators/fitness.validators.js';

// Personal fitness data is always scoped to the authenticated user; any account can track itself.
const router = Router();
router.use(authenticate);

router.get('/dashboard', ctrl.dashboardOverview);
router.get('/streak', ctrl.streak);
router.get('/activity', validate({ query: v.activityQuery }), ctrl.activity);

router.get('/goals', validate({ query: v.listQuery }), ctrl.listGoals);
router.post('/goals', validate({ body: v.goalSchema }), ctrl.createGoal);
router.patch('/goals/:id', validate({ params: idParams, body: v.goalUpdateSchema }), ctrl.updateGoal);
router.delete('/goals/:id', validate({ params: idParams }), ctrl.deleteGoal);

router.get('/exercises', validate({ query: v.exerciseQuery }), ctrl.listExercises);
router.post('/exercises', validate({ body: v.exerciseSchema }), ctrl.createExercise);
router.delete('/exercises/:id', validate({ params: idParams }), ctrl.deleteExercise);

router.get('/workouts', validate({ query: v.listQuery }), ctrl.listWorkouts);
router.get('/workouts/stats', validate({ query: v.statsQuery }), ctrl.workoutStats);
router.get('/workouts/:id', validate({ params: idParams }), ctrl.getWorkout);
router.post('/workouts', validate({ body: v.workoutSchema }), ctrl.createWorkout);
router.patch('/workouts/:id', validate({ params: idParams, body: v.workoutUpdateSchema }), ctrl.updateWorkout);
router.delete('/workouts/:id', validate({ params: idParams }), ctrl.deleteWorkout);

router.get('/measurements', validate({ query: v.listQuery }), ctrl.listMeasurements);
router.get('/measurements/series', validate({ query: v.listQuery }), ctrl.measurementSeries);
router.post('/measurements', validate({ body: v.measurementSchema }), ctrl.createMeasurement);
router.patch('/measurements/:id', validate({ params: idParams, body: v.measurementUpdateSchema }), ctrl.updateMeasurement);
router.delete('/measurements/:id', validate({ params: idParams }), ctrl.deleteMeasurement);

router.get('/nutrition-logs', validate({ query: v.listQuery }), ctrl.listNutritionLogs);
router.get('/nutrition-logs/summary', validate({ query: v.listQuery }), ctrl.nutritionSummary);
router.post('/nutrition-logs', validate({ body: v.nutritionLogSchema }), ctrl.createNutritionLog);
router.patch('/nutrition-logs/:id', validate({ params: idParams, body: v.nutritionLogUpdateSchema }), ctrl.updateNutritionLog);
router.delete('/nutrition-logs/:id', validate({ params: idParams }), ctrl.deleteNutritionLog);

export default router;
