package httpapi

import (
	"errors"
	"math"
	"net/http"
	"time"

	"athletica.ai/api/internal/store"
)

// Питание (экран 9).
//
// Прототип показывал «1 840 из 2 650 ккал» и полоски макросов с целями
// 190/75/280. Ни цель дня, ни макросы никто не считал — как и «готовность 78».
// Базы продуктов у проекта тоже нет, поэтому калорийность съеденного сервер не
// придумывает: человек вводит числа с упаковки, если знает их.
//
// Единственное расчётное число здесь — расход в покое по формуле Миффлина —
// Сан Жеора. Оно возвращается только когда в профиле есть все нужные данные, и
// вместе с названием формулы и списком того, из чего оно посчитано: число,
// которое нельзя проверить, в этом продукте не показывается.

type mealBody struct {
	ID       string   `json:"id"`
	Date     string   `json:"date"`
	Slot     string   `json:"slot"`
	Title    string   `json:"title"`
	Kcal     *int     `json:"kcal"`
	ProteinG *float64 `json:"proteinG"`
	FatG     *float64 `json:"fatG"`
	CarbsG   *float64 `json:"carbsG"`
	Note     string   `json:"note"`
}

func toMealBody(m store.MealEntry) mealBody {
	return mealBody{
		ID: m.ID, Date: m.Date.UTC().Format("2006-01-02"), Slot: m.Slot, Title: m.Title,
		Kcal: m.Kcal, ProteinG: m.ProteinG, FatG: m.FatG, CarbsG: m.CarbsG, Note: m.Note,
	}
}

type nutritionTotalsBody struct {
	Kcal     int     `json:"kcal"`
	ProteinG float64 `json:"proteinG"`
	FatG     float64 `json:"fatG"`
	CarbsG   float64 `json:"carbsG"`
	Entries  int     `json:"entries"`
	// WithNumbers — по скольким записям сложены суммы. Без него итог читался
	// бы как весь день, хотя он лишь та его часть, на которую нашлись числа.
	WithNumbers int `json:"entriesWithNumbers"`
}

// restingEnergyBody — расход в покое, а не цель.
//
// Формула названа прямо, и рядом стоит то, из чего она посчитана. Это оценка с
// известной погрешностью, а не рекомендация: сколько человеку есть, приложение
// не знает и не берётся утверждать.
type restingEnergyBody struct {
	Kcal    int    `json:"kcal"`
	Formula string `json:"formula"`
	// Inputs перечисляет использованные значения профиля, чтобы число можно
	// было пересчитать вручную.
	Inputs map[string]float64 `json:"inputs"`
}

type nutritionDayResponse struct {
	Date    string              `json:"date"`
	Meals   []mealBody          `json:"meals"`
	WaterMl int                 `json:"waterMl"`
	Totals  nutritionTotalsBody `json:"totals"`
	// RestingEnergy отсутствует, пока в профиле нет роста, веса, года рождения
	// и пола: посчитать нечем, и подставлять среднее по популяции нельзя.
	RestingEnergy *restingEnergyBody `json:"restingEnergy"`
}

// restingEnergy computes the Mifflin–St Jeor resting metabolic rate.
//
// It needs weight, height, age and sex. Any of them missing means no number at
// all — a figure computed from a population average would be about somebody
// else, not about the person reading it.
func restingEnergy(profile store.Profile, at time.Time) *restingEnergyBody {
	if profile.WeightKg == nil || profile.HeightCm == nil {
		return nil
	}
	age := profile.Age(at)
	if age == nil {
		return nil
	}
	var offset float64
	switch profile.Sex {
	case store.SexMale:
		offset = 5
	case store.SexFemale:
		offset = -161
	default:
		// "Другой" и "не хочу отвечать" — валидные ответы, но у формулы для
		// них нет коэффициента. Честнее не показывать число, чем подставить
		// чужой.
		return nil
	}

	kcal := 10*(*profile.WeightKg) + 6.25*(*profile.HeightCm) - 5*float64(*age) + offset
	if kcal <= 0 {
		return nil
	}
	return &restingEnergyBody{
		Kcal:    int(math.Round(kcal)),
		Formula: "Миффлина — Сан Жеора",
		Inputs: map[string]float64{
			"weightKg": *profile.WeightKg,
			"heightCm": *profile.HeightCm,
			"age":      float64(*age),
		},
	}
}

