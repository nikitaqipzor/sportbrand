// Package httpapi wires the net/http router, middleware and handlers.
package httpapi

import (
	"errors"
	"log/slog"
	"net/http"
	"time"

	"athletica.ai/api/internal/auth"
	"athletica.ai/api/internal/config"
	"athletica.ai/api/internal/exercises"
	"athletica.ai/api/internal/metrics"
	"athletica.ai/api/internal/plans"
	"athletica.ai/api/internal/ratelimit"
	"athletica.ai/api/internal/readiness"
	"athletica.ai/api/internal/store"
	"athletica.ai/api/internal/workouts"
)

// Deps are the collaborators the HTTP layer needs.
type Deps struct {
	Config config.Config
	Store  store.Store
	Logger *slog.Logger
	// Now is injectable so tests can drive TTLs and backoff windows.
	Now func() time.Time
	// Version is reported by GET /health.
	Version string
}

// Server is the composed HTTP application.
type Server struct {
	cfg      config.Config
	log      *slog.Logger
	store    store.Store
	auth     *auth.Service
	workouts *workouts.Service
	// exercises is the shared reference book. It is the one service with no
	// user scope: its rows belong to nobody.
	exercises *exercises.Service
	// readiness turns the morning check-in into today's session.
	readiness *readiness.Service
	// plans is the weekly programme: what the athlete intends to do.
	plans   *plans.Service
	now     func() time.Time
	version string

	// metrics is recorded into by every route and rendered on a separate
	// listener; it never holds a user identifier or a raw request path.
	metrics *metrics.Registry

	// ipLimiter throttles by source address, accountLimiter by account or
	// presented credential, so neither dimension alone can be abused.
	ipLimiter      *ratelimit.Limiter
	accountLimiter *ratelimit.Limiter

	handler http.Handler
}

// New builds the server and its dependency graph.
func New(deps Deps) (*Server, error) {
	if deps.Store == nil {
		return nil, errors.New("httpapi: store is required")
	}
	if deps.Logger == nil {
		deps.Logger = slog.Default()
	}
	if deps.Now == nil {
		deps.Now = time.Now
	}

	hasher, err := auth.NewHasher(deps.Config.BcryptCost)
	if err != nil {
		return nil, err
	}
	issuer, err := auth.NewTokenIssuer(deps.Config.JWTSecret, deps.Config.JWTIssuer, deps.Now)
	if err != nil {
		return nil, err
	}

	limitCfg := ratelimit.Config{
		Limit:        deps.Config.AuthRateLimit,
		Window:       deps.Config.AuthRateWindow,
		FailureLimit: deps.Config.AuthFailureLimit,
		BackoffBase:  deps.Config.AuthBackoffBase,
		BackoffMax:   deps.Config.AuthBackoffMax,
	}

	s := &Server{
		cfg:            deps.Config,
		log:            deps.Logger,
		store:          deps.Store,
		auth:           auth.NewService(deps.Store, hasher, issuer, deps.Config.AccessTTL, deps.Config.RefreshTTL, deps.Now),
		workouts:       workouts.NewService(deps.Store, deps.Now),
		exercises:      exercises.NewService(deps.Store),
		readiness:      readiness.NewService(deps.Store, deps.Now),
		plans:          plans.NewService(deps.Store, deps.Now),
		now:            deps.Now,
		version:        deps.Version,
		metrics:        metrics.New(deps.Version),
		ipLimiter:      ratelimit.New(limitCfg, deps.Now),
		accountLimiter: ratelimit.New(limitCfg, deps.Now),
	}
	s.handler = s.routes()
	return s, nil
}

// ServeHTTP makes Server an http.Handler.
func (s *Server) ServeHTTP(w http.ResponseWriter, r *http.Request) { s.handler.ServeHTTP(w, r) }

