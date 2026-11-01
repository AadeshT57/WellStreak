import ExcelJS from 'exceljs';
import { exportData } from './user.service.js';

function cellValue(value) {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    if (typeof value.toHexString === 'function') return value.toHexString();
    if (Array.isArray(value)) {
      if (value.every((item) => item == null || typeof item !== 'object')) return value.map((item) => (item == null ? '' : String(item))).join(', ');
      return JSON.stringify(value);
    }
    return JSON.stringify(value);
  }
  return value;
}

function addSheet(workbook, name, docs) {
  const sheet = workbook.addWorksheet(String(name).slice(0, 31));
  const list = (Array.isArray(docs) ? docs : docs ? [docs] : []).filter(Boolean);
  const keys = [];
  for (const doc of list) {
    for (const key of Object.keys(doc)) {
      if (key === '__v' || key === 'passwordHash') continue;
      if (!keys.includes(key)) keys.push(key);
    }
  }
  if (!keys.length) {
    sheet.addRow(['No records']);
    return;
  }
  sheet.addRow(keys);
  sheet.getRow(1).font = { bold: true };
  for (const doc of list) sheet.addRow(keys.map((key) => cellValue(doc[key])));
  sheet.columns.forEach((column) => {
    column.width = Math.min(36, Math.max(14, ...(column.values || []).map((value) => String(value ?? '').length)));
  });
}

function addPairSheet(workbook, name, object) {
  const sheet = workbook.addWorksheet(String(name).slice(0, 31));
  sheet.addRow(['Field', 'Value']);
  sheet.getRow(1).font = { bold: true };
  const entries = object && typeof object === 'object' ? Object.entries(object).filter(([key]) => key !== '__v' && key !== 'passwordHash') : [];
  if (!entries.length) {
    sheet.addRow(['No records', '']);
    return;
  }
  for (const [key, value] of entries) sheet.addRow([key, cellValue(value)]);
  sheet.getColumn(1).width = 28;
  sheet.getColumn(2).width = 48;
}

/** One workbook, one sheet per area of the account. */
export async function buildExportWorkbook(userId) {
  const data = await exportData(userId);
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'WellStreak';
  workbook.created = new Date(data.exportedAt);
  addPairSheet(workbook, 'Account', { exportedAt: data.exportedAt, ...data.account });
  addPairSheet(workbook, 'Profile', data.profile);
  addPairSheet(workbook, 'Streak', data.fitness.streak);
  addSheet(workbook, 'Goals', data.fitness.goals);
  addSheet(workbook, 'Workouts', data.fitness.workouts);
  addSheet(workbook, 'Measurements', data.fitness.measurements);
  addSheet(workbook, 'Nutrition', data.fitness.nutritionLogs);
  addSheet(workbook, 'Workout plans', data.fitness.assignedWorkoutPlans);
  addSheet(workbook, 'Meal plans', data.fitness.assignedMealPlans);
  addSheet(workbook, 'Memberships', data.memberships);
  addSheet(workbook, 'Attendance', data.attendance);
  addSheet(workbook, 'Connections', data.connections);
  addSheet(workbook, 'Data access', data.dataAccessGrants);
  addSheet(workbook, 'Bookings', data.bookings);
  addSheet(workbook, 'Notifications', data.notifications);
  addPairSheet(workbook, 'Trainer profile', data.professional.trainer);
  addPairSheet(workbook, 'Nutritionist profile', data.professional.nutritionist);
  addSheet(workbook, 'Verifications', data.professional.verifications);
  addSheet(workbook, 'Gyms', data.ownedGyms);
  return workbook.xlsx.writeBuffer();
}