func (s *Server) nutritionDayBody(r *http.Request, user store.User, day time.Time) (nutritionDayResponse, error) {
	stored, err := s.store.NutritionDay(r.Context(), user.ID, day)
	if err != nil {
		return nutritionDayResponse{}, err
	}
	totals := stored.Totals()

	body := nutritionDayResponse{
		Date:    stored.Date.UTC().Format("2006-01-02"),
		Meals:   make([]mealBody, 0, len(stored.Meals)),
		WaterMl: stored.WaterMl,
		Totals: nutritionTotalsBody{
			Kcal: totals.Kcal, ProteinG: totals.ProteinG, FatG: totals.FatG,
			CarbsG: totals.CarbsG, Entries: totals.Entries, WithNumbers: totals.WithNumbers,
		},
	}
	for _, meal := range stored.Meals {
		body.Meals = append(body.Meals, toMealBody(meal))
	}

	profile, err := s.store.Profile(r.Context(), user.ID)
	if err != nil && !errors.Is(err, store.ErrNotFound) {
		return nutritionDayResponse{}, err
	}
	if err == nil {
		body.RestingEnergy = restingEnergy(profile, s.now())
	}
	return body, nil
}

func (s *Server) handleNutritionDay(w http.ResponseWriter, r *http.Request, user store.User) {
	day, err := s.requestedDay(r.URL.Query().Get("date"))
	if err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "date must be YYYY-MM-DD")
		return
	}
	body, err := s.nutritionDayBody(r, user, day)
	if err != nil {
		s.internal(w, r, "nutrition day failed", err)
		return
	}
	writeJSON(w, s.log, http.StatusOK, body)
}

type addMealRequest struct {
	ID       string   `json:"id"`
	Date     string   `json:"date"`
	Slot     string   `json:"slot"`
	Title    string   `json:"title"`
	Kcal     *int     `json:"kcal"`
	ProteinG *float64 `json:"proteinG"`
	FatG     *float64 `json:"fatG"`
	CarbsG   *float64 `json:"carbsG"`
	Note     string   `json:"note"`
}

func (s *Server) handleAddMeal(w http.ResponseWriter, r *http.Request, user store.User) {
	var req addMealRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}
	if req.ID == "" {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"id is required: the client names the entry so a retry cannot duplicate it")
		return
	}
	day, err := s.requestedDay(req.Date)
	if err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "date must be YYYY-MM-DD")
		return
	}

	saved, created, err := s.store.AddMealEntry(r.Context(), store.MealEntry{
		ID: req.ID, UserID: user.ID, Date: day, Slot: req.Slot, Title: req.Title,
		Kcal: req.Kcal, ProteinG: req.ProteinG, FatG: req.FatG, CarbsG: req.CarbsG,
		Note: req.Note, CreatedAt: s.now(),
	})
	switch {
	case errors.Is(err, store.ErrInvalidValue):
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
			"slot must be one of breakfast, lunch, dinner, snack; title is required; numbers must be plausible")
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "account not found")
	case err != nil:
		s.internal(w, r, "add meal failed", err)
	case created:
		writeJSON(w, s.log, http.StatusCreated, toMealBody(saved))
	default:
		writeJSON(w, s.log, http.StatusOK, toMealBody(saved))
	}
}

func (s *Server) handleDeleteMeal(w http.ResponseWriter, r *http.Request, user store.User) {
	err := s.store.DeleteMealEntry(r.Context(), user.ID, r.PathValue("entryId"))
	switch {
	case errors.Is(err, store.ErrNotFound):
		writeError(w, s.log, http.StatusNotFound, codeNotFound, "entry not found")
	case err != nil:
		s.internal(w, r, "delete meal failed", err)
	default:
		w.WriteHeader(http.StatusNoContent)
	}
}

type setWaterRequest struct {
	Date    string `json:"date"`
	WaterMl int    `json:"waterMl"`
}

// handleSetWater replaces the day's water counter. It is a counter rather than
// a list of events: twenty rows of 250 ml would not be what anybody wants to
// read back.
func (s *Server) handleSetWater(w http.ResponseWriter, r *http.Request, user store.User) {
	var req setWaterRequest
	if err := decodeJSON(w, r, &req); err != nil {
		writeError(w, s.log, http.StatusBadRequest, codeInvalidRequest, "request body must be a JSON object")
		return
	}
	day, err := s.requestedDay(req.Date)
	if err != nil {
		writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed, "date must be YYYY-MM-DD")
		return
	}

	if _, err := s.store.SetWater(r.Context(), user.ID, day, req.WaterMl); err != nil {
		switch {
		case errors.Is(err, store.ErrInvalidValue):
			writeError(w, s.log, http.StatusUnprocessableEntity, codeValidationFailed,
				"waterMl must be between 0 and 20000")
		case errors.Is(err, store.ErrNotFound):
			writeError(w, s.log, http.StatusNotFound, codeNotFound, "account not found")
		default:
			s.internal(w, r, "set water failed", err)
		}
		return
	}

	body, err := s.nutritionDayBody(r, user, day)
	if err != nil {
		s.internal(w, r, "nutrition day failed", err)
		return
	}
	writeJSON(w, s.log, http.StatusOK, body)
}
