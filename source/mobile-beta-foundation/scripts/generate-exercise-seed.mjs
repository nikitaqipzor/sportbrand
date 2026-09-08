import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import process from "node:process";
import { fileURLToPath, pathToFileURL } from "node:url";

const DICTIONARY_FILES = {
  sport: "sports.json",
  section: "sections.json",
  equipment: "equipment.json",
  muscle: "muscle-groups.json",
  difficulty: "levels.json",
  movement_pattern: "movement-patterns.json",
  goal_tag: "load-targets.json",
};

const asString = (value) => (value == null ? "" : String(value).trim());
const asList = (value) => (Array.isArray(value) ? value.filter(Boolean) : []);
const rangeMin = (value) => value?.min ?? value?.max ?? null;
const rangeMax = (value) => value?.max ?? value?.min ?? null;
const nullable = (value) => (value == null || value === "" ? undefined : value);

async function readJson(root, relativePath) {
  return JSON.parse(await readFile(new URL(relativePath, root), "utf8"));
}

function requireGeneratedAt(value) {
  if (!value || !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z$/.test(value) || Number.isNaN(Date.parse(value))) {
    throw new Error("generatedAt must be provided as an RFC3339 timestamp");
  }
  return value;
}

function dictionaryEntry(item, sortOrder) {
  return {
    code: item.code,
    nameRu: item.label_ru ?? item.code,
    nameEn: item.label_en ?? "",
    sortOrder,
  };
}

function toDictionary(items) {
  return items
    .filter((item) => item?.code)
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((item, index) => dictionaryEntry(item, index + 1));
}

function toExercise(card) {
  const identity = card.identity;
  const classification = card.classification;
  const anatomy = classification.anatomy;
  const technique = card.technique;
  const programming = card.programming;
  const safety = card.safety;
  const media = card.media;
  const review = card.review;

  return {
    exerciseId: identity.exercise_id,
    slug: identity.slug,
    legacyNumber: identity.legacy_number,
    schemaVersion: 1,
    contentVersion: identity.content_version,
    contentLocale: identity.locale,
    nameRu: identity.name?.ru,
    nameEn: identity.name?.en ?? "",
    aliases: asList(identity.aliases),
    variantOf: nullable(identity.variant_of),
    sport: classification.sport,
    section: classification.section,
    movementPattern: nullable(classification.movement_pattern),
    goalTags: asList(anatomy.primary_targets),
    equipment: asList(classification.equipment),
    difficulty: nullable(classification.difficulty),
    primaryMuscles: asList(anatomy.primary_muscles),
    secondaryMuscles: asList(anatomy.secondary_muscles),
    joints: asList(anatomy.joints),
    laterality: nullable(anatomy.laterality),
    setup: nullable(technique.setup),
    startPosition: nullable(technique.start_position),
    executionSteps: asList(technique.steps),
    keyCues: asList(technique.key_cues),
    breathing: nullable(technique.breathing),
    tempo: nullable(technique.tempo),
    rangeOfMotion: nullable(technique.range_of_motion),
    finishReturn: nullable(technique.finish),
    volumeType: nullable(programming.type),
    setsMin: rangeMin(programming.sets),
    setsMax: rangeMax(programming.sets),
    repsMin: rangeMin(programming.reps),
    repsMax: rangeMax(programming.reps),
    durationMinSeconds: rangeMin(programming.duration_seconds),
    durationMaxSeconds: rangeMax(programming.duration_seconds),
    distanceMinMeters: rangeMin(programming.distance_meters),
    distanceMaxMeters: rangeMax(programming.distance_meters),
    cyclesMin: rangeMin(programming.cycles),
    cyclesMax: rangeMax(programming.cycles),
    restSeconds: rangeMin(programming.rest_seconds),
    intensityType: nullable(programming.intensity?.type),
    intensityMin: rangeMin(programming.intensity),
    intensityMax: rangeMax(programming.intensity),
    stopCondition: nullable(programming.completion_conditions),
    commonErrors: asList(safety.common_errors),
    stopSigns: asList(safety.stop_signals),
    contraindications: asList(safety.limitations),
    regressions: asList(safety.regressions),
    progressions: asList(safety.progressions),
    injuryNotes: nullable(safety.injury_notes),
    mainAssetId: nullable(media.main_asset_id),
    phaseAssetIds: asList(media.phase_asset_ids),
    muscleLayerAssetId: nullable(media.muscle_layer_asset_id),
    animationAssetId: nullable(media.animation_asset_id),
    videoUrl: nullable(media.video_url),
    cameraView: nullable(media.view),
    cropFocalPoint: media.crop == null ? undefined : JSON.stringify(media.crop),
    altText: nullable(media.alt_text),
    mediaRights: nullable(media.license),
    techniqueVersion: nullable(media.technique_version),
    mediaStatus: media.status === "missing" ? "draft" : media.status,
    sources: asList(review.sources),
    reviewers: asList(review.reviewers),
    authorId: nullable(review.author_id),
    editorId: nullable(review.editor_id),
    reviewStatus: review.status,
    reviewedAt: nullable(review.reviewed_at),
    reviewNotes: nullable(review.comment),
    rejectionReason: nullable(review.rejection_reason),
    // The catalog is released for athlete-facing lookup as soon as the
    // identity/classification record is accepted. Expert review and media
    // readiness remain independent, so their draft statuses are preserved.
    publicationStatus: "published",
  };
}

export async function buildSeed({ contentRoot, generatedAt } = {}) {
  const root = contentRoot ?? new URL("../../../content/", import.meta.url);
  const timestamp = requireGeneratedAt(generatedAt);
  const catalog = await readJson(root, "catalog.json");
  const files = (await readdir(new URL("exercises/", root))).filter((file) => file.endsWith(".json")).sort();
  const sections = await Promise.all(files.map((file) => readJson(root, `exercises/${file}`)));
  const cards = sections.flatMap((section) => section.exercises);
  const exercises = cards.map(toExercise).sort((a, b) => a.exerciseId.localeCompare(b.exerciseId));
  if (exercises.length !== catalog.exercise_count) {
    throw new Error(`catalog count ${catalog.exercise_count} does not match cards ${exercises.length}`);
  }

  const dictionaries = {};
  for (const [kind, file] of Object.entries(DICTIONARY_FILES)) {
    const source = await readJson(root, `dictionaries/${file}`);
    dictionaries[kind] = toDictionary(source.items);
  }

  return {
    schemaVersion: 1,
    contentVersion: 1,
    contentLocale: catalog.content_locale,
    generatedAt: timestamp,
    dictionaries,
    exercises,
  };
}

async function main(argv) {
  const generatedAtIndex = argv.indexOf("--generated-at");
  const outputIndex = argv.indexOf("--output");
  const generatedAt = generatedAtIndex >= 0 ? argv[generatedAtIndex + 1] : undefined;
  const output = outputIndex >= 0 ? argv[outputIndex + 1] : "services/api/seed/exercises.generated.json";
  const seed = await buildSeed({ generatedAt });
  const outputPath = path.resolve(process.cwd(), output);
  await writeFile(outputPath, `${JSON.stringify(seed, null, 2)}\n`, "utf8");
  console.log(`Generated ${seed.exercises.length} exercises at ${outputPath}`);
}

if (process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  await main(process.argv.slice(2));
}
