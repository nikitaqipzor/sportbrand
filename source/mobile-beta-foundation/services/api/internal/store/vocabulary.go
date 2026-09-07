package store

// Product vocabulary: the words the profile domain needs in order to ask its
// questions.
//
// These codes are not imported content. They exist before any exercise is
// loaded, and what the onboarding can offer must not depend on how narrow an
// import was — the day the catalogue held one sport and no joints, the sports
// screen offered a single answer and the injuries screen offered none.
//
// PostgreSQL gets them from migrations 0006 and 0007; the in-memory store gets
// them from this list at construction, so a server started with
// ATHLETICA_STORE_DRIVER=memory asks the same questions as a real one. Two
// representations of one vocabulary is a drift risk, so
// TestProductVocabularyMatchesMigrations compares them row by row and fails if
// they disagree.
var ProductVocabulary = []ExerciseCode{
	// The five goals of prototype screen 2 (migration 0006).
	{Kind: CodeTrainingGoal, Code: "get-stronger", NameRu: "Стать сильнее", NameEn: "Get stronger", SortOrder: 1},
	{Kind: CodeTrainingGoal, Code: "build-muscle", NameRu: "Набрать мышечную массу", NameEn: "Build muscle", SortOrder: 2},
	{Kind: CodeTrainingGoal, Code: "improve-endurance", NameRu: "Улучшить выносливость", NameEn: "Improve endurance", SortOrder: 3},
	{Kind: CodeTrainingGoal, Code: "prepare-for-event", NameRu: "Подготовиться к событию", NameEn: "Prepare for an event", SortOrder: 4},
	{Kind: CodeTrainingGoal, Code: "return-to-form", NameRu: "Вернуться в форму", NameEn: "Return to form", SortOrder: 5},

	// Sports (migration 0007). A person may say they swim long before the app
	// can log a swim; an unanswerable question is worse than an honest "not yet".
	{Kind: CodeSport, Code: "strength", NameRu: "Тренажёрный зал", NameEn: "Gym", SortOrder: 1},
	{Kind: CodeSport, Code: "swimming", NameRu: "Плавание", NameEn: "Swimming", SortOrder: 2},
	{Kind: CodeSport, Code: "cycling", NameRu: "Велосипед", NameEn: "Cycling", SortOrder: 3},
	{Kind: CodeSport, Code: "basketball", NameRu: "Баскетбол", NameEn: "Basketball", SortOrder: 4},
	{Kind: CodeSport, Code: "running", NameRu: "Бег", NameEn: "Running", SortOrder: 5},
	{Kind: CodeSport, Code: "football", NameRu: "Футбол", NameEn: "Football", SortOrder: 6},
	{Kind: CodeSport, Code: "tennis", NameRu: "Теннис", NameEn: "Tennis", SortOrder: 7},
	{Kind: CodeSport, Code: "martial-arts", NameRu: "Единоборства", NameEn: "Martial arts", SortOrder: 8},
	{Kind: CodeSport, Code: "yoga", NameRu: "Йога", NameEn: "Yoga", SortOrder: 9},
	{Kind: CodeSport, Code: "other-sport", NameRu: "Другое", NameEn: "Other", SortOrder: 99},

	// Joints (migration 0007). Body parts, not diagnoses: the row records where
	// it hurts and nothing turns that into a medical claim.
	{Kind: CodeJoint, Code: "neck", NameRu: "Шея", NameEn: "Neck", SortOrder: 1},
	{Kind: CodeJoint, Code: "shoulder", NameRu: "Плечо", NameEn: "Shoulder", SortOrder: 2},
	{Kind: CodeJoint, Code: "elbow", NameRu: "Локоть", NameEn: "Elbow", SortOrder: 3},
	{Kind: CodeJoint, Code: "wrist", NameRu: "Запястье", NameEn: "Wrist", SortOrder: 4},
	{Kind: CodeJoint, Code: "thoracic-spine", NameRu: "Грудной отдел спины", NameEn: "Thoracic spine", SortOrder: 5},
	{Kind: CodeJoint, Code: "lower-back", NameRu: "Поясница", NameEn: "Lower back", SortOrder: 6},
	{Kind: CodeJoint, Code: "hip", NameRu: "Тазобедренный сустав", NameEn: "Hip", SortOrder: 7},
	{Kind: CodeJoint, Code: "knee", NameRu: "Колено", NameEn: "Knee", SortOrder: 8},
	{Kind: CodeJoint, Code: "ankle", NameRu: "Голеностоп", NameEn: "Ankle", SortOrder: 9},
	{Kind: CodeJoint, Code: "foot", NameRu: "Стопа", NameEn: "Foot", SortOrder: 10},
}