func (s *Server) routes() http.Handler {
	mux := http.NewServeMux()
	base := s.cfg.BasePath

	// Every route is wrapped in the latency/status recorder under its own
	// template, so a metric label can never be a URL a client chose.
	register := func(pattern string, handler http.Handler) {
		mux.Handle(pattern, s.instrument(routeTemplate(pattern), handler))
	}

	// Health lives both under the versioned base path (for clients) and at the
	// root (for container health checks and load balancers).
	health := http.HandlerFunc(s.handleHealth)
	register("GET "+base+"/health", health)
	if base != "" {
		register("GET /health", health)
	}

	register("POST "+base+"/auth/register", http.HandlerFunc(s.handleRegister))
	register("POST "+base+"/auth/login", http.HandlerFunc(s.handleLogin))
	register("POST "+base+"/auth/refresh", http.HandlerFunc(s.handleRefresh))
	register("POST "+base+"/auth/logout", http.HandlerFunc(s.handleLogout))
	register("POST "+base+"/auth/logout-all", s.authenticated(s.handleLogoutAll))

	register("GET "+base+"/auth/me", s.authenticated(s.handleMe))
	// Удаление аккаунта. Требование Google Play — и единственная необратимая
	// операция в продукте, поэтому она спрашивает пароль заново.
	register("DELETE "+base+"/account", s.authenticated(s.handleDeleteAccount))
	register("POST "+base+"/workouts", s.authenticated(s.handleCreateWorkout))
	register("GET "+base+"/workouts", s.authenticated(s.handleListWorkouts))
	register("GET "+base+"/workouts/{workoutId}", s.authenticated(s.handleGetWorkout))
	register("PATCH "+base+"/workouts/{workoutId}", s.authenticated(s.handleRenameWorkout))
	register("POST "+base+"/workouts/{workoutId}/status", s.authenticated(s.handleWorkoutStatus))
	register("GET "+base+"/progress", s.authenticated(s.handleProgress))

	// The exercise reference book. Shared content, still behind the token.
	register("GET "+base+"/exercises", s.authenticated(s.handleListExercises))
	register("GET "+base+"/exercises/{exerciseId}", s.authenticated(s.handleGetExercise))
	register("GET "+base+"/exercise-dictionaries", s.authenticated(s.handleExerciseDictionaries))

	register("GET "+base+"/profile", s.authenticated(s.handleGetProfile))
	register("PATCH "+base+"/profile", s.authenticated(s.handlePatchProfile))
	register("GET "+base+"/profile/goal", s.authenticated(s.handleGetGoal))
	register("PUT "+base+"/profile/goal", s.authenticated(s.handleSetGoal))
	register("GET "+base+"/profile/sports", s.authenticated(s.handleGetSports))
	register("PUT "+base+"/profile/sports", s.authenticated(s.handlePutSports))
	register("GET "+base+"/profile/restrictions", s.authenticated(s.handleGetRestrictions))
	register("POST "+base+"/profile/restrictions", s.authenticated(s.handleAddRestriction))
	register("PATCH "+base+"/profile/restrictions/{restrictionId}", s.authenticated(s.handlePatchRestriction))
	register("GET "+base+"/onboarding", s.authenticated(s.handleOnboarding))

	// Готовность и восстановление. /today отдаёт балл вместе с тренировкой,
	// которую он изменил: разделять их значило бы позволить числу ни на что
	// не влиять.
	register("GET "+base+"/recovery/check-in", s.authenticated(s.handleGetCheckIn))
	register("PUT "+base+"/recovery/check-in", s.authenticated(s.handleSaveCheckIn))
	register("GET "+base+"/recovery/history", s.authenticated(s.handleCheckInHistory))
	register("GET "+base+"/today", s.authenticated(s.handleToday))

	// Программа тренировок. Неделя отдаёт план и журнал раздельно: их слияние
	// сделало бы пропущенный день неотличимым от незапланированного.
	register("GET "+base+"/plan", s.authenticated(s.handleGetPlan))
	register("POST "+base+"/plan", s.authenticated(s.handleCreatePlan))
	register("DELETE "+base+"/plan", s.authenticated(s.handleArchivePlan))
	register("PUT "+base+"/plan/days/{weekday}", s.authenticated(s.handleReplacePlanDay))
	register("GET "+base+"/plan/templates", s.authenticated(s.handlePlanTemplates))
	register("POST "+base+"/plan/from-template", s.authenticated(s.handleCreatePlanFromTemplate))
	register("GET "+base+"/week", s.authenticated(s.handleWeek))

	// Тренировки вне зала. Запись идемпотентна по идентификатору клиента: у
	// бортика бассейна связи обычно нет, и повтор не должен заводить вторую.
	register("POST "+base+"/sport-sessions", s.authenticated(s.handleCreateSportSession))
	register("GET "+base+"/sport-sessions", s.authenticated(s.handleListSportSessions))
	register("GET "+base+"/sport-totals", s.authenticated(s.handleSportTotals))

	// Питание. Базы продуктов нет, поэтому сервер не придумывает калорийность:
	// он хранит то, что человек ввёл, и говорит, по скольким записям сложен итог.
	register("GET "+base+"/nutrition", s.authenticated(s.handleNutritionDay))
	register("POST "+base+"/nutrition/meals", s.authenticated(s.handleAddMeal))
	register("DELETE "+base+"/nutrition/meals/{entryId}", s.authenticated(s.handleDeleteMeal))
	register("PUT "+base+"/nutrition/water", s.authenticated(s.handleSetWater))
	register("POST "+base+"/workouts/{workoutId}/sets", s.authenticated(s.handleLogSet))
	register("GET "+base+"/workouts/{workoutId}/sets", s.authenticated(s.handleListSets))
	register("PATCH "+base+"/workouts/{workoutId}/sets/{setId}", s.authenticated(s.handleUpdateSet))
	register("DELETE "+base+"/workouts/{workoutId}/sets/{setId}", s.authenticated(s.handleDeleteSet))

	// Anything unrouted — /metrics on the public port included — is a 404 with
	// the ordinary error body, counted under one fixed label.
	mux.Handle("/", s.instrument("<unmatched>", http.HandlerFunc(s.handleNotFound)))

	var handler http.Handler = mux
	handler = withLogging(s.log, s.now)(handler)
	handler = withRecovery(s.log)(handler)
	handler = withRequestID(handler)
	return handler
}

func (s *Server) handleNotFound(w http.ResponseWriter, r *http.Request) {
	writeError(w, s.log, http.StatusNotFound, codeNotFound, "no route matches "+r.Method+" "+r.URL.Path)
}
