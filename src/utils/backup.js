export const GRADE_TABLE_KEY = 'pes_grade_table_v1';
const BACKUP_VERSION = '3.0';

export function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

const numericInput = value => value === '' || (
  (typeof value === 'string' || typeof value === 'number') &&
  String(value).trim() !== '' && Number.isFinite(Number(value))
);
const recordOf = check => value => isRecord(value) && Object.values(value).every(check);
const numericFields = recordOf(numericInput);
const oneOf = (...options) => value => options.includes(value);
const isoDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);

const settings = {
  pes_cgpa_semesters: value => Array.isArray(value) && value.every(row =>
    isRecord(row) && Number.isInteger(row.id) && numericInput(row.sgpa) && numericInput(row.credits)),
  pes_cgpa_excluded_sems: recordOf(value => typeof value === 'boolean'),
  pes_reverse_locked_subjects: numericFields,
  pes_attendance_mode_status: numericFields,
  pes_attendance_mode_classes_left: numericFields,
  pes_attendance_mode_semester: numericFields,
  pes_attendance_mode_weekly: numericFields,
  pes_attendance_mode_miss_planner: numericFields,
  pes_attendance_manual_overrides: recordOf(numericFields),
  [GRADE_TABLE_KEY]: value => isRecord(value) &&
    oneOf('ESA', 'ISA 2')(value.exam) &&
    oneOf('E', 'D', 'C', 'B', 'A', 'S', 'all')(value.esaGrade) &&
    oneOf('E', 'D', 'all')(value.isa2Grade),
};

const textSettings = {
  pes_cgpa_target: numericInput,
  pes_reverse_target_sgpa: numericInput,
  pes_attendance_custom_end_date: value => value === '' || isoDate(value),
  pes_theme_v2: oneOf('light', 'dark'),
  pes_amoled_v1: oneOf('0', '1'),
  pes_layout_v1: oneOf('cards', 'classic'),
};

function savedExamPlans(value) {
  return Array.isArray(value) && value.every(plan => plan === null || (
    isRecord(plan) && typeof plan.name === 'string' && numericInput(plan.sgpa) &&
    numericInput(plan.credits) && Array.isArray(plan.rows) && plan.rows.every(isRecord)
  ));
}

function savedClassPlan(value) {
  return isRecord(value) &&
    (value.once === undefined || recordOf(isoDate)(value.once)) &&
    (value.dates === undefined || recordOf(day => isRecord(day) &&
      (day.states === undefined || recordOf(oneOf('skip', 'attend', 'cancelled'))(day.states)) &&
      (day.extra === undefined || (Array.isArray(day.extra) && day.extra.every(isRecord)))
    )(value.dates));
}

function validatorFor(key, prefix, check) {
  if (!key.startsWith(prefix)) return null;
  try {
    return Array.isArray(JSON.parse(key.slice(prefix.length))) ? check : null;
  } catch {
    return null;
  }
}

function settingFor(key) {
  if (Object.hasOwn(textSettings, key)) return { raw: true, validate: textSettings[key] };
  if (Object.hasOwn(settings, key)) return { validate: settings[key] };
  const validate = validatorFor(key, 'pes_exam_plans_v1:', savedExamPlans)
    || validatorFor(key, 'pes_class_plan_v1:', savedClassPlan);
  return validate ? { validate } : null;
}

export function makeBackup(storage, subjects, marks) {
  const savedSettings = {};
  for (let index = 0; index < storage.length; index++) {
    const key = storage.key(index);
    const setting = key && settingFor(key);
    if (!setting) continue;
    const raw = storage.getItem(key);
    try {
      const value = setting.raw ? raw : JSON.parse(raw);
      if (setting.validate(value)) savedSettings[key] = value;
    } catch {
      // Skip an unreadable local setting so the rest remains recoverable.
    }
  }
  return { version: BACKUP_VERSION, exportedAt: new Date().toISOString(), subjects, marks, settings: savedSettings };
}

function validSubject(subject) {
  return isRecord(subject) &&
    (subject.id == null || typeof subject.id === 'string' || Number.isFinite(subject.id)) &&
    (subject.customConfig == null || (isRecord(subject.customConfig) &&
      numericFields(subject.customConfig.weights) &&
      recordOf(value => typeof value === 'string')(subject.customConfig.labels))) &&
    (subject.customGradeMap == null || (Array.isArray(subject.customGradeMap) &&
      subject.customGradeMap.every(grade => isRecord(grade) && typeof grade.grade === 'string' &&
        numericInput(grade.min) && numericInput(grade.gp))));
}

export function readBackup(text) {
  const data = JSON.parse(text);
  if (!isRecord(data) || !Array.isArray(data.subjects) || !data.subjects.every(validSubject) ||
    (data.marks !== undefined && !recordOf(isRecord)(data.marks))) {
    throw new Error('Invalid subjects or marks');
  }
  if (data.version !== BACKUP_VERSION) {
    if (!data.subjects.length || data.settings !== undefined || (data.version != null && !oneOf('1.0', '2.0')(data.version))) {
      throw new Error('Unsupported backup version');
    }
    return { ...data, settings: null };
  }
  if (!isRecord(data.settings)) throw new Error('Invalid settings');
  for (const [key, value] of Object.entries(data.settings)) {
    const setting = settingFor(key);
    if (!setting || !setting.validate(value)) throw new Error('Invalid calculator setting');
  }
  return data;
}

export function restoreBackup(storage, { subjects, marks, settings: savedSettings }) {
  const entries = [
    ['pes_subjects', JSON.stringify(subjects)],
    ['pes_marks', JSON.stringify(marks)],
    ...Object.entries(savedSettings).map(([key, value]) => [
      key, settingFor(key).raw ? String(value) : JSON.stringify(value),
    ]),
  ];
  const previous = new Map(entries.map(([key]) => [key, storage.getItem(key)]));
  const written = [];
  try {
    for (const [key, value] of entries) {
      storage.setItem(key, value);
      written.push(key);
    }
  } catch (error) {
    for (const key of written.reverse()) {
      const value = previous.get(key);
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, value);
    }
    throw error;
  }
}
